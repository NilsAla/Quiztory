// Bilder: annehmen, verkleinern und in Aufdeck-Stufen ausliefern.
// Die Stufen rechnet der Server. So kann niemand im Browser das fertige Bild vorab finden.
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { UserError } from './errors.js';
import { readJson, writeJson } from './storage.js';

const ID = /^[0-9a-f-]{36}$/;
const MAX_SIDE = 1000;
const UNUSED_MS = 24 * 3_600_000;

/** Nur echte Pixelbilder. SVG bleibt draußen, weil es Code und Verweise enthalten kann. */
function isImage(b) {
  const head = b.subarray(0, 12).toString('latin1');
  return head.startsWith('\xFF\xD8\xFF') || head.startsWith('\x89PNG') || head.startsWith('GIF8')
    || (head.startsWith('RIFF') && head.endsWith('WEBP'));
}

export function mediaStore(dataDir) {
  const root = path.join(dataDir, 'images');
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  const dir = (id) => path.join(root, id);
  const running = new Map(); // Datei -> laufende Berechnung

  const info = (id) => (typeof id === 'string' && ID.test(id) ? readJson(path.join(dir(id), 'info.json'), null) : null);

  async function render(image, effect, stage, stages) {
    const full = path.join(dir(image.id), 'full.webp');
    if (effect === 'none' || stage >= stages - 1) return fs.promises.readFile(full);
    const file = path.join(dir(image.id), `${effect}-${stages}-${stage}.webp`);
    if (!running.has(file)) {
      running.set(file, (async () => {
        try {
          return await fs.promises.readFile(file);
        } catch {
          const data = await compute(full, image, effect, stage, stages);
          await fs.promises.writeFile(`${file}.tmp`, data, { mode: 0o600 });
          await fs.promises.rename(`${file}.tmp`, file);
          return data;
        }
      })().finally(() => running.delete(file)));
    }
    return running.get(file);
  }

  return {
    async add(owner, data) {
      if (!isImage(data)) throw new UserError('Das ist kein Bild. Möglich sind JPG, PNG, WebP und GIF.');
      const id = randomUUID();
      let out;
      try {
        out = await sharp(data, { limitInputPixels: 50_000_000 })
          .rotate() // Drehung aus den Kameradaten übernehmen; Metadaten wie der Ort fallen weg
          .resize(MAX_SIDE, MAX_SIDE, { fit: 'inside', withoutEnlargement: true })
          .flatten({ background: '#ffffff' })
          .webp({ quality: 82 })
          .toBuffer({ resolveWithObject: true });
      } catch {
        throw new UserError('Dieses Bild lässt sich nicht lesen.');
      }
      const image = { id, owner, width: out.info.width, height: out.info.height };
      fs.mkdirSync(dir(id), { mode: 0o700 });
      fs.writeFileSync(path.join(dir(id), 'full.webp'), out.data, { mode: 0o600 });
      writeJson(path.join(dir(id), 'info.json'), image);
      return image;
    },
    info,
    render,

    /** Löscht Bilder, die seit einem Tag in keinem Quiz und keiner Runde mehr vorkommen. */
    cleanup(folders) {
      // Rohtext statt JSON: Auch eine beschädigte Datei schützt so noch ihre Bilder.
      const text = folders.flatMap((f) => fs.readdirSync(f).map((n) => fs.readFileSync(path.join(f, n), 'utf8'))).join('\n');
      for (const id of fs.readdirSync(root)) {
        if (!ID.test(id) || text.includes(id)) continue;
        if (Date.now() - fs.statSync(dir(id)).mtimeMs > UNUSED_MS) fs.rmSync(dir(id), { recursive: true, force: true });
      }
    },
  };
}

async function compute(file, { width, height }, effect, stage, stages) {
  const done = (stage + 1) / stages;
  if (effect !== 'blur') {
    // Nur der schon aufgedeckte Streifen, von der jeweiligen Seite aus.
    const w = effect === 'left' || effect === 'right' ? Math.max(1, Math.round(width * done)) : width;
    const h = effect === 'top' || effect === 'bottom' ? Math.max(1, Math.round(height * done)) : height;
    const area = { left: effect === 'right' ? width - w : 0, top: effect === 'bottom' ? height - h : 0, width: w, height: h };
    return sharp(file).extract(area).webp({ quality: 80 }).toBuffer();
  }
  // Unschärfe relativ zur Bildbreite. Gerechnet wird klein, mehr Details enthält das Ergebnis ohnehin nicht.
  const strength = 0.13 * (1 - done) ** 1.7;
  const small = Math.min(width, Math.max(48, Math.round(4 / strength)));
  const blurred = await sharp(file).resize({ width: small }).blur(Math.max(0.3, strength * small)).png().toBuffer();
  return sharp(blurred).resize({ width: Math.min(width, small * 4), kernel: 'cubic' }).webp({ quality: 80 }).toBuffer();
}
