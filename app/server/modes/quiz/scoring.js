import { UserError } from '../../errors.js';
import { parseNumber } from './number.js';
import { LIMITS } from './validate.js';

/** Prüft die Form einer Antwort. Optionen kommen als Index, offene als Text. */
export function parseAnswer(q, value) {
  if (q.content.kind === 'options') {
    if (!Number.isInteger(value) || value < 0 || value >= q.content.options.length) {
      throw new UserError('Diese Antwort gibt es nicht.');
    }
    return value;
  }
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

export function award(game, q, playerId) {
  game.scores[playerId] = (game.scores[playerId] || 0) + q.settings.points;
}

/** Fehlversuch bei Buzzer und Reihum. */
export function miss(game, q, playerId, value, reason = 'wrong') {
  game.attempts.push({ playerId, value, reason });
  if (q.settings.penalty && reason !== 'skipped') {
    game.scores[playerId] = (game.scores[playerId] || 0) - q.settings.points;
  }
}

export function win(game, q, playerId, value) {
  game.attempts.push({ playerId, value, reason: 'correct' });
  award(game, q, playerId);
  game.phase = 'reveal';
}

export const hasTried = (game, playerId) => game.attempts.some((a) => a.playerId === playerId);
