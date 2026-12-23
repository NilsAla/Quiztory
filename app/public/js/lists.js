// Editor-Felder für Fragen mit mehreren Einträgen: Tipps, Sortieren und Früher oder später.
import { formatNumber, h } from './common.js';
import { icon } from './icons.js';
import { chips } from './ui.js';

export const WORDS = { time: ['Früher', 'Später'], amount: ['Weniger', 'Mehr'], size: ['Kleiner', 'Größer'] };
export const LIST_LIMITS = { hints: [3, 5], order: [3, 6], chain: [5, 21], quickfire: [4, 20], doodle: [4, 30] }; // wie in server/modes/quiz/validate.js

const ORDER_NOTE = 'Trag alles in der richtigen Reihenfolge ein. Für die Spieler wird gemischt.';
const HINT_NOTE = 'Vom schwersten zum leichtesten. Jeder weitere Tipp kostet 20 % der Punkte.';

/** Text bleibt beim Tippen, wie er ist. Zahlen vom Server kommen in deutscher Schreibweise zurück. */
const shown = (value) => (typeof value === 'number' ? formatNumber(value) : value);

/**
 * rows: Liste zum Bearbeiten. cells(row, n): Eingabefelder einer Zeile als { value, set, ... }.
 * edit(fn, redraw) merkt die Änderung vor, wie überall im Editor.
 */
function rows({ k, list, limits: [min, max], badge, cells, blank, edit, add, name }) {
  const fieldId = (n, i) => `${k}-item-${n}-${i}`;
  const insert = edit(() => { list.push(blank()); }, true);
  return h('div.list-rows',
    list.map((row, n) => h('div.answer.list-row', { class: name === 'chain' ? (n ? 'pair' : 'pair start') : '' },
      h('span.badge', badge(n)),
      cells(row, n).map(({ value, set, long, ...props }, i) => h(long ? 'textarea' : 'input', {
        ...(long && { rows: 1 }),
        id: fieldId(n, i), value: shown(value), maxLength: 200, autocomplete: 'off', ...props,
        oninput: edit((t) => set(t.value)),
        onkeydown: (e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault(); // weiter zum nächsten Feld statt speichern
          (document.getElementById(fieldId(n, i + 1)) ?? document.getElementById(fieldId(n + 1, 0)))?.focus();
        },
      })),
      list.length > min && h('button.icon.remove', { type: 'button', 'aria-label': `Zeile ${n + 1} entfernen`, onclick: edit(() => { list.splice(n, 1); }, true) }, icon('close')))),
    list.length < max && h('button.answer.add', { type: 'button', id: `${k}-add`, onclick: () => { insert(); document.getElementById(fieldId(list.length - 1, 0))?.focus(); } }, icon('plus'), add));
}

export const hintFields = (c, k, edit) => h('div.answers',
  h('p.answers-title', 'Tipps', h('span.muted', HINT_NOTE)),
  rows({
    k: `${k}-hint`, list: c.hints, limits: LIST_LIMITS.hints, badge: (n) => String(n + 1), blank: () => '', edit, add: 'Tipp',
    cells: (hint, n) => [{ long: true, value: hint, set: (v) => { c.hints[n] = v; }, placeholder: ['Schwerer Tipp', 'Etwas leichter', 'Noch leichter', 'Fast klar', 'Jetzt muss es klick machen'][n], 'aria-label': `Tipp ${n + 1}` }],
  }));

export const orderFields = (c, k, edit) => h('div.answers',
  h('p.answers-title', 'Richtige Reihenfolge', h('span.muted', ORDER_NOTE)),
  rows({
    k: `${k}-order`, list: c.items, limits: LIST_LIMITS.order, badge: (n) => String(n + 1), blank: () => '', edit, add: 'Eintrag',
    cells: (item, n) => [{ value: item, set: (v) => { c.items[n] = v; }, placeholder: n === 0 ? 'Kommt zuerst' : `Platz ${n + 1}`, 'aria-label': `Platz ${n + 1}` }],
  }));

