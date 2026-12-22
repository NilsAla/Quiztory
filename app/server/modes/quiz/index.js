import { UserError } from '../../errors.js';
import { validate, LIMITS } from './validate.js';
import { all } from './inputs/all.js';
import { buzzer } from './inputs/buzzer.js';
import { turns } from './inputs/turns.js';
import { reveal } from './reveal.js';

const inputs = { all, buzzer, turns };
const inputOf = (q) => inputs[q.settings.input];

function begin(game, content, ctx, index) {
  const q = content.questions[index];
  Object.assign(game, { index, phase: 'question', attempts: [] });
  for (const key of ['answers', 'buzz', 'turn']) delete game[key];
  reveal.begin(game, q);
  inputOf(q).begin(game, q, ctx);
}

const current = (game, content) => content.questions[game.index];

function handle(game, content, ctx, actor, action) {
  const q = content.questions[game.index];
  const input = inputOf(q);

  if (actor.role === 'player') {
    if (game.phase !== 'question') throw new UserError('Die Frage ist schon vorbei.');
    input.player(game, q, ctx, actor.playerId, action);
    return;
  }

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
    if (!game.over) reveal.sync(game, current(game, content), ctx);
  },

  deadline(game, content) {
    if (game.over || game.phase !== 'question') return null;
    const q = current(game, content);
    const times = [inputOf(q).deadline?.(game, q), reveal.deadline(game, q)].filter((t) => t != null);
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
  },

  /** Welches Bild darf der Betrachter gerade in welcher Stufe laden? */
  image(game, content, viewer, index, stage) {
    if (game.over || index !== game.index) return null;
    const q = current(game, content);
    const allowed = viewer.role === 'gm' ? reveal.last : reveal.stage(game, q);
    if (!q.content.image || !Number.isInteger(stage) || stage < 0 || stage > allowed) return null;
    return { image: q.content.image, effect: q.settings.effect.type, stage, stages: reveal.last + 1 };
  },

  /** Lösung und fremde verdeckte Antworten gehen erst nach der Auflösung an Spieler. */
  view(game, content, ctx, viewer) {
    if (game.over) return { over: true, total: content.questions.length };
    const q = content.questions[game.index];
    const { kind, text, options } = q.content;
    const showSolution = viewer.role === 'gm' || game.phase === 'reveal';
    return {
      index: game.index,
      total: content.questions.length,
      phase: game.phase,
      question: { kind, text, options, ...q.settings },
      solution: showSolution ? (kind === 'options' ? q.content.correct : q.content.solution) : null,
      image: reveal.view(game, q),
      attempts: game.attempts,
      ...inputOf(q).view(game, q, ctx, viewer),
    };
  },
};
