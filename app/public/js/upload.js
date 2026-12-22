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
