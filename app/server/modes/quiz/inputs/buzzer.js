// Buzzer: Der Erste sperrt alle anderen und hat kurz Zeit für seine Antwort.
import { config } from '../../../config.js';
import { UserError } from '../../../errors.js';
import { hasTried, isCorrect, miss, parseAnswer, win } from '../scoring.js';

const spoken = (q) => q.content.kind === 'spoken';
const answerMs = (q) => (q.settings.answerSeconds ?? config.buzzer.seconds[q.content.kind]) * 1000; // 0: kein Limit

export const buzzer = {
  begin(game) {
    game.buzz = null;
  },

  player(game, q, ctx, playerId, action) {
    if (action.type === 'buzz') {
      if (game.buzz) throw new UserError('Jemand war schneller.');
      if (hasTried(game, playerId)) throw new UserError('Du hattest bei dieser Frage schon deinen Versuch.');
      game.buzz = { playerId, endsAt: answerMs(q) ? ctx.now + answerMs(q) : null, answer: null };
      return;
    }
    if (action.type !== 'answer' || spoken(q)) throw new UserError('Das geht gerade nicht.');
    if (game.buzz?.playerId !== playerId || game.buzz.answer !== null) throw new UserError('Du bist gerade nicht dran.');
    if (ctx.now > game.buzz.endsAt + config.buzzer.graceMs) throw new UserError('Die Zeit ist um.');

    const value = parseAnswer(q, action.value);
    if (q.content.kind === 'open') {
      game.buzz.answer = value;
      game.buzz.endsAt = null;
    } else {
      settle(game, q, ctx, value, isCorrect(q, value));
    }
  },

  judge(game, q, ctx, action) {
    if (!game.buzz || (game.buzz.answer === null && !spoken(q))) throw new UserError('Hier gibt es nichts zu bewerten.');
    settle(game, q, ctx, game.buzz.answer, action.correct === true);
  },

  close(game) {
    if (game.buzz) throw new UserError('Warte, bis die Antwort durch ist.');
    game.phase = 'reveal';
  },

  // Mündlich ist der Timer nur eine Anzeige: Wer rechtzeitig redet, soll nicht
  // rausfliegen, weil der Quizmaster noch überlegt.
  deadline: (game, q) => (game.buzz?.endsAt && !spoken(q) ? game.buzz.endsAt + config.buzzer.graceMs : null),

  expire(game, q, ctx) {
    miss(game, q, game.buzz.playerId, null, 'timeout');
    release(game, ctx);
  },

  /** Darf diese Person auch ohne Quizmaster noch zu Ende antworten? */
  finishing: (game, playerId) => game.buzz?.playerId === playerId && game.buzz.endsAt !== null,

  // Nach einem Neustart wäre der Timer unfair: Versuch zurücknehmen.
  recover(game) {
    if (game.buzz?.endsAt) game.buzz = null;
  },

  view(game, q, ctx) {
    const b = game.buzz;
    return {
      buzz: b && {
        playerId: b.playerId,
        answer: b.answer,
        remainingMs: b.endsAt ? Math.max(0, b.endsAt - ctx.now) : null,
        totalMs: answerMs(q),
      },
    };
  },
};

function settle(game, q, ctx, value, correct) {
  const { playerId } = game.buzz;
  if (correct) {
    game.buzz = null;
    win(game, q, playerId, value);
  } else {
    miss(game, q, playerId, value);
    release(game, ctx);
  }
}

function release(game, ctx) {
  game.buzz = null;
  if (ctx.players.every((p) => hasTried(game, p.id))) game.phase = 'reveal';
}
