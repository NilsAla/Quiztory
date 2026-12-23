// Anzeige für Hinweis-Fragen, Sortieren und Früher oder später.
// Quizmaster und Spieler sehen dieselben Bausteine, der Server schickt Spielern nur, was sie wissen dürfen.
import { formatNumber, h, plural } from './common.js';
import { WORDS } from './lists.js';
import { pill } from './pills.js';

export const signed = (n) => (n < 0 ? `−${formatNumber(-n)}` : `+${formatNumber(n)}`);
const nameOf = (s, id) => (id === s.me ? 'Du' : s.players.find((p) => p.id === id)?.name ?? '?');

// ---------- Hinweise
export function hintBoard({ hints, phase }) {
  if (!hints) return null;
  const left = hints.total - hints.shown.length;
  return h('div.hint-board',
    h('ol.hint-list', hints.shown.map((text, i) => h('li', h('span.badge', String(i + 1)), h('span', text))),
      hints.rest?.map((text, i) => h('li.waiting', h('span.badge', String(hints.shown.length + i + 1)), h('span', text)))),
    phase === 'question' && h('p.muted', `Gerade ${plural(hints.worth, 'Punkt', 'Punkte')} wert`, left > 0 ? `, noch ${plural(left, 'Tipp', 'Tipps')}` : ', das war der letzte Tipp'));
}

// ---------- Früher oder später
export function chainBoard(s) {
  const { chain, phase } = s.game;
  if (!chain) return null;
  if (phase === 'reveal') {
    return h('ol.chain-line', chain.line.map((entry, i) => {
      const turn = chain.log[i - 1];
      return h('li', h('span.chain-number', formatNumber(entry.number)), h('span.chain-label', entry.label),
        turn && (turn.guess === null ? h('span.muted', 'übersprungen') : pill(s, turn.playerId, turn.correct ? 'ok' : 'no')));
    }));
  }
  if (!chain.item) return null;
  const { anchor, item, last } = chain;
  return h('div.chain-board',
    h('p.muted.chain-step', `${chain.step + 1} von ${chain.steps}`),
    h('div.chain-card', h('span.chain-label', anchor.label), h('strong', formatNumber(anchor.number))),
    h('div.chain-card.next', { class: last ? (last.correct ? 'right' : last.guess === null ? '' : 'wrong') : '' },
      h('span.chain-label', item.label), h('strong', item.number === null ? '?' : formatNumber(item.number))));
}

/** Was gerade passiert ist, solange die Zahl aufgedeckt steht. */
export function chainNews(s) {
  const { last, words } = s.game.chain;
  if (!last) return null;
  if (last.guess === null) return h('p.status', `${nameOf(s, last.playerId)} ${last.playerId === s.me ? 'wurdest' : 'wurde'} übersprungen`);
  const said = WORDS[words][last.guess];
  return h('p.status', { class: last.correct ? 'good' : 'bad' },
    `${nameOf(s, last.playerId)}: „${said}“. ${last.correct ? `Richtig! +${s.game.question.points}` : `Falsch${s.game.question.penalty ? `, −${s.game.question.points}` : ''}`}`);
}

/** Zwischenstand eines Spielers in dieser Frage. */
export function chainTotal({ chain, question: q }, playerId) {
  const mine = chain.log.filter((t) => t.playerId === playerId && t.guess !== null);
  const right = mine.filter((t) => t.correct).length;
  return { right, total: mine.length, points: right * q.points - (q.penalty ? (mine.length - right) * q.points : 0) };
}

export const chainButtons = (s, enabled, send) => h('div.chain-buttons', WORDS[s.game.chain.words].map((word, value) =>
  h('button.tile', { type: 'button', id: `chain-${value}`, disabled: !enabled, class: enabled ? '' : 'gray', onclick: () => send(value) }, h('span', { 'aria-hidden': 'true' }, value ? '→' : '←'), word)));

// ---------- Sortieren
const drafts = new Map(); // Frage -> angetippte Einträge der Reihe nach

/** Der Reihe nach antippen. Geht auf jedem Handy, ohne dass etwas verrutscht. */
export function orderPicker({ key, items, sent, redraw, send }) {
  if (!drafts.has(key)) drafts.set(key, [...(sent ?? [])]);
  const picks = drafts.get(key);
  const full = picks.length === items.length;
  const tap = (i) => {
    const at = picks.indexOf(i);
    if (at >= 0) picks.splice(at, 1);
    else {
      picks.push(i);
      if (picks.length === items.length - 1) picks.push(items.findIndex((_, n) => !picks.includes(n))); // der letzte ergibt sich
    }
    redraw();
  };
  return h('div.order-picker',
    h('p.muted', full ? 'Passt das so? Tipp etwas an, um es wieder herauszunehmen.' : 'Tipp alles der Reihe nach an.'),
    h('div.tiles', items.map((text, i) => {
      const place = picks.indexOf(i);
      return h('button.tile', { type: 'button', id: `order-${i}`, class: place >= 0 ? 'chosen' : '', 'aria-pressed': String(place >= 0), onclick: () => tap(i) },
        h('span.letter', place >= 0 ? `${place + 1}.` : '–'), h('span.option-text', text));
    })),
    h('div.actions',
      h('button.btn.primary', { type: 'button', id: 'order-send', disabled: !full, onclick: () => send([...picks]) }, sent ? 'Ändern' : 'Abgeben'),
      picks.length > 0 && h('button.btn', { type: 'button', id: 'order-reset', onclick: () => { picks.length = 0; redraw(); } }, 'Von vorne')));
}

/** Fertige Reihenfolge. own: Reihenfolge des Spielers zum Vergleichen. */
export const orderList = (texts, own) => h('ol.order-list', texts.map((text, i) => {
  const ok = own && own[i] === text;
  return h('li', { class: own ? (ok ? 'right' : 'wrong') : '' }, h('span.badge', String(i + 1)), h('span.option-text', text),
    own && h('span.order-mark', ok ? '✓' : h('span', { title: 'Das stand bei dir hier' }, `du: ${own[i]}`)));
}));

export const orderResult = (a, total) => `${a.right === total ? 'Alles richtig' : `${a.right} von ${total} richtig`}${a.points ? `, ${signed(a.points)}` : ''}`;
