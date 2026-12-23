// Spielt der Quizmaster selbst mit, darf er die Lösung nicht vor den anderen sehen.
// Mündliche und getippte Antworten bewertet dann, wer bei der Frage nichts mehr zu gewinnen hat:
// wer gerade geantwortet hat, beim Zeichnen der Zeichner. Er kennt das Wort ohnehin.
import { UserError } from '../../errors.js';

/** Wer entscheidet gerade, und hat er die Lösung schon vor sich? */
function current(game, q) {
  if (game.phase !== 'question') return null;
  const { kind } = q.content;
  if (kind === 'doodle') return game.buzz ? { by: game.turn.playerId, looked: true } : null;
  const seat = { buzzer: game.buzz, turns: game.turn }[q.settings.input];
  if (!seat || !['open', 'spoken'].includes(kind)) return null;
  if (kind === 'open') return seat.answer === null ? null : { by: seat.playerId, looked: true };
  return { by: seat.playerId, looked: seat.looked === true };
}

export const selfJudge = {
  /** Mündlich wird erst geantwortet und dann nachgesehen. Zurück geht es nicht mehr. */
  look(game, q, playerId) {
    const now = current(game, q);
    if (now?.by !== playerId || now.looked) throw new UserError('Das geht gerade nicht.');
    (q.settings.input === 'buzzer' ? game.buzz : game.turn).looked = true;
  },

  check(game, q, playerId) {
    const now = current(game, q);
    if (now?.by !== playerId || !now.looked) throw new UserError('Das geht gerade nicht.');
  },

  /** Alle sehen, wer entscheidet. Die Lösung bekommt nur er, und die erst nach dem Nachsehen. */
  view(game, q, viewer) {
    const now = current(game, q);
    if (!now || now.by !== viewer.playerId || !now.looked) return now;
    return { ...now, solution: q.content.kind === 'doodle' ? q.content.doodles[game.doodle.words[game.doodle.step]] : q.content.solution };
  },
};
