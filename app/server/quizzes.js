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

  const mayEdit = (quiz, user) => quiz.owner === user || Boolean(quiz.public && quiz.editable);
  const editable = (id, user) => {
    const quiz = store.get(id);
    if (!quiz || !mayEdit(quiz, user)) throw new UserError('Dieses Quiz gibt es nicht, oder du darfst es nicht bearbeiten.', 404);
    return quiz;
  };
  const mediaIn = (quiz) => modes[quiz.mode].media(quiz.content);
  const seen = (quiz, user) => ({ ...quiz, mine: quiz.owner === user });

  /** Erlaubt sind eigene Dateien und solche, die schon im Quiz stecken, egal von wem. */
  const clean = (raw, user, before = null) => {
    const used = before ? mediaIn(before) : [];
    const find = (from) => (id) => {
      const found = from.info(id);
      return found && (found.owner === user || used.includes(id)) ? found : null;
    };
    const title = typeof raw?.title === 'string' ? raw.title.trim() : '';
    if (!title) throw new UserError('Gib dem Quiz einen Namen.');
    if (title.length > 80) throw new UserError('Der Name ist zu lang (höchstens 80 Zeichen).');
    const mode = raw.mode ?? 'quiz';
    if (!Object.hasOwn(modes, mode)) throw new UserError('Diesen Spielmodus gibt es nicht.');
    // Wer es sehen und bearbeiten darf, entscheidet nur der Besitzer.
    const access = before && before.owner !== user
      ? { public: before.public, editable: before.editable }
      : { public: raw.public === true, editable: raw.public === true && raw.editable === true };
    return { title, mode, ...access, content: modes[mode].validate(raw.content, { findImage: find(media), findSong: find(songs) }) };
  };

  return {
    get: (id, user) => seen(editable(id, user), user),
    /** Darf dieser Account die Datei sehen, weil sie in einem Quiz steckt, das er bearbeiten darf? */
    shares: (user, mediaId) => store.all().some((q) => mayEdit(q, user) && mediaIn(q).includes(mediaId)),
    /** Eigene und öffentliche Quizze darf man spielen. */
    playable(id, user) {
      const quiz = store.get(id);
      return quiz && (quiz.owner === user || quiz.public) ? quiz : null;
    },
    list: (user) =>
      store.all().filter((q) => q.owner === user || q.public)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((q) => ({
          id: q.id, title: q.title, mode: q.mode, updatedAt: q.updatedAt, questions: q.content.questions.length,
          public: q.public === true, editable: q.editable === true, mine: q.owner === user, owner: q.owner,
        })),
    create(owner, raw) {
      const quiz = { schema: SCHEMA, id: randomUUID(), owner, ...clean(raw, owner), updatedAt: Date.now() };
      store.save(quiz);
      return seen(quiz, owner);
    },
    /** updatedAt ist der Stand, auf dem die Änderung beruht. So überschreibt niemand versehentlich andere. */
    update(id, user, raw) {
      const before = editable(id, user);
      if (raw?.updatedAt !== undefined && raw.updatedAt !== before.updatedAt) {
        throw new UserError('Dieses Quiz wurde inzwischen woanders geändert.', 409);
      }
      const quiz = { ...before, ...clean(raw, user, before), updatedAt: Math.max(Date.now(), before.updatedAt + 1) };
      store.save(quiz);
      return seen(quiz, user);
    },
    count: (owner) => store.all().filter((q) => q.owner === owner).length,
    /** Beim Löschen eines Accounts: Quizze gehen nicht verloren, sondern wechseln den Besitzer. */
    transfer(from, to) {
      for (const quiz of store.all()) if (quiz.owner === from) store.save({ ...quiz, owner: to });
    },
    remove(id, owner) {
      own(id, owner);
      store.remove(id);
    },
  };
}
