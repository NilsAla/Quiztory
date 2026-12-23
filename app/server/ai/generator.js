// Erstellt Quizze und einzelne Bilder mit KI. Das dauert länger als eine normale Anfrage, deshalb
// läuft es im Hintergrund und die Seite fragt nach dem Stand.
import { randomUUID } from 'node:crypto';
import { UserError } from '../errors.js';
import { limiter } from '../limiter.js';
import { modes } from '../modes/index.js';
import { gemini } from './gemini.js';
import { pictures } from './pictures.js';

const NO_KEY = 'Trag erst deinen Gemini-Schlüssel in den Einstellungen ein.';
const NO_MODEL = 'Dieses Modell gibt es nicht mehr. Nimm ein anderes.';
const KEEP_MS = 60 * 60_000;
const MAX_PROMPT = 1000;
const IMAGES_AT_ONCE = 3;

/** Ohne eigene Wahl das aktuelle schnelle Modell. */
const choose = (models, wanted) =>
  (models.find((m) => m.id === wanted) ?? models.find((m) => m.id === 'gemini-flash-latest') ?? models.find((m) => m.id.includes('flash')) ?? models[0])?.id ?? '';

export function generatorService({ config, users, quizzes, media }) {
  const ai = gemini(config);
  const images = pictures(config);
  const { generate, validate } = modes.quiz;
  const jobs = new Map(); // id -> { owner, kind, status, step, at, quizId?, image?, error?, missing? }
  const limit = limiter(config.perHour, 60 * 60_000);
  const imageLimit = limiter(config.imagesPerHour, 60 * 60_000);
  const stop = new AbortController();

  async function run(job, key, model, wishes) {
    const { signal } = stop;
    const answer = await ai.json(key, model, { ...generate.request(wishes), signal });
    const raw = (Array.isArray(answer?.questions) ? answer.questions : []).filter((q) => q && typeof q === 'object');

    let found = new Map();
    const article = (q) => (wishes.pictures && typeof q.article === 'string' ? q.article.trim() : '');
    if (raw.some(article)) {
      job.step = 'Passende Bilder werden gesucht …';
      try { found = await images.find(raw.map(article).filter(Boolean), signal); } catch (err) { console.error(`Bildersuche: ${err.message}`); }
    }

    const questions = [];
    for (const q of raw) {
      if (questions.length === wishes.count) break;
      let image = null;
      const picture = found.get(article(q));
      if (picture) {
        job.step = `Frage ${questions.length + 1} von ${wishes.count} bekommt ihr Bild …`;
        try {
          image = await media.add(job.owner, await images.download(picture.url, signal), { credit: picture.credit });
        } catch (err) { console.error(`Bild zu "${article(q)}": ${err.message}`); }
      }
      if (q.pictureIsQuestion === true && !image) continue; // ohne Bild ergibt die Frage keinen Sinn
      const question = generate.toQuestion(q, image);
      try {
        validate({ questions: [question] }, { findImage: () => image });
        questions.push(question);
      } catch { /* unbrauchbare Frage auslassen */ }
    }
    if (stop.signal.aborted) return;
    if (!users.has(job.owner)) throw new UserError('Diesen Account gibt es nicht mehr.');
    if (!questions.length) throw new UserError('Dabei kam keine brauchbare Frage heraus. Versuch es noch mal oder formulier das Thema anders.');
    const title = (typeof answer.title === 'string' && answer.title.trim().slice(0, 80)) || wishes.topic.slice(0, 80);
    job.quizId = quizzes.create(job.owner, { title, content: { defaultInput: 'all', questions } }).id;
    job.missing = wishes.count - questions.length;
    job.status = 'done';
  }

  const active = (owner, kind) => [...jobs.values()].filter((j) => j.owner === owner && j.kind === kind && j.status === 'running').length;

  /** Startet work(job) im Hintergrund. Den Stand fragt die Seite mit status() ab. */
  function launch(owner, kind, step, work) {
    for (const [id, j] of jobs) if (Date.now() - j.at > KEEP_MS) jobs.delete(id);
    const id = randomUUID();
    const job = { owner, kind, status: 'running', step, at: Date.now() };
    jobs.set(id, job);
    work(job).catch((err) => {
      if (!(err instanceof UserError) && !stop.signal.aborted) console.error(err);
      job.status = 'failed';
      job.error = err instanceof UserError ? err.message : 'Da ist etwas schiefgelaufen.';
    });
    return { job: id };
  }

  return {
    /** Was die Oberfläche wissen darf. Vom Schlüssel nur die letzten vier Zeichen. */
    async settings(user) {
      const { key, model } = users.ai(user);
      if (!key) return { ready: false, models: [] };
      const base = { ready: true, ending: key.slice(-4) };
      try {
        const models = await ai.models(key);
        return { ...base, models, model: choose(models, model) };
      } catch (err) {
        if (!(err instanceof UserError)) throw err;
        return { ...base, models: [], model, error: err.message };
      }
    },

    /** Neuer Schlüssel (wird erst bei Google geprüft) oder anderes Modell. */
    async configure(user, raw) {
      const saved = users.ai(user);
      let key = saved.key;
      if (raw.key !== undefined) {
        key = typeof raw.key === 'string' ? raw.key.trim() : '';
        if (!/^[\w.-]{20,200}$/.test(key)) throw new UserError('Das sieht nicht nach einem Gemini-Schlüssel aus. Kopier ihn noch mal vollständig.');
      }
      if (!key) throw new UserError(NO_KEY);
      const models = await ai.models(key);
      if (!models.length) throw new UserError('Mit diesem Schlüssel gibt es kein passendes Gemini-Modell.');
      const wanted = raw.model ?? saved.model;
      if (raw.model !== undefined && !models.some((m) => m.id === wanted)) throw new UserError(NO_MODEL);
      users.setAi(user, { key, model: choose(models, wanted) });
      return this.settings(user);
    },

    forget: (user) => users.setAi(user, { key: '', model: '' }),

    async start(owner, raw) {
      const { key } = users.ai(owner);
      if (!key) throw new UserError(NO_KEY);
      const wishes = generate.parseWishes(raw);
      if (!(await ai.models(key)).some((m) => m.id === raw.model)) throw new UserError(NO_MODEL);
      users.setAi(owner, { key, model: raw.model }); // beim nächsten Mal wieder vorausgewählt
      if (active(owner, 'quiz')) throw new UserError('Es wird gerade schon ein Quiz für dich geschrieben.');
      limit.check(owner);
      limit.fail(owner);
      return launch(owner, 'quiz', 'Gemini schreibt die Fragen …', (job) => run(job, key, raw.model, wishes));
    },

    /** Ein einzelnes Bild nach Beschreibung. */
    paint(owner, raw) {
      const { key } = users.ai(owner);
      if (!key) throw new UserError(NO_KEY);
      const prompt = typeof raw.prompt === 'string' ? raw.prompt.trim() : '';
      if (!prompt) throw new UserError('Beschreib erst, was auf dem Bild sein soll.');
      if (prompt.length > MAX_PROMPT) throw new UserError(`Die Beschreibung ist zu lang (höchstens ${MAX_PROMPT} Zeichen).`);
      if (active(owner, 'image') >= IMAGES_AT_ONCE) throw new UserError('Es entstehen gerade schon mehrere Bilder für dich. Warte kurz.');
      imageLimit.check(owner);
      imageLimit.fail(owner);
      return launch(owner, 'image', 'Gemini malt dein Bild …', async (job) => {
        const data = await ai.paint(key, prompt, stop.signal);
        const { id, width, height } = await media.add(owner, data);
        job.image = { id, width, height };
        job.status = 'done';
      });
    },

    status(id, owner) {
      const job = jobs.get(id);
      if (job?.owner !== owner) throw new UserError('Diesen Auftrag gibt es nicht mehr.', 404);
      const { status, step, quizId, image, error, missing } = job;
      return { status, step, quizId, image, error, missing };
    },

    stop: () => stop.abort(),
  };
}
