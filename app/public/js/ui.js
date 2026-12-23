// Bausteine, die auf mehreren Seiten gleich aussehen und sich gleich bedienen.
import { h } from './common.js';
import { icon } from './icons.js';

export const themeButton = () => h('button.icon', { type: 'button', 'aria-label': 'Zwischen hell und dunkel wechseln', title: 'Hell oder dunkel', onclick: () => window.toggleTheme() }, icon('sun'), icon('moon'));

const logo = (href) => h(href ? 'a.logo' : 'span.logo', { ...(href && { href }), 'aria-label': 'Quiztory' }, h('img.logo-mark', { src: '/logo-mark.webp', alt: '', width: 38, height: 34 }), h('span.logo-word', 'Quiztory'));

/** Kopfzeile. Mit Titel schrumpft das Logo auf dem Handy auf den Punkt. */
export const header = ({ home = null, title, actions = [] } = {}) =>
  h('header.top', { class: title ? 'titled' : '' }, logo(home), title && h('span.top-title', title), h('div.top-actions', actions, themeButton()));

/** Karte mit einer Meldung und einem Weg zurück. */
export const notice = (title, text, href, label) =>
  h('section.card.notice', h('h1', title), text && h('p', text), h('a.btn.primary', { href }, label));

/** Balken, wie weit das Quiz ist. */
export function progress(index, total) {
  const bar = h('div.progress-bar');
  bar.style.width = `${((index + 1) / total) * 100}%`;
  return h('div.progress', { role: 'progressbar', 'aria-label': `Frage ${index + 1} von ${total}`, 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': index + 1 }, bar);
}

// ---------- Menü mit drei Punkten. Bleibt offen, auch wenn die Seite neu zeichnet.
let openMenu = null;
function showMenu(id) {
  openMenu = id;
  for (const menu of document.querySelectorAll('.menu')) {
    const open = menu.dataset.id === id;
    menu.querySelector('.menu-list').hidden = !open;
    menu.querySelector('button').setAttribute('aria-expanded', String(open));
  }
}
document.addEventListener('click', (e) => { if (openMenu && !e.target.closest('.menu')) showMenu(null); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !openMenu) return;
  document.getElementById(openMenu)?.focus();
  showMenu(null);
});

/** items: { label, icon, onclick | href, danger, disabled, keep } – keep lässt das Menü nach dem Tippen offen. */
export function menu(id, label, items) {
  const el = h('div.menu',
    h('button.icon', { type: 'button', id, 'aria-label': label, 'aria-expanded': String(openMenu === id), onclick: () => showMenu(openMenu === id ? null : id) }, icon('more')),
    h('div.menu-list', { hidden: openMenu !== id }, items.filter(Boolean).map((item, i) => (item.href
      ? h('a.menu-item', { href: item.href }, icon(item.icon), item.label)
      : h('button.menu-item', {
        type: 'button', id: `${id}-${i}`, class: item.danger ? 'danger' : '', disabled: Boolean(item.disabled),
        onclick: (e) => { if (!item.keep) showMenu(null); item.onclick(e); },
      }, icon(item.icon), item.label)))));
  el.dataset.id = id;
  return el;
}

/** Rückfrage vor etwas Endgültigem. Gibt true zurück, wenn zugestimmt wurde. */
export function ask(title, { text, yes = 'Löschen', danger = true } = {}) {
  return new Promise((resolve) => {
    const dialog = h('dialog.ask', { 'aria-label': title },
      h('h2', title), text && h('p', text),
      h('div.actions',
        h('button.btn', { type: 'button', onclick: () => dialog.close('') }, 'Abbrechen'),
        h('button.btn', { type: 'button', class: danger ? 'wrong' : 'primary', onclick: () => dialog.close('yes') }, yes)));
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(''); });
    dialog.addEventListener('close', () => { resolve(dialog.returnValue === 'yes'); dialog.remove(); });
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** Fenster mit eigenem Inhalt. content(close) liefert die Elemente, das Versprechen löst sich beim Schließen. */
export function dialog(title, content) {
  return new Promise((resolve) => {
    const el = h('dialog.ask', { 'aria-label': title });
    el.append(h('h2', title), ...[content(() => el.close())].flat());
    el.addEventListener('close', () => { resolve(); el.remove(); });
    document.body.append(el);
    el.showModal();
  });
}

/** Bild bildschirmfüllend zeigen. Ein Klick irgendwohin oder Esc schließt es. */
export function showImage(src, alt) {
  const el = h('dialog.lightbox', { 'aria-label': alt, onclick: () => el.close() },
    h('img', { src, alt }),
    h('button.btn.lightbox-close', { type: 'button', 'aria-label': 'Schließen' }, icon('close')));
  el.addEventListener('close', () => el.remove());
  document.body.append(el);
  el.showModal();
}

/** Auswahl zum Antippen statt Klappliste. options: [Wert, Text, Symbolname oder Element]; value ist bei multiple eine Liste. */
export function chips({ id, label, options, value, onchange, multiple = false }) {
  const on = (v) => (multiple ? value.includes(v) : v === value);
  return h('fieldset.chips',
    h('legend', label),
    h('div.chip-row', options.map(([v, text, symbol]) => h('label.chip',
      h('input', { type: multiple ? 'checkbox' : 'radio', name: id, id: `${id}-${v}`, checked: on(v), onchange: (e) => onchange(v, e.target.checked) }),
      h('span', typeof symbol === 'string' ? icon(symbol) : symbol, text)))));
}

/** Schalter an/aus mit Text. */
export const toggle = (id, label, checked, onchange) =>
  h('label.switch', h('input', { type: 'checkbox', id, checked, role: 'switch', onchange: (e) => onchange(e.target.checked) }), h('span.switch-track'), h('span', label));

/** Schieberegler mit Beschriftung und aktuellem Wert. */
export function slider({ id, label, min, max, value, text, left, right, oninput }) {
  const output = h('output', { id: `${id}-text`, class: 'slider-value' }, text(value));
  return h('div.slider',
    h('div.slider-head', h('label', { for: id }, label), output),
    h('input', { id, type: 'range', min, max, step: 1, value, 'aria-describedby': `${id}-text`, oninput: (e) => { oninput(e.target.valueAsNumber); output.textContent = text(e.target.valueAsNumber); } }),
    h('div.slider-ends', h('span', left), h('span', right)));
}
