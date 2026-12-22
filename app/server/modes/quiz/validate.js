import { randomUUID } from 'node:crypto';
import { config } from '../../config.js';
import { UserError } from '../../errors.js';
import { parseNumber } from './number.js';

export const LIMITS = { questions: 200, text: 500, answer: 200, minOptions: 2, maxOptions: 6, points: 100_000, minSeconds: 5, maxSeconds: 60, minAnswer: 2, maxAnswer: 60, minSnippet: 1, maxSnippet: 30 };
// spoken: Antwort wird gesagt, der Quizmaster entscheidet. estimate: Zahl, der nächste Tipp gewinnt.
export const KINDS = ['options', 'open', 'spoken', 'estimate'];
const EFFECTS = ['none', 'top', 'bottom', 'left', 'right', 'blur'];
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

function question(raw, i, { findImage, findSong }) {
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
  } else if (kind === 'estimate') {
    content.solution = parseNumber(c.solution);
    if (content.solution === null) throw new UserError(`${label}Die Lösung einer Schätzfrage muss eine Zahl sein, ohne Einheit.`);
  } else {
    content.solution = text(c.solution, LIMITS.answer, `${label}Lösung`);
  }

  let effect;
  if (c.image) {
    const image = findImage(c.image.id);
    if (!image) throw new UserError(`${label}Das Bild gibt es nicht mehr. Lade es neu hoch.`);
    content.image = { id: image.id, width: image.width, height: image.height, ...(image.credit && { credit: image.credit }) };
    const type = oneOf(s.effect?.type ?? 'none', EFFECTS, `${label}Bildeffekt`);
    const seconds = type === 'none' ? 20 : s.effect.seconds;
    if (!Number.isInteger(seconds) || seconds < LIMITS.minSeconds || seconds > LIMITS.maxSeconds) {
      throw new UserError(`${label}Das Aufdecken dauert ${LIMITS.minSeconds} bis ${LIMITS.maxSeconds} Sekunden.`);
    }
    effect = { type, seconds };
  }

  if (!Number.isInteger(s.points) || s.points < 1 || s.points > LIMITS.points) {
    throw new UserError(`${label}Punkte müssen zwischen 1 und ${LIMITS.points} liegen.`);
  }
  const input = oneOf(s.input, INPUTS, `${label}Antwortart`);
  if (kind === 'spoken' && input === 'all') {
    throw new UserError(`${label}Mündlich geht nur mit Buzzer oder Reihum.`);
  }
  if (kind === 'estimate' && input !== 'all') {
    throw new UserError(`${label}Bei Schätzfragen antworten immer alle gleichzeitig.`);
  }
  let snippetSeconds;
  if (c.audio) {
    const song = findSong(c.audio.id);
    if (!song) throw new UserError(`${label}Den Song gibt es nicht mehr. Lade ihn neu hoch.`);
    if (kind !== 'spoken' || input !== 'buzzer') throw new UserError(`${label}Songs gehen nur mit Buzzer und mündlicher Antwort.`);
    content.audio = { id: song.id, name: song.name, durationMs: song.durationMs };
    snippetSeconds = s.snippetSeconds;
    if (!Number.isInteger(snippetSeconds) || snippetSeconds < LIMITS.minSnippet || snippetSeconds > LIMITS.maxSnippet) {
      throw new UserError(`${label}Pro Klick sind ${LIMITS.minSnippet} bis ${LIMITS.maxSnippet} Sekunden Song möglich.`);
    }
  }
  let answerSeconds;
  if (input === 'buzzer') {
    answerSeconds = s.answerSeconds ?? config.buzzer.seconds[kind];
    const unlimited = kind === 'spoken' && answerSeconds === 0;
    if (!unlimited && (!Number.isInteger(answerSeconds) || answerSeconds < LIMITS.minAnswer || answerSeconds > LIMITS.maxAnswer)) {
      throw new UserError(`${label}Nach dem Buzzern sind ${LIMITS.minAnswer} bis ${LIMITS.maxAnswer} Sekunden möglich.`);
    }
  }
  return {
    id: typeof q.id === 'string' && /^[\w-]{1,40}$/.test(q.id) ? q.id : randomUUID(),
    content,
    settings: {
      input,
      points: s.points,
      penalty: input !== 'all' && s.penalty === true,
      editable: input === 'all' && s.editable === true,
      ...(effect && { effect }),
      ...(answerSeconds !== undefined && { answerSeconds }),
      ...(snippetSeconds !== undefined && { snippetSeconds, fromStart: s.fromStart === true }),
    },
  };
}

export function validate(raw, { findImage = () => null, findSong = () => null } = {}) {
  const questions = Array.isArray(raw?.questions) ? raw.questions : [];
  if (!questions.length) throw new UserError('Das Quiz braucht mindestens eine Frage.');
  if (questions.length > LIMITS.questions) throw new UserError(`Höchstens ${LIMITS.questions} Fragen sind möglich.`);
  return {
    defaultInput: INPUTS.includes(raw.defaultInput) ? raw.defaultInput : 'all',
    questions: questions.map((q, i) => question(q, i, { findImage, findSong })),
  };
}
