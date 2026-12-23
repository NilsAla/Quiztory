// Früher oder später? Reihum bekommt jeder den nächsten Eintrag und vergleicht ihn mit dem davor.
// content.entries[0] ist der Startpunkt. Gespielt werden nur volle Durchgänge, damit alle gleich oft drankommen.
import { config } from '../../../config.js';
import { UserError } from '../../../errors.js';
import { award, charge } from '../scoring.js';

export const chain = {
  begin(game, q, ctx) {
    const items = q.content.entries.length - 1;
    const n = ctx.players.length;
    game.chain = { step: 0, steps: Math.floor(items / n) * n || items, until: null, log: [] };
    pass(game, ctx);
  },

  player(game, q, ctx, playerId, action) {
    if (action.type !== 'answer') throw new UserError('Das geht gerade nicht.');
    if (game.turn?.playerId !== playerId) throw new UserError('Du bist gerade nicht dran.');
    if (action.value !== 0 && action.value !== 1) throw new UserError('Diese Antwort gibt es nicht.');
    const { step } = game.chain;
    const difference = q.content.entries[step + 1].number - q.content.entries[step].number;
    const correct = difference === 0 || (difference > 0) === (action.value === 1); // bei Gleichstand stimmt beides
    if (correct) award(game, playerId, q.settings.points);
    else charge(game, q, playerId, q.settings.points);
    show(game, ctx, { playerId, guess: action.value, correct });
  },

  skip(game, q, ctx) {
    if (!game.turn) throw new UserError('Gerade kann niemand übersprungen werden.');
    show(game, ctx, { playerId: game.turn.playerId, guess: null, correct: false });
  },

  judge() {
    throw new UserError('Hier gibt es nichts zu bewerten.');
  },

  close(game) {
    end(game);
  },

  deadline: (game) => game.chain.until,

  expire(game, q, ctx) {
    game.chain.until = null;
    game.chain.step++;
    if (game.chain.step >= game.chain.steps) end(game);
    else pass(game, ctx);
  },

  view(game, q, ctx, viewer) {
    const { step, steps, until, log } = game.chain;
    const { entries, words } = q.content;
    const base = { words, step, steps };
    const turn = game.turn && { ...game.turn, answer: null };
    if (game.phase === 'intro' && viewer.role !== 'gm') return { turn, chain: base };
    if (game.phase === 'reveal') return { turn, chain: { ...base, log, line: entries.slice(0, steps + 1) } };
    const item = entries[step + 1];
    const open = until !== null;
    return {
      turn,
      chain: {
        ...base, log, anchor: entries[step],
        item: { label: item.label, number: open || viewer.role === 'gm' ? item.number : null },
        last: open ? log.at(-1) : null,
      },
    };
  },
};

/** Zahl aufdecken und kurz stehen lassen, dann geht es von selbst weiter. */
function show(game, ctx, entry) {
  game.chain.log.push(entry);
  game.turn = null;
  game.chain.until = ctx.now + config.chain.pauseMs;
}

function pass(game, ctx) {
  const seat = game.turnNext % ctx.players.length;
  game.turn = { playerId: ctx.players[seat].id, answer: null };
  game.turnNext = (seat + 1) % ctx.players.length;
}

function end(game) {
  game.turn = null;
  game.chain.until = null;
  game.phase = 'reveal';
}
