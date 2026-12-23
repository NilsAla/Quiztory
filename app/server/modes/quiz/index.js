import { UserError } from '../../errors.js';
import { shortages } from './seats.js';
import { validate, LIMITS } from './validate.js';
import { all } from './inputs/all.js';
import { buzzer } from './inputs/buzzer.js';
import { chain } from './inputs/chain.js';
import { doodle } from './inputs/doodle.js';
import { quickfire } from './inputs/quickfire.js';
import { turns } from './inputs/turns.js';
import * as generate from './generate.js';
import { hints } from './hints.js';
import { order } from './order.js';
import { reveal } from './reveal.js';
import { selfJudge } from './selfjudge.js';
import { song } from './song.js';

const inputs = { all, buzzer, turns, chain, quickfire, doodle };
const inputOf = (q) => inputs[q.settings.input];

function begin(game, content, ctx, index) {
  const q = content.questions[index];
  Object.assign(game, { index, attempts: [] });
  for (const key of ['answers', 'buzz', 'turn', 'chain', 'quick', 'doodle']) delete game[key];
  reveal.begin(game, q);
  song.begin(game, q);
  hints.begin(game, q);
  order.begin(game, q);
  inputOf(q).begin(game, q, ctx);
  game.phase = 'intro'; // Erst ankündigen, was für eine Frage kommt. Der Quizmaster gibt sie frei.
}

/** Während der Ankündigung kennen Spieler nur die Art der Frage, nicht den Inhalt. */
const hidden = (game, viewer) => game.phase === 'intro' && viewer.role !== 'gm';

const current = (game, content) => content.questions[game.index];

function handle(game, content, ctx, actor, action) {
  const q = content.questions[game.index];
  const input = inputOf(q);

  if (actor.role === 'player') {
    if (game.phase === 'intro') throw new UserError('Die Frage kommt gleich.');
    if (game.phase !== 'question') throw new UserError('Die Frage ist schon vorbei.');
    if (ctx.selfJudge && action.type === 'look') return selfJudge.look(game, q, actor.playerId);
    if (ctx.selfJudge && action.type === 'judge') {
      selfJudge.check(game, q, actor.playerId);
      input.judge(game, q, ctx, action);
      return;
    }
    if (action.type === 'buzz' && game.song?.count === 0) throw new UserError('Warte, bis der Song läuft.');
    input.player(game, q, ctx, actor.playerId, action);
    return;
  }

  if (action.type === 'speaker') {
    game.everywhere = action.everywhere === true; // gilt für alle Songs der Runde
    return;
  }
  if (action.type === 'open') {
    if (game.phase !== 'intro' || action.index !== game.index) throw new UserError('Die Frage ist schon offen.');
    game.phase = 'question';
    return;
  }
  if (game.phase === 'intro') throw new UserError('Zeig zuerst die Frage.');

  switch (action.type) {
    case 'close':
      if (game.phase === 'question') input.close(game, q, ctx);
      else if (game.phase === 'judging') input.reveal(game, q, ctx);
      else throw new UserError('Die Frage ist schon aufgelöst.');
      return;
    case 'judge':
      if (game.phase === 'reveal') throw new UserError('Die Frage ist schon aufgelöst.');
      input.judge(game, q, ctx, action);
      return;
    case 'play':
      song.play(game, q, ctx);
      return;
    case 'hint':
      hints.more(game, q);
      return;
    case 'step':
      if (game.phase !== 'question' || !input.step) throw new UserError('Das geht gerade nicht.');
      input.step(game, q, ctx, action);
      return;
    case 'skip':
      if (game.phase !== 'question' || !input.skip) throw new UserError('Das geht gerade nicht.');
      input.skip(game, q, ctx);
      return;
    case 'next':
      // index schützt vor Doppelklicks: Eine Frage kann nicht versehentlich übersprungen werden.
      if (game.phase !== 'reveal' || action.index !== game.index) throw new UserError('Löse die Frage zuerst auf.');
      if (game.index + 1 < content.questions.length) begin(game, content, ctx, game.index + 1);
      else game.over = true;
      return;
    default:
      throw new UserError('Unbekannte Aktion.');
  }
}

