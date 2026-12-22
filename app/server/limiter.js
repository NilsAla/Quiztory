import { UserError } from './errors.js';

/** Zählt Fehlversuche je Schlüssel (IP) und sperrt danach für kurze Zeit. */
export function limiter(max, windowMs) {
  const hits = new Map();
  const live = (key) => {
    const hit = hits.get(key);
    if (hit && hit.until > Date.now()) return hit;
    hits.delete(key);
    return null;
  };
  return {
    check(key) {
      if ((live(key)?.count ?? 0) >= max) throw new UserError('Zu viele Versuche. Probier es in ein paar Minuten noch mal.', 429);
    },
    fail(key) {
      if (hits.size > 10_000) for (const k of [...hits.keys()]) live(k);
      const hit = live(key) ?? { count: 0, until: Date.now() + windowMs };
      hit.count++;
      hits.set(key, hit);
    },
  };
}
