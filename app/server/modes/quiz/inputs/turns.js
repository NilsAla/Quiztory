// Reihum: Eine Person ist dran, bei einer falschen Antwort die nächste.
// game.turnNext (Platz der nächsten Person) läuft über Fragen hinweg weiter.
import { UserError } from '../../../errors.js';
import { hasTried, isCorrect, miss, parseAnswer, win } from '../scoring.js';

export const turns = {
  begin(game, q, ctx) {
    game.turn = null;
    advance(game, ctx);
  },

  player(game, q, ctx, playerId, action) {
    if (action.type !== 'answer' || q.content.kind === 'spoken') throw new UserError('Das geht gerade nicht.');
    if (game.turn?.playerId !== playerId || game.turn.answer !== null) throw new UserError('Du bist gerade nicht dran.');
    const value = parseAnswer(q, action.value);
    if (q.content.kind === 'open') game.turn.answer = value;
    else settle(game, q, ctx, value, isCorrect(q, value));
  },

  judge(game, q, ctx, action) {
    if (!game.turn || (game.turn.answer === null && q.content.kind !== 'spoken')) throw new UserError('Hier gibt es nichts zu bewerten.');
    settle(game, q, ctx, game.turn.answer, action.correct === true);
  },

  skip(game, q, ctx) {
    if (!game.turn || game.turn.answer !== null) throw new UserError('Gerade kann niemand übersprungen werden.');
    miss(game, q, game.turn.playerId, null, 'skipped');
    advance(game, ctx);
  },

  close(game) {
    if (game.turn?.answer != null) throw new UserError('Bewerte zuerst die Antwort.');
    game.turn = null;
    game.phase = 'reveal';
  },

  view: (game) => ({ turn: game.turn && { ...game.turn } }),
};

function settle(game, q, ctx, value, correct) {
  const { playerId } = game.turn;
  if (correct) {
    game.turn = null;
    win(game, q, playerId, value);
  } else {
    miss(game, q, playerId, value);
    advance(game, ctx);
  }
}

function advance(game, ctx) {
  const n = ctx.players.length;
  const order = ctx.players.map((_, i) => (game.turnNext + i) % n);
  const free = order.filter((i) => !hasTried(game, ctx.players[i].id));
  // Getrennte auslassen. Ist nur noch jemand Getrenntes übrig, entscheidet der Quizmaster.
  const seat = free.find((i) => ctx.players[i].online) ?? free[0];
  if (seat === undefined) {
    game.turn = null;
    game.phase = 'reveal';
    return;
  }
  game.turn = { playerId: ctx.players[seat].id, answer: null };
  game.turnNext = (seat + 1) % n;
}
