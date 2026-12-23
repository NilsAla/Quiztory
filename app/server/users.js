// Accounts in data/users.json. Anlegen können sie nur Admins, im Web oder per scripts/user.js.
// Der allererste Account ist automatisch Admin.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { readJson, writeJson } from './storage.js';
import { matchStep } from './totp.js';

const scrypt = promisify(crypto.scrypt);
export const USERNAME = /^[a-z0-9_-]{2,30}$/;

export const MIN_PASSWORD = 8;
const RECOVERY_CODES = 8;

/** Startpasswort zum Weitergeben, ohne Zeichen, die man leicht verwechselt. */
export function randomPassword() {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
  const part = () => Array.from({ length: 4 }, () => letters[crypto.randomInt(letters.length)]).join('');
  return `${part()}-${part()}-${part()}`;
}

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

  // Passwort-Hash und zweiter Faktor stecken in der Signatur: Ändert sich eins davon, meldet das überall ab.
  const sign = (name, expires, user) =>
    crypto.createHmac('sha256', secret).update(`${name}.${expires}.${user.password}${user.mfa ? `.${user.mfa.secret}` : ''}`).digest('base64url');

  // Schlüssel zu fremden Diensten liegen verschlüsselt in users.json. Wer nur diese
  // Datei in die Hände bekommt (z. B. aus einem Backup), kann damit nichts anfangen.
  const vault = crypto.createHmac('sha256', secret).update('api-keys').digest();
  function seal(name, text) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', vault, iv).setAAD(Buffer.from(name));
    const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
  }
  function unseal(name, sealed) {
    try {
      const raw = Buffer.from(sealed, 'base64');
      const decipher = crypto.createDecipheriv('aes-256-gcm', vault, raw.subarray(0, 12)).setAAD(Buffer.from(name)).setAuthTag(raw.subarray(12, 28));
      return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
    } catch {
      return ''; // anderes "secret" als beim Speichern: Der Schlüssel muss neu eingetragen werden
    }
  }

  const recoveryHash = (name, code) => crypto.createHmac('sha256', vault).update(`recovery:${name}:${code}`).digest('hex');

  return {
    list: () => [...load().keys()],
    has: (name) => load().has(name),
    async setPassword(name, password) {
      const hash = await hashPassword(password);
      const users = load(); // erst nach dem Warten lesen, sonst gingen andere Änderungen verloren
      users.set(name, { ...(users.size === 0 && { admin: true }), ...users.get(name), password: hash });
      store(users);
    },
    /** Legt nur an, wenn der Name noch frei ist. */
    async create(name, password, admin) {
      const hash = await hashPassword(password);
      const users = load();
      if (users.has(name)) return false;
      users.set(name, { password: hash, ...((admin || users.size === 0) && { admin: true }) });
      store(users);
      return true;
    },
    isAdmin: (name) => load().get(name)?.admin === true,
    setAdmin(name, admin) {
      const users = load();
      if (!users.has(name)) return false;
      users.set(name, { ...users.get(name), admin });
      store(users);
      return true;
    },
    /** Für Installationen von früher, als es noch keine Rollen gab. */
    ensureAdmin() {
      const users = load();
      const [first] = users.keys();
      if (!first || [...users.values()].some((u) => u.admin)) return;
      this.setAdmin(first, true);
      console.log(`${first} ist jetzt Admin.`);
    },
    remove(name) {
      const users = load();
      const existed = users.delete(name);
      if (existed) store(users);
      return existed;
    },
    /** Ist die Zwei-Faktor-Anmeldung eingerichtet? */
    hasMfa: (name) => Boolean(load().get(name)?.mfa),
    /** Schaltet sie ein und gibt die Ersatzcodes zurück. Gespeichert werden davon nur Hashes. */
    enableMfa(name, totpSecret, step) {
      const users = load();
      const codes = Array.from({ length: RECOVERY_CODES }, randomPassword);
      users.set(name, { ...users.get(name), mfa: { secret: seal(`mfa:${name}`, totpSecret), step, recovery: codes.map((c) => recoveryHash(name, c)) } });
      store(users);
      return codes;
    },
    disableMfa(name) {
      const users = load();
      const { mfa, ...user } = users.get(name) ?? {};
      if (!mfa) return false;
      users.set(name, user);
      store(users);
      return true;
    },
    /** Prüft einen Code aus der App oder einen Ersatzcode. Beide gelten nur einmal. */
    useCode(name, rawCode) {
      const users = load();
      const user = users.get(name);
      if (!user?.mfa) return false;
      const code = String(rawCode ?? '').trim().toLowerCase().slice(0, 40);
      const save = (mfa) => { users.set(name, { ...user, mfa: { ...user.mfa, ...mfa } }); store(users); return true; };
      const totpSecret = unseal(`mfa:${name}`, user.mfa.secret); // leer, wenn "secret" fehlt: Dann gilt kein Code
      const step = totpSecret ? matchStep(totpSecret, code.replace(/\s/g, ''), user.mfa.step) : null;
      if (step !== null) return save({ step });
      const hash = recoveryHash(name, code);
      return user.mfa.recovery.includes(hash) && save({ recovery: user.mfa.recovery.filter((r) => r !== hash) });
    },
    /** Gemini-Schlüssel und Modell eines Accounts. Der Schlüssel darf den Server nicht verlassen. */
    ai(name) {
      const { key, model = '' } = load().get(name)?.ai ?? {};
      return { key: key ? unseal(name, key) : '', model };
    },
    setAi(name, { key, model }) {
      const users = load();
      if (!users.has(name)) return;
      users.set(name, { ...users.get(name), ai: { key: key && seal(name, key), model } });
      store(users);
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
