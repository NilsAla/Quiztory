// Accounts in data/users.json. Angelegt werden sie nur per scripts/user.js.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { readJson, writeJson } from './storage.js';

const scrypt = promisify(crypto.scrypt);
export const USERNAME = /^[a-z0-9_-]{2,30}$/;

export async function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  return `${salt}:${(await scrypt(password, salt, 32)).toString('hex')}`;
}

export function safeEqual(a, b) {
  const [x, y] = [a, b].map((s) => crypto.createHash('sha256').update(String(s)).digest());
  return crypto.timingSafeEqual(x, y);
}

export function userStore(dataDir) {
  const file = path.join(dataDir, 'users.json');
  const load = () => new Map(Object.entries(readJson(file, {})));
  const store = (map) => writeJson(file, Object.fromEntries(map));
  const secret = loadSecret(path.join(dataDir, 'secret'));

  // Der Passwort-Hash steckt in der Signatur: Ein neues Passwort meldet überall ab.
  const sign = (name, expires, user) =>
    crypto.createHmac('sha256', secret).update(`${name}.${expires}.${user.password}`).digest('base64url');

  return {
    list: () => [...load().keys()],
    has: (name) => load().has(name),
    async setPassword(name, password) {
      const users = load();
      users.set(name, { ...users.get(name), password: await hashPassword(password) });
      store(users);
    },
    remove(name) {
      const users = load();
      const existed = users.delete(name);
      if (existed) store(users);
      return existed;
    },
    async verify(name, password) {
      const user = load().get(name);
      const stored = user?.password ?? `${'0'.repeat(32)}:`; // gleiche Rechenzeit bei unbekanntem Namen
      const ok = safeEqual(await hashPassword(password, stored.split(':')[0]), stored);
      return Boolean(user) && ok;
    },
    issue(name, days) {
      const expires = Date.now() + days * 86_400_000;
      return `${name}.${expires}.${sign(name, expires, load().get(name))}`;
    },
    /** Benutzername aus dem Login-Cookie oder null. */
    check(token) {
      const [name, expires, signature] = String(token || '').split('.');
      if (!signature || !(Number(expires) > Date.now())) return null;
      const user = load().get(name);
      return user && safeEqual(signature, sign(name, expires, user)) ? name : null;
    },
  };
}

function loadSecret(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    const secret = crypto.randomBytes(32).toString('hex');
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(file, secret, { mode: 0o600 });
    return secret;
  }
}
