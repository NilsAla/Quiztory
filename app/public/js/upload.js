import { api } from './common.js';

const MAX_SIDE = 1400;
const MAX_BYTES = 900_000; // passt durch die Standardgrenze von nginx (1 MB)

/** Verkleinert ein Foto im Browser und lädt es hoch. */
export async function uploadImage(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Dieses Bild kann dein Browser nicht öffnen. Nimm am besten JPG oder PNG.');
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let blob;
  for (const quality of [0.86, 0.7, 0.5, 0.3]) {
    blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= MAX_BYTES) break;
  }
  if (!blob) throw new Error('Das Bild ließ sich nicht verkleinern.');
  return api('POST', '/api/images', blob);
}

const MAX_SONG = 25 * 1024 * 1024; // wie songLimit in server/config.js

/** Lädt eine MP3 in Teilen hoch, damit sie auch durch nginx mit Standardgrenze passt. */
export async function uploadSong(file, onProgress) {
  if (file.size > MAX_SONG) throw new Error('Der Song ist zu groß (höchstens 25 MB).');
  const upload = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
  const parts = Math.max(1, Math.ceil(file.size / MAX_BYTES));
  for (let i = 0; i < parts; i++) {
    onProgress(Math.round((i / parts) * 100));
    await api('POST', `/api/songs/${upload}/${i}`, file.slice(i * MAX_BYTES, (i + 1) * MAX_BYTES, 'application/octet-stream'));
  }
  return api('POST', `/api/songs/${upload}`, { name: file.name.replace(/\.mp3$/i, '') });
}
