import { UserError } from '../../errors.js';
import { hints } from './hints.js';
import { parseNumber } from './number.js';
import { order } from './order.js';
import { LIMITS } from './validate.js';

/** Prüft die Form einer Antwort. Optionen kommen als Index, offene als Text. */
export function parseAnswer(q, value) {
  if (q.content.kind === 'options') {
    if (!Number.isInteger(value) || value < 0 || value >= q.content.options.length) {
      throw new UserError('Diese Antwort gibt es nicht.');
    }
    return value;
  }
  if (q.content.kind === 'order') return order.parse(q, value);
  if (q.content.kind === 'estimate') {
    const n = parseNumber(value);
    if (n === null) throw new UserError('Gib nur eine Zahl ein, zum Beispiel 1500 oder 2,5.');
    return n;
  }
  const s = typeof value === 'string' ? value.trim().slice(0, LIMITS.answer) : '';
  if (!s) throw new UserError('Gib eine Antwort ein.');
  return s;
}

export const isCorrect = (q, value) => value === q.content.correct;

/** Der kleinste Abstand gewinnt. Liegen mehrere gleich nah dran, gewinnen alle davon. */
export function markClosest(q, answers) {
  const distance = (a) => Math.abs(a.value - q.content.solution);
  const best = Math.min(...answers.map(distance));
  const tolerance = 1e-9 * Math.max(1, Math.abs(q.content.solution)); // Rundungsfehler bei Kommazahlen
  for (const a of answers) a.correct = distance(a) - best <= tolerance;
}

/** Was die Frage gerade wert ist. Nur Tipps ändern das. */
const worth = (game, q) => (game.hints ? hints.worth(q, game.hints) : q.settings.points);

export function award(game, playerId, points) {
  game.scores[playerId] = (game.scores[playerId] || 0) + points;
}

/** Minuspunkte, falls sie eingeschaltet sind. */
export function charge(game, q, playerId, points) {
  if (q.settings.penalty) award(game, playerId, -points);
}

/** Fehlversuch bei Buzzer und Reihum. */
export function miss(game, q, playerId, value, reason = 'wrong') {
  game.attempts.push({ playerId, value, reason });
  if (reason !== 'skipped') charge(game, q, playerId, worth(game, q));
}

export function win(game, q, playerId, value) {
  game.attempts.push({ playerId, value, reason: 'correct' });
  award(game, playerId, worth(game, q));
  game.phase = 'reveal';
}

export const hasTried = (game, playerId) => game.attempts.some((a) => a.playerId === playerId);
