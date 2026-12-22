// Liest MP3-Dateien Rahmen für Rahmen (je rund 26 ms). Damit lässt sich ohne
// Zusatzprogramm prüfen, wie lang ein Song ist, und ein Ausschnitt herausschneiden.
const RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] }; // MPEG 1, 2, 2.5
const KBPS_1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const KBPS_2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];

function frameAt(b, i) {
  if (i + 4 > b.length || b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) return null;
  const version = (b[i + 1] >> 3) & 3;
  const layer = (b[i + 1] >> 1) & 3;
  if (version === 1 || layer !== 1) return null;
  const kbps = (version === 3 ? KBPS_1 : KBPS_2)[b[i + 2] >> 4];
  const rate = RATES[version][(b[i + 2] >> 2) & 3];
  if (!kbps || !rate) return null;
  const samples = version === 3 ? 1152 : 576;
  const size = Math.floor(((samples / 8) * kbps * 1000) / rate) + ((b[i + 2] >> 1) & 1);
  return { size, rate, ms: (samples / rate) * 1000 };
}

/** Überspringt den Block mit Titel, Interpret und Cover am Dateianfang. */
function skipTags(b) {
  let i = 0;
  while (b.length - i > 10 && b.toString('latin1', i, i + 3) === 'ID3') {
    const size = ((b[i + 6] & 127) << 21) | ((b[i + 7] & 127) << 14) | ((b[i + 8] & 127) << 7) | (b[i + 9] & 127);
    i += 10 + size + (b[i + 5] & 0x10 ? 10 : 0);
  }
  return i;
}

/** Nur die Tonrahmen, ohne Titel und andere Angaben. null, wenn es kein MP3 ist. */
export function parseMp3(b) {
  const start = skipTags(b);
  const parts = [];
  let i = start;
  let rate = 0;
  let ms = 0;
  let bytes = 0;
  while (i < b.length - 4) {
    const f = frameAt(b, i);
    const end = f && i + f.size;
    const next = f && end < b.length - 4 && frameAt(b, end);
    // Zufällige Treffer aussortieren: Ein echter Rahmen folgt auf einen oder hat selbst einen Nachfolger.
    if (!f || end > b.length || (rate && f.rate !== rate) || (!next && !parts.length)) { i++; continue; }
    const frame = b.subarray(i, end);
    const head = frame.toString('latin1', 0, 60);
    if (parts.length || !/Xing|Info|VBRI/.test(head)) {
      parts.push(frame);
      rate = f.rate;
      ms += f.ms;
      bytes += f.size;
    }
    i = end;
  }
  if (ms < 1000 || bytes < (b.length - start) / 2) return null;
  return { audio: Buffer.concat(parts), durationMs: Math.floor(ms) };
}

/** Ausschnitt aus einer Datei, die nur noch aus Tonrahmen besteht. */
export function cutMp3(audio, fromMs, toMs) {
  let i = 0;
  let ms = 0;
  let start = null;
  while (i < audio.length && ms < toMs) {
    const f = frameAt(audio, i);
    if (!f) break;
    if (start === null && ms + f.ms > fromMs) start = i;
    i += f.size;
    ms += f.ms;
  }
  return audio.subarray(start ?? i, i);
}
