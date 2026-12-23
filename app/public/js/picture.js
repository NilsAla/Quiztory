// Bild einer Frage. Bleibt über Neuzeichnungen hinweg dasselbe Element,
// damit nichts flackert, und blendet neue Stufen weich ein.
import { h } from './common.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const TRIES = 5;
let current = null; // { key, el, shown, want, loading }

/** full: ganz zeigen, egal wie weit die Spieler sind. Das darf nur der Quizmaster. */
export function picture(code, game, { gm = false, full = gm } = {}) {
  const image = game.image;
  if (!image) { current = null; return null; }
  const key = `${game.index}-${image.version}-${image.effect}`;
  const stage = full ? image.last : image.stage;
  if (current?.key !== key || stage < current.want.stage) {
    const el = h('div.picture', { role: 'img', 'aria-label': 'Bild zur Frage' });
    el.style.setProperty('--ratio', image.width / image.height);
    current = { key, el, shown: -1, want: null, loading: false };
  }
  current.want = { ...image, stage, instant: full, url: `/api/play/${encodeURIComponent(code)}/image/${game.index}/${stage}?v=${image.version}-${image.effect}${gm ? '&gm' : ''}` };
  if (!current.loading) follow(current);
  return current.el;
}

/**
 * Lädt immer eine Stufe nach der anderen und zeigt jede, die ankommt. Dauert das Laden
 * länger als ein Schritt, werden Stufen übersprungen. Das Bild bleibt nie stehen.
 */
async function follow(view) {
  view.loading = true;
  let failed = 0;
  while (current === view && view.shown < view.want.stage && failed < TRIES) {
    const { stage, url } = view.want;
    const img = new Image();
    img.alt = '';
    img.draggable = false;
    img.src = url;
    try {
      await img.decode();
    } catch {
      failed++;
      await new Promise((r) => setTimeout(r, 500));
      continue;
    }
    failed = 0;
    show(view, img, stage);
  }
  view.loading = false; // nach zu vielen Fehlern: beim nächsten Zustand noch mal versuchen
}

function show(view, img, stage) {
  const image = view.want;
  const before = view.shown;
  view.shown = stage;
  const done = (n) => (n + 1) / (image.last + 1);
  const side = { top: 'height', bottom: 'height', left: 'width', right: 'width' }[image.effect];
  if (side) {
    img.classList.add(`from-${image.effect}`);
    img.style[side] = `${done(stage) * 100}%`;
  }
  const old = [...view.el.children];
  view.el.append(img);
  const clean = () => old.forEach((o) => o.remove());
  // Beim Aufdecken geht es gleichmäßig weiter, nach dem Auflösen schnell.
  const duration = image.running ? image.stepMs : 350;
  if (calm.matches || image.instant) return clean();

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
