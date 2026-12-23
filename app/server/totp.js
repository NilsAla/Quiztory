// Einmalcodes aus einer Authenticator-App (TOTP nach RFC 6238: SHA-1, 6 Ziffern, 30 Sekunden).
import crypto from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_MS = 30_000;
const DRIFT = 1; // ein Schritt früher oder später, falls eine Uhr falsch geht

/** Neuer Schlüssel in Base32, so wie ihn die Apps erwarten. */
export const newSecret = () => Array.from(crypto.randomBytes(32), (b) => ALPHABET[b & 31]).join('');

function decode(secret) {
  let bits = '';
  for (const c of secret) bits += ALPHABET.indexOf(c).toString(2).padStart(5, '0');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
}

export function codeAt(secret, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = crypto.createHmac('sha1', decode(secret)).update(counter).digest();
  const number = mac.readUInt32BE(mac[19] & 15) & 0x7fffffff;
  return String(number % 1_000_000).padStart(6, '0');
}

export const stepAt = (time = Date.now()) => Math.floor(time / STEP_MS);

/** Der Zeitschritt, zu dem der Code passt, oder null. Bis einschließlich lastStep gilt nichts mehr, damit jeder Code nur einmal geht. */
export function matchStep(secret, code, lastStep = 0, time = Date.now()) {
  if (!/^\d{6}$/.test(code)) return null;
  const now = stepAt(time);
  let found = null;
  for (let step = now - DRIFT; step <= now + DRIFT; step++) {
    const same = crypto.timingSafeEqual(Buffer.from(codeAt(secret, step)), Buffer.from(code));
    if (same && step > lastStep) found = step;
  }
  return found;
}

export const otpauth = (user, secret) =>
  `otpauth://totp/Quiztory:${encodeURIComponent(user)}?secret=${secret}&issuer=Quiztory&algorithm=SHA1&digits=6&period=30`;
