// Ablage als JSON-Dateien. Geschrieben wird erst in eine Zwischendatei,
// damit ein Absturz nie eine halbe Datei hinterlässt.
import fs from 'node:fs';
import path from 'node:path';

const ID = /^[0-9a-f-]{36}$/;

export function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw err;
  }
}

export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, file);
}

/** Ein Ordner, in dem jede Datei ein Datensatz mit UUID ist. */
export function collection(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = (id) => path.join(dir, `${id}.json`);
  const get = (id) => (ID.test(id) ? readJson(file(id), null) : null);
  return {
    get,
    save: (record) => {
      if (!ID.test(record.id)) throw new Error('Ungültige ID');
      writeJson(file(record.id), record);
    },
    remove: (id) => ID.test(id) && fs.rmSync(file(id), { force: true }),
    all: () =>
      fs.readdirSync(dir).filter((f) => f.endsWith('.json')).flatMap((f) => {
        try {
          const record = get(f.slice(0, -5));
          return record ? [record] : [];
        } catch (err) {
          console.error(`Datei nicht lesbar, wird übersprungen: ${path.join(dir, f)}: ${err.message}`);
          return [];
        }
      }),
  };
}
