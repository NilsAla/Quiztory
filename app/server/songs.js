// Songs: annehmen, ablegen und in Ausschnitten ausliefern.
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { UserError } from './errors.js';
import { cutMp3, parseMp3 } from './mp3.js';
import { isId, readJson, removeUnused, writeJson } from './storage.js';

const UPLOAD_MS = 10 * 60_000;
const MAX_UPLOADS = 3; // gleichzeitig je Account, die Teile liegen so lange im Speicher

export function songStore(dataDir, { maxBytes }) {
  const root = path.join(dataDir, 'songs');
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  const file = (id) => path.join(root, id, 'song.mp3');
  const uploads = new Map(); // "Account/Upload" -> { parts, size, at }

  const info = (id) => (isId(id) ? readJson(path.join(root, id, 'info.json'), null) : null);

  /** Songs kommen in Teilen an, weil Proxys wie nginx große Anfragen von Haus aus ablehnen. */
  function addPart(owner, upload, index, data) {
    const now = Date.now();
    for (const [k, u] of uploads) if (now - u.at > UPLOAD_MS) uploads.delete(k);
    const key = `${owner}/${upload}`;
    if (index === 0) {
      const mine = [...uploads.keys()].filter((k) => k !== key && k.startsWith(`${owner}/`));
      if (mine.length >= MAX_UPLOADS) uploads.delete(mine[0]);
      uploads.set(key, { parts: [], size: 0, at: now });
    }
    const u = uploads.get(key);
    if (!u || u.parts.length !== index) throw new UserError('Das Hochladen wurde unterbrochen. Versuch es noch mal.');
    if (u.size + data.length > maxBytes) {
      uploads.delete(key);
      throw new UserError(`Der Song ist zu groß (höchstens ${Math.floor(maxBytes / 1024 / 1024)} MB).`, 413);
    }
    u.parts.push(data);
    u.size += data.length;
    u.at = now;
  }

  function finish(owner, upload, rawName) {
    const key = `${owner}/${upload}`;
    const u = uploads.get(key);
    if (!u) throw new UserError('Das Hochladen wurde unterbrochen. Versuch es noch mal.');
    uploads.delete(key);
    const mp3 = parseMp3(Buffer.concat(u.parts));
    if (!mp3) throw new UserError('Das ist keine MP3-Datei, die ich lesen kann.');
    const id = randomUUID();
    const name = (typeof rawName === 'string' && rawName.trim().slice(0, 120)) || 'Song';
    const song = { id, owner, name, durationMs: mp3.durationMs };
    fs.mkdirSync(path.join(root, id), { mode: 0o700 });
    fs.writeFileSync(file(id), mp3.audio, { mode: 0o600 });
    writeJson(path.join(root, id, 'info.json'), song);
    return song;
  }

  return {
    addPart,
    finish,
    info,
    read: (id) => fs.promises.readFile(file(id)),
    cut: async (id, from, to) => cutMp3(await fs.promises.readFile(file(id)), from, to),
    cleanup: (folders) => removeUnused(root, folders),
  };
}
