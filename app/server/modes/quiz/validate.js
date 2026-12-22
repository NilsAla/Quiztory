import { randomUUID } from 'node:crypto';
import { UserError } from '../../errors.js';

export const LIMITS = { questions: 200, text: 500, answer: 200, minOptions: 2, maxOptions: 6, points: 100_000 };
const KINDS = ['options', 'open'];
export const INPUTS = ['all', 'buzzer', 'turns'];

function text(value, max, label) {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s) throw new UserError(`${label} fehlt.`);
  if (s.length > max) throw new UserError(`${label} ist zu lang (höchstens ${max} Zeichen).`);
  return s;
}

function oneOf(value, allowed, label) {
  if (!allowed.includes(value)) throw new UserError(`${label} ist ungültig.`);
  return value;
}

function question(raw, i) {
  const q = raw && typeof raw === 'object' ? raw : {};
  const c = q.content || {};
  const s = q.settings || {};
  const label = `Frage ${i + 1}: `;
  const kind = oneOf(c.kind, KINDS, `${label}Fragetyp`);
  const content = { kind, text: text(c.text, LIMITS.text, `${label}Fragetext`) };

  if (kind === 'options') {
    const options = Array.isArray(c.options) ? c.options : [];
    if (options.length < LIMITS.minOptions || options.length > LIMITS.maxOptions) {
      throw new UserError(`${label}${LIMITS.minOptions} bis ${LIMITS.maxOptions} Antworten sind möglich.`);
    }
    content.options = options.map((o, n) => text(o, LIMITS.answer, `${label}Antwort ${n + 1}`));
    if (new Set(content.options.map((o) => o.toLowerCase())).size !== options.length) {
      throw new UserError(`${label}Eine Antwort kommt doppelt vor.`);
    }
    if (!Number.isInteger(c.correct) || c.correct < 0 || c.correct >= options.length) {
      throw new UserError(`${label}Markiere die richtige Antwort.`);
    }
    content.correct = c.correct;
  } else {
    content.solution = text(c.solution, LIMITS.answer, `${label}Lösung`);
  }

  if (!Number.isInteger(s.points) || s.points < 1 || s.points > LIMITS.points) {
    throw new UserError(`${label}Punkte müssen zwischen 1 und ${LIMITS.points} liegen.`);
  }
  const input = oneOf(s.input, INPUTS, `${label}Antwortart`);
  return {
    id: typeof q.id === 'string' && /^[\w-]{1,40}$/.test(q.id) ? q.id : randomUUID(),
    content,
    settings: {
      input,
      points: s.points,
      penalty: input !== 'all' && s.penalty === true,
      editable: input === 'all' && s.editable === true,
    },
  };
}

export function validate(raw) {
  const questions = Array.isArray(raw?.questions) ? raw.questions : [];
  if (!questions.length) throw new UserError('Das Quiz braucht mindestens eine Frage.');
  if (questions.length > LIMITS.questions) throw new UserError(`Höchstens ${LIMITS.questions} Fragen sind möglich.`);
  return {
    defaultInput: INPUTS.includes(raw.defaultInput) ? raw.defaultInput : 'all',
    questions: questions.map(question),
  };
}
