// Rückmeldungen aus dem Spiel: Fehler und Ideen, zusammen mit der Frage und dem Verlauf der Runde.
// Sie liegen nur hier auf dem Server, weil Namen und Quizinhalte drinstehen. Lesen dürfen sie Admins.
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { UserError } from './errors.js';

const KINDS = ['bug', 'idea'];
const MAX_TEXT = 2000;

const short = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
const size = (n) => (Number.isInteger(n) && n > 0 && n < 100_000 ? n : null);

/** Welcher Stand läuft? Sonst sucht man einen Fehler, der längst behoben ist. */
function revision() {
  const read = (file) => fs.readFileSync(fileURLToPath(new URL(`../../.git/${file}`, import.meta.url)), 'utf8').trim();
  try {
    const head = read('HEAD');
    return (head.startsWith('ref: ') ? read(head.slice(5)) : head).slice(0, 7);
  } catch {
    return ''; // ohne Git installiert
  }
}

export function feedbackService(store) {
  const version = revision();
  const find = (id) => {
    const one = store.get(id);
    if (!one) throw new UserError('Diese Rückmeldung gibt es nicht mehr.', 404);
    return one;
  };
  const newest = () => store.all().sort((a, b) => b.at - a.at);

  return {
    /** from und snapshot kommen vom Server, raw aus dem Formular. */
    add(raw, { from, agent, snapshot }) {
      const text = typeof raw.text === 'string' ? raw.text.trim() : '';
      if (!text) throw new UserError('Schreib kurz, was los ist.');
      if (text.length > MAX_TEXT) throw new UserError(`Das ist zu lang (höchstens ${MAX_TEXT} Zeichen).`);
      if (!KINDS.includes(raw.kind)) throw new UserError('Wähl aus, ob es ein Fehler oder eine Idee ist.');
      const { width, height, dark, errors } = raw.device ?? {};
      store.save({
        id: randomUUID(), at: Date.now(), done: false, kind: raw.kind, text, from, version,
        device: {
          agent: short(agent, 300), width: size(width), height: size(height), dark: dark === true,
          errors: (Array.isArray(errors) ? errors : []).slice(-5).map((e) => short(e, 400)),
        },
        ...snapshot,
      });
    },
    list: () => newest().map(({ id, at, done, kind, text, from, round }) => ({ id, at, done, kind, text, from: from.name, quiz: round.title, question: round.question })),
    open: () => store.all().filter((f) => !f.done).length,
    get: find,
    setDone: (id, done) => store.save({ ...find(id), done }),
    remove: (id) => store.remove(find(id).id),
  };
}
