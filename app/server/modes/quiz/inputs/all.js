// Verdeckt für alle: Jeder antwortet für sich, der Quizmaster schließt ab.
import { UserError } from '../../../errors.js';
import { order } from '../order.js';
import { award, isCorrect, markClosest, parseAnswer } from '../scoring.js';

export const all = {
  begin(game) {
    game.answers = {};
  },

  player(game, q, ctx, playerId, action) {
    if (action.type !== 'answer') throw new UserError('Das geht gerade nicht.');
    if (game.answers[playerId] && !q.settings.editable) throw new UserError('Deine Antwort ist schon abgegeben.');
    game.answers[playerId] = { value: parseAnswer(q, action.value), correct: null };
  },

  close(game, q) {
    if (q.content.kind === 'options') {
      for (const a of Object.values(game.answers)) a.correct = isCorrect(q, a.value);
      finish(game, q);
    } else if (q.content.kind === 'estimate') {
      markClosest(q, Object.values(game.answers));
      finish(game, q);
    } else if (q.content.kind === 'order') {
      for (const a of Object.values(game.answers)) order.mark(game, q, a);
      finish(game, q);
    } else if (Object.keys(game.answers).length === 0) {
      game.phase = 'reveal';
    } else {
      game.phase = 'judging';
    }
  },

  judge(game, q, ctx, action) {
    const answer = Object.hasOwn(game.answers, action.playerId) ? game.answers[action.playerId] : null;
    if (game.phase !== 'judging' || !answer) throw new UserError('Hier gibt es nichts zu bewerten.');
    answer.correct = action.correct === true;
  },

  reveal(game, q) {
    if (Object.values(game.answers).some((a) => a.correct === null)) {
      throw new UserError('Bewerte zuerst alle Antworten.');
    }
    finish(game, q);
  },

  view(game, q, ctx, viewer) {
    const open = game.phase !== 'reveal';
    const answers = Object.entries(game.answers)
      .filter(([id]) => !open || viewer.role === 'gm' || id === viewer.playerId)
      .map(([playerId, a]) => ({
        playerId,
        value: a.value,
        correct: !open || viewer.role === 'gm' ? a.correct : null,
        ...(a.right !== undefined && { right: a.right, points: a.points }),
      }));
    return {
      answers,
      answered: Object.keys(game.answers),
      allAnswered: ctx.players.length > 0 && ctx.players.every((p) => game.answers[p.id]),
    };
  },
};

function finish(game, q) {
  for (const [id, a] of Object.entries(game.answers)) award(game, id, a.points ?? (a.correct ? q.settings.points : 0));
  game.phase = 'reveal';
}
