import { randomUUID } from 'node:crypto';
import { UserError } from './errors.js';
import { modes } from './modes/index.js';

export const SCHEMA = 1;

export function quizService(store, { media, songs }) {
  const own = (id, owner) => {
    const quiz = store.get(id);
    if (!quiz || quiz.owner !== owner) throw new UserError('Dieses Quiz gibt es nicht.', 404);
    return quiz;
  };

  const clean = (raw, owner) => {
    const find = (from) => (id) => {
      const found = from.info(id);
      return found?.owner === owner ? found : null;
    };
    const title = typeof raw?.title === 'string' ? raw.title.trim() : '';
    if (!title) throw new UserError('Gib dem Quiz einen Namen.');
    if (title.length > 80) throw new UserError('Der Name ist zu lang (höchstens 80 Zeichen).');
    const mode = raw.mode ?? 'quiz';
    if (!Object.hasOwn(modes, mode)) throw new UserError('Diesen Spielmodus gibt es nicht.');
    return { title, mode, public: raw.public === true, content: modes[mode].validate(raw.content, { findImage: find(media), findSong: find(songs) }) };
  };

  return {
    get: own,
    /** Eigene und öffentliche Quizze darf man spielen, bearbeiten nur die eigenen. */
    playable(id, user) {
      const quiz = store.get(id);
      return quiz && (quiz.owner === user || quiz.public) ? quiz : null;
    },
    list: (user) =>
      store.all().filter((q) => q.owner === user || q.public)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((q) => ({ id: q.id, title: q.title,
          id: q.id, title: q.title, mode: q.mode, updatedAt: q.updatedAt, questions: q.content.questions.length,
          public: q.public === true, mine: q.owner === user, owner: q.owner,
        })),
    create(owner, raw) {
      const quiz = { schema: SCHEMA, id: randomUUID(), owner, ...clean(raw, owner), updatedAt: Date.now() };
      store.save(quiz);
      return quiz;
    },
    update(id, owner, raw) {
      const quiz = { ...own(id, owner), ...clean(raw, owner), updatedAt: Date.now() };
      store.save(quiz);
      return quiz;
    },
    remove(id, owner) {
      own(id, owner);
      store.remove(id);
    },
  };
}
