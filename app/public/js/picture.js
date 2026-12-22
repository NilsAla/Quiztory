// Bild einer Frage. Bleibt über Neuzeichnungen hinweg dasselbe Element,
// damit nichts flackert, und blendet neue Stufen weich ein.
import { h } from './common.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
let current = null; // { key, el, stage }

export function picture(code, game, { gm = false } = {}) {
  const image = game.image;
  if (!image) { current = null; return null; }
  const key = `${game.index}-${image.version}-${image.effect}`;
  if (current?.key !== key || image.stage < current.stage) {
    const el = h('div.picture', { role: 'img', 'aria-label': 'Bild zur Frage' });
    el.style.setProperty('--ratio', image.width / image.height);
    current = { key, el, stage: -1 };
  }
  const stage = gm ? image.last : image.stage;
  if (stage !== current.stage) load(current, code, game.index, image, stage, gm);
  return current.el;
}

async function load(view, code, index, image, stage, gm) {
  const before = view.stage;
  view.stage = stage;
  const img = new Image();
  img.alt = '';
  img.draggable = false;
  img.src = `/api/play/${encodeURIComponent(code)}/image/${index}/${stage}?v=${image.version}-${image.effect}${gm ? '&gm' : ''}`;
  try {
    await img.decode();
  } catch {
    if (view.stage === stage) view.stage = before; // beim nächsten Zustand noch mal versuchen
    return;
  }
  if (view.stage !== stage) return; // inzwischen gibt es eine neuere Stufe

  const done = (n) => (n + 1) / (image.last + 1);
  const side = { top: 'height', bottom: 'height', left: 'width', right: 'width' }[image.effect];
  if (side) {
    img.classList.add(`from-${image.effect}`);
    img.style[side] = `${done(stage) * 100}%`;
  }
  const old = [...view.el.children];
  view.el.append(img);
  const clean = () => old.forEach((o) => o.remove());
  // Ein einzelner Schritt läuft gleichmäßig weiter, ein Sprung (aufgelöst) geht schnell.
  const duration = stage === before + 1 && image.running ? image.stepMs : 350;
  if (calm.matches || gm) return clean();

  let frames = [{ opacity: 0 }, { opacity: 1 }];
  if (side) {
    const hidden = `${before < 0 ? 100 : (1 - done(before) / done(stage)) * 100}%`;
    const inset = { top: `0 0 ${hidden} 0`, bottom: `${hidden} 0 0 0`, left: `0 ${hidden} 0 0`, right: `0 0 0 ${hidden}` }[image.effect];
    frames = [{ clipPath: `inset(${inset})` }, { clipPath: 'inset(0 0 0 0)' }];
  }
  img.animate(frames, { duration, easing: 'linear' }).finished.then(clean, clean);
}

/** Namensnennung bei fremden Bildern. */
export const credit = (c) => c && h('p.credit', `Bild: ${c.author}, ${c.license}`,
  c.source && [', ', h('a', { href: c.source, target: '_blank', rel: 'noreferrer' }, 'Quelle')]);
