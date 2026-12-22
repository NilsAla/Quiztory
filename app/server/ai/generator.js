// Erstellt Quizze mit KI. Das dauert länger als eine normale Anfrage, deshalb
// läuft es im Hintergrund und die Seite fragt nach dem Stand.
import { randomUUID } from 'node:crypto';
import { UserError } from '../errors.js';
import { limiter } from '../limiter.js';
import { modes } from '../modes/index.js';
import { gemini } from './gemini.js';
import { pictures } from './pictures.js';

const KEEP_MS = 60 * 60_000;

export function generatorService({ config, quizzes, media }) {
  const ai = gemini(config);
  const images = pictures(config);
  const { generate, validate } = modes.quiz;
  const jobs = new Map(); // id -> { owner, status, step, at, quizId?, error?, missing? }
  const limit = limiter(config.perHour, 60 * 60_000);
  const stop = new AbortController();

  async function run(job, model, wishes) {
    const { signal } = stop;
    const answer = await ai.json(model, { ...generate.request(wishes), signal });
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
    if (!questions.length) throw new UserError('Dabei kam keine brauchbare Frage heraus. Versuch es noch mal oder formulier das Thema anders.');
    const title = (typeof answer.title === 'string' && answer.title.trim().slice(0, 80)) || wishes.topic.slice(0, 80);
    job.quizId = quizzes.create(job.owner, { title, content: { defaultInput: 'all', questions } }).id;
    job.missing = wishes.count - questions.length;
    job.status = 'done';
  }

  return {
    async info() {
      if (!ai.enabled) return { enabled: false, models: [] };
      return { enabled: true, models: await ai.models() };
    },

    async start(owner, raw) {
      if (!ai.enabled) throw new UserError('Auf dem Server ist noch kein Gemini-Schlüssel hinterlegt.');
      const wishes = generate.parseWishes(raw);
      if (!(await ai.models()).some((m) => m.id === raw.model)) throw new UserError('Dieses Modell gibt es nicht mehr. Nimm ein anderes.');
      for (const [id, j] of jobs) if (Date.now() - j.at > KEEP_MS) jobs.delete(id);
      if ([...jobs.values()].some((j) => j.owner === owner && j.status === 'running')) throw new UserError('Es wird gerade schon ein Quiz für dich geschrieben.');
      limit.check(owner);
      limit.fail(owner);
      const id = randomUUID();
      const job = { owner, status: 'running', step: 'Gemini schreibt die Fragen …', at: Date.now() };
      jobs.set(id, job);
      run(job, raw.model, wishes).catch((err) => {
        if (!(err instanceof UserError) && !stop.signal.aborted) console.error(err);
        job.status = 'failed';
        job.error = err instanceof UserError ? err.message : 'Da ist etwas schiefgelaufen.';
      });
      return { job: id };
    },

    status(id, owner) {
      const job = jobs.get(id);
      if (job?.owner !== owner) throw new UserError('Diesen Auftrag gibt es nicht mehr.', 404);
      const { status, step, quizId, error, missing } = job;
      return { status, step, quizId, error, missing };
    },

    stop: () => stop.abort(),
  };
}