export const quizMode = {
  manifest: { id: 'quiz', name: 'Quiz', inputs: Object.keys(inputs), limits: LIMITS },
  validate,
  shortages,
  generate,

  /** Alle Bilder und Songs, die in diesem Inhalt stecken. */
  media: (content) => content.questions.flatMap((q) => [q.content.image?.id, q.content.audio?.id]).filter(Boolean),

  start(content, ctx) {
    const game = { scores: Object.fromEntries(ctx.players.map((p) => [p.id, 0])), turnNext: 0, over: false };
    begin(game, content, ctx, 0);
    quizMode.sync(game, content, ctx);
    return game;
  },

  act(game, content, ctx, actor, action) {
    handle(game, content, ctx, actor, action);
    quizMode.sync(game, content, ctx);
  },

  /** Auch aufrufen, wenn der Quizmaster kommt oder geht. */
  sync(game, content, ctx) {
    if (game.over) return;
    reveal.sync(game, current(game, content), ctx);
    song.sync(game, current(game, content), ctx);
    inputOf(current(game, content)).sync?.(game, current(game, content), ctx);
  },

  /** Kleinteiliges, das sofort an alle geht, ohne den Rundenzustand zu verschicken: die Zeichnung bei Doodle. */
  live(game, content, playerId, action) {
    if (action?.type !== 'draw') return undefined;
    return (!game.over && inputOf(current(game, content)).draw?.(game, playerId, action)) || null;
  },

  deadline(game, content) {
    if (game.over || game.phase !== 'question') return null;
    const q = current(game, content);
    const times = [inputOf(q).deadline?.(game, q), reveal.deadline(game, q), song.deadline(game)].filter((t) => t != null);
    return times.length ? Math.min(...times) : null;
  },

  expire(game, content, ctx) {
    const q = current(game, content);
    const at = inputOf(q).deadline?.(game, q);
    if (at != null && ctx.now >= at) inputOf(q).expire(game, q, ctx);
    quizMode.sync(game, content, ctx);
  },

  finishing: (game, content, playerId) => inputOf(current(game, content)).finishing?.(game, playerId) ?? false,

  recover(game, content) {
    inputOf(current(game, content)).recover?.(game);
    reveal.recover(game);
    song.recover(game);
  },

  /** Welches Bild darf der Betrachter gerade in welcher Stufe laden? */
  image(game, content, viewer, index, stage) {
    if (game.over || index !== game.index) return null;
    if (hidden(game, viewer)) return null;
    const q = current(game, content);
    const allowed = viewer.role === 'gm' ? reveal.last : reveal.stage(game, q);
    if (!q.content.image || !Number.isInteger(stage) || stage < 0 || stage > allowed) return null;
    return { image: q.content.image, effect: q.settings.effect.type, stage, stages: reveal.last + 1 };
  },

  /** Welchen Ausschnitt darf der Betrachter gerade laden? Nur den, der jetzt läuft. */
  song(game, content, viewer, index, count) {
    if (game.over || index !== game.index || !game.song || game.song.startsAt === null || count !== game.song.count) return null;
    if (viewer.role !== 'gm' && !game.everywhere) return null;
    return { id: current(game, content).content.audio.id, from: game.song.from, to: game.song.to };
  },

  /** Lösung und fremde verdeckte Antworten gehen erst nach der Auflösung an Spieler. */
  view(game, content, ctx, viewer) {
    if (game.over) return { over: true, total: content.questions.length };
    const q = content.questions[game.index];
    // Hat jeder abgegeben, darf auch ein mitspielender Quizmaster alles sehen und bewerten.
    if (viewer.leads && game.phase === 'judging') viewer = { ...viewer, role: 'gm' };
    const { kind, text, options } = q.content;
    const secret = hidden(game, viewer);
    const showSolution = viewer.role === 'gm' || game.phase === 'reveal';
    return {
      index: game.index,
      total: content.questions.length,
      phase: game.phase,
      question: { kind, ...(!secret && { text, options }), ...q.settings },
      hasImage: Boolean(q.content.image),
      song: song.view(game, q, ctx),
      solution: showSolution ? (kind === 'options' ? q.content.correct : kind === 'order' ? q.content.items : q.content.solution ?? null) : null,
      image: secret ? null : reveal.view(game, q),
      credit: (showSolution && q.content.image?.credit) || null, // der Dateiname könnte die Lösung verraten
      attempts: game.attempts,
      hints: hints.view(game, q, viewer, secret),
      order: order.view(game, q, secret),
      ...(ctx.selfJudge && { judge: selfJudge.view(game, q, viewer) }),
      ...inputOf(q).view(game, q, ctx, viewer),
    };
  },
};
