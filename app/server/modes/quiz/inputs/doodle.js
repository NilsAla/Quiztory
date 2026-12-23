// Doodle: Jeder zeichnet einmal ein Wort, die anderen buzzern und sagen, was es ist.
// Wer es errät, bekommt die Punkte, und wer gezeichnet hat, auch.
import { randomInt } from 'node:crypto';
import { UserError } from '../../../errors.js';
import { award, hasTried } from '../scoring.js';

export const CANVAS = 1000; // Seitenlänge der Zeichenfläche in gedachten Punkten
const COLORS = 6;
const WIDTHS = 3;
const MAX_POINTS = 12_000; // reicht für mehr als eine Minute Dauerkritzeln
const MAX_STROKES = 1000;

const totalMs = (q) => q.settings.drawSeconds * 1000;
const spent = (d, q, now) => Math.min(totalMs(q), d.elapsed + (d.since === null ? 0 : Math.max(0, now - d.since)));

export const doodle = {
  begin(game, q, ctx) {
    // Wörter werden gezogen, damit dieselbe Liste öfter Spaß macht.
    const pool = q.content.doodles.map((_, i) => i);
    const words = ctx.players.map(() => pool.splice(randomInt(pool.length), 1)[0]);
    game.doodle = { step: -1, steps: ctx.players.length, words, log: [] };
    pass(game, ctx);
  },

  player(game, q, ctx, playerId, action) {
    const d = game.doodle;
    const drawer = game.turn.playerId === playerId;
    if (action.type === 'ready') {
      if (!drawer || d.stage !== 'ready') throw new UserError('Das geht gerade nicht.');
      d.stage = 'draw';
      return;
    }
    if (action.type !== 'buzz') throw new UserError('Das geht gerade nicht.');
    if (drawer) throw new UserError('Du zeichnest gerade.');
    if (d.stage !== 'draw') throw new UserError('Gerade wird nicht gezeichnet.');
    if (game.buzz) throw new UserError('Jemand war schneller.');
    if (hasTried(game, playerId)) throw new UserError('Du hattest bei diesem Bild schon deinen Versuch.');
    game.buzz = { playerId, answer: null };
  },

  judge(game, q, ctx, action) {
    if (!game.buzz) throw new UserError('Hier gibt es nichts zu bewerten.');
    const { playerId } = game.buzz;
    const correct = action.correct === true;
    game.buzz = null;
    game.attempts.push({ playerId, value: null, reason: correct ? 'correct' : 'wrong' });
    if (correct) {
      award(game, playerId, q.settings.points);
      award(game, game.turn.playerId, q.settings.points);
      finish(game, playerId);
    } else if (ctx.players.every((p) => p.id === game.turn.playerId || hasTried(game, p.id))) {
      finish(game, null);
    }
  },

  /** Weiter zum nächsten Zeichner. step schützt vor Doppelklicks. */
  step(game, q, ctx, action) {
    const d = game.doodle;
    if (action.step !== d.step) throw new UserError('Das war schon dran.');
    if (d.stage === 'draw') throw new UserError('Löse das Bild zuerst auf.');
    if (d.stage === 'ready') finish(game, null, true); // Zeichner übersprungen
    if (d.step + 1 < d.steps) pass(game, ctx);
    else end(game);
  },

  /** Läuft ein Bild, wird nur das aufgelöst, sonst die ganze Runde beendet. */
  close(game) {
    if (game.buzz) throw new UserError('Bewerte zuerst die Antwort.');
    if (game.doodle.stage === 'draw') finish(game, null);
    else end(game);
  },

  /** Die Zeit läuft nur, solange gezeichnet wird, niemand antwortet und der Quizmaster da ist. */
  sync(game, q, ctx) {
    const d = game.doodle;
    d.elapsed = spent(d, q, ctx.now);
    d.since = game.phase === 'question' && d.stage === 'draw' && !game.buzz && ctx.gmOnline ? ctx.now : null;
  },

  recover(game) {
    game.doodle.since = null;
  },

  deadline: ({ doodle: d }, q) => (d.since === null ? null : d.since + totalMs(q) - d.elapsed),

  expire(game) {
    finish(game, null);
  },

  /**
   * Ein Stück Zeichnung, nur solange die Zeit läuft. Kommt viele Male pro Sekunde, geht deshalb direkt an die anderen Geräte
   * und nicht über den Rundenzustand. Gibt zurück, was sie bekommen, oder null.
   */
  draw(game, playerId, action) {
    const d = game.doodle;
    if (game.phase !== 'question' || d.since === null || game.turn?.playerId !== playerId) return null;
    if (action.op === 'clear') {
      d.strokes = [];
      return { op: 'clear', step: d.step };
    }
    const { p } = action;
    const valid = Array.isArray(p) && p.length >= 2 && p.length <= 400 && p.length % 2 === 0 && p.every((n) => Number.isInteger(n) && n >= 0 && n <= CANVAS);
    if (!valid || d.points + p.length / 2 > MAX_POINTS) return null;
    if (action.op === 'start') {
      const { c, w } = action;
      if (!Number.isInteger(c) || c < 0 || c >= COLORS || !Number.isInteger(w) || w < 0 || w >= WIDTHS || d.strokes.length >= MAX_STROKES) return null;
      d.strokes.push({ c, w, p: p.join() });
      d.points += p.length / 2;
      return { op: 'start', step: d.step, c, w, p };
    }
    if (action.op !== 'move' || !d.strokes.length) return null;
    d.strokes.at(-1).p += `,${p.join()}`; // als Text, sonst bekäme jede Zahl in der Datei eine eigene Zeile
    d.points += p.length / 2;
    return { op: 'move', step: d.step, p };
  },

  view(game, q, ctx, viewer) {
    const d = game.doodle;
    const turn = game.turn && { ...game.turn };
    const base = { stage: d.stage, step: d.step, steps: d.steps };
    if (game.phase === 'intro' && viewer.role !== 'gm') return { turn, buzz: null, doodle: base };
    const word = q.content.doodles[d.words[d.step]];
    const knows = viewer.role === 'gm' || viewer.playerId === game.turn?.playerId || d.stage === 'done';
    return {
      turn,
      buzz: game.buzz && { ...game.buzz },
      solution: knows && game.phase !== 'reveal' ? word : null,
      doodle: {
        ...base,
        strokes: d.strokes,
        remainingMs: totalMs(q) - spent(d, q, ctx.now),
        totalMs: totalMs(q),
        running: d.since !== null,
        log: d.log.map(({ word: i, ...entry }) => ({ ...entry, word: q.content.doodles[i] })),
      },
    };
  },
};

function pass(game, ctx) {
  const seat = game.turnNext % ctx.players.length;
  game.turn = { playerId: ctx.players[seat].id, answer: null };
  game.turnNext = (seat + 1) % ctx.players.length;
  game.buzz = null;
  game.attempts = [];
  Object.assign(game.doodle, { step: game.doodle.step + 1, stage: 'ready', strokes: [], points: 0, elapsed: 0, since: null });
}

/** Das Wort wird gezeigt. winner ist null, wenn es niemand erraten hat. */
function finish(game, winner, skipped = false) {
  const d = game.doodle;
  game.buzz = null;
  d.stage = 'done';
  d.log.push({ drawer: game.turn.playerId, word: d.words[d.step], winner, ...(skipped && { skipped }) });
}

function end(game) {
  game.turn = null;
  game.buzz = null;
  game.attempts = [];
  game.doodle.strokes = [];
  game.phase = 'reveal';
}