export function chainFields(c, k, edit, players = 4) {
  const [less, more] = WORDS[c.words];
  const items = c.entries.length - 1;
  const uneven = [2, 3, 4].filter((n) => n <= players && items % n);
  return h('div.answers',
    chips({ id: `${k}-words`, label: 'Was wird verglichen?', options: Object.entries(WORDS).map(([key, pair]) => [key, pair.join(' / ')]), value: c.words, onchange: (v) => edit(() => { c.words = v; }, true)() }),
    h('p.answers-title', 'Einträge', h('span.muted', `Der erste ist der Startpunkt. Danach heißt es reihum: „${less} oder ${more.toLowerCase()}?“, immer verglichen mit dem davor.`)),
    rows({
      k: `${k}-chain`, name: 'chain', list: c.entries, limits: LIST_LIMITS.chain, badge: (n) => (n ? String(n) : icon('play')), blank: () => ({ label: '', number: '' }), edit, add: 'Eintrag',
      cells: (entry, n) => [
        { value: entry.label, set: (v) => { entry.label = v; }, placeholder: n ? 'Freddie Mercury' : 'Elvis Presley', 'aria-label': n ? `Eintrag ${n}` : 'Startpunkt' },
        { value: entry.number, set: (v) => { entry.number = v; }, placeholder: n ? '1991' : '1977', 'aria-label': n ? `Zahl zu Eintrag ${n}` : 'Zahl zum Startpunkt', inputMode: 'decimal', class: 'number' },
      ],
    }),
    uneven.length > 0 && h('p.hint', `${items} Einträge gehen bei ${uneven.join(' oder ')} Spielern nicht auf. Dann bleiben die letzten weg, damit alle gleich oft drankommen. Mit 12 passt es immer.`));
}

export const quickFields = (c, k, edit) => h('div.answers',
  h('p.answers-title', 'Fragen', h('span.muted', 'Jeder bekommt eine eigene, also mindestens so viele wie Spieler. Gespielt werden nur volle Durchgänge.')),
  rows({
    k: `${k}-quick`, list: c.prompts, limits: LIST_LIMITS.quickfire, badge: (n) => String(n + 1), blank: () => '', edit, add: 'Frage',
    cells: (prompt, n) => [{ long: true, value: prompt, set: (v) => { c.prompts[n] = v; }, placeholder: ['Nenn etwas, das man nicht in die Sauna mitnimmt', 'Was sagt man nie beim ersten Date?', 'Nenn ein Tier, das kein Haustier ist', 'Was findet man in jeder Küche?'][n % 4], 'aria-label': `Frage ${n + 1}` }],
  }));

export const doodleFields = (c, s, k, edit) => [
  chips({ id: `${k}-draw`, label: 'Zeit zum Zeichnen', options: [[30, '30 Sekunden'], [60, '60 Sekunden']], value: s.drawSeconds, onchange: (v) => { edit(() => { s.drawSeconds = Number(v); }, true)(); } }),
  h('div.answers',
    h('p.answers-title', 'Wörter', h('span.muted', 'Am besten einfache Dinge. Jeder bekommt ein eigenes, zufällig gezogen, also mindestens so viele wie Spieler.')),
    rows({
      k: `${k}-doodle`, list: c.doodles, limits: LIST_LIMITS.doodle, badge: (n) => String(n + 1), blank: () => '', edit, add: 'Wort',
      cells: (word, n) => [{ value: word, set: (v) => { c.doodles[n] = v; }, placeholder: ['Elefant', 'Regenschirm', 'Vulkan', 'Achterbahn'][n % 4], 'aria-label': `Wort ${n + 1}` }],
    })),
];

/** Was fehlt noch? */
export function missingInList(c) {
  if (c.kind === 'order') return c.items.some((i) => !i.trim()) && 'Ein Eintrag ist noch leer';
  if (c.kind === 'quickfire') return c.prompts.some((p) => !p.trim()) && 'Eine Frage ist noch leer';
  if (c.kind === 'doodle') return c.doodles.some((w) => !w.trim()) && 'Ein Wort ist noch leer';
  if (c.kind === 'chain') return c.entries.some((e) => !e.label.trim() || !String(e.number).trim()) && 'Ein Eintrag ist noch leer';
  return c.hints?.some((x) => !x.trim()) && 'Ein Tipp ist noch leer';
}
