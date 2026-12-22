// Spielt den laufenden Song-Ausschnitt ab. Wann er beginnt, gibt der Server vor,
// damit alle Geräte möglichst gleichzeitig loslegen.
let ctx = null;
let current = null; // { key, source }
let last = null;    // letzter Aufruf von follow(), für den Moment, in dem der Ton freigegeben wird
let redraw = () => {};

export const soundReady = () => ctx?.state === 'running';

/** Browser erlauben Ton erst nach einem Tippen. Muss deshalb aus einem Klick heraus laufen. */
export function unlock() {
  if (!ctx) {
    // Sonst bliebe das iPhone stumm, wenn der Klingelschalter aus ist.
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    ctx = new AudioContext();
    ctx.onstatechange = () => { if (last) follow(...last); redraw(); };
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}

function stop() {
  try { current?.source?.stop(); } catch { /* lief noch nicht */ }
  current = null;
}

/** Bei jedem neuen Zustand aufrufen: startet, wechselt oder stoppt den Ton. */
export function follow(code, s, { gm = false, onChange } = {}) {
  last = [code, s, { gm, onChange }];
  if (onChange) redraw = onChange;
  const song = s.game?.song;
  if (!song?.playing || s.paused || !(gm || song.everywhere) || !soundReady()) return stop();
  const key = `${s.game.index}-${song.count}`;
  if (current?.key === key) return;
  stop();
  start((current = { key, source: null }), `/api/play/${encodeURIComponent(code)}/song/${s.game.index}/${song.count}${gm ? '?gm' : ''}`, song);
}

async function start(mine, url, song) {
  let buffer;
  try {
    const res = await fetch(url);
    if (!res.ok) return; // schon vorbei
    buffer = await ctx.decodeAudioData(await res.arrayBuffer());
  } catch {
    return;
  }
  if (current !== mine) return; // inzwischen wurde gebuzzert
  const wait = (song.startsAt - performance.now()) / 1000;
  const left = song.lengthMs / 1000 + Math.min(0, wait);
  if (left <= 0) return;
  mine.source = ctx.createBufferSource();
  mine.source.buffer = buffer;
  mine.source.connect(ctx.destination);
  mine.source.start(ctx.currentTime + Math.max(0, wait), Math.max(0, -wait), left);
}
