// Spielernamen als Pills. Bewusst ohne eigene Farben: Farbe heißt nur richtig, falsch oder gewählt.
import { formatNumber, h } from './common.js';

const MARKS = { ok: ['✓', 'richtig'], no: ['✗', 'falsch'] };

export function pill(s, playerId, mark) {
  const me = playerId === s.me;
  const name = me ? 'Du' : s.players.find((p) => p.id === playerId)?.name ?? '?';
  return h('span.pill', { class: me ? 'me' : '' },
    h('span.pill-name', name),
    mark && h('span.pill-mark', { role: 'img', 'aria-label': MARKS[mark][1] }, MARKS[mark][0]));
}

/** Pills der Spieler, die Option i gewählt haben. */
export function picked(s, i) {
  const { answers = [], attempts } = s.game;
  const pills = [
    ...answers.filter((a) => a.value === i).map((a) => pill(s, a.playerId)),
    ...attempts.filter((a) => a.value === i).map((a) => pill(s, a.playerId, a.reason === 'correct' ? 'ok' : 'no')),
  ];
  return pills.length > 0 && h('span.pills', pills);
}

/** Alles, was zu keiner Option gehört: Texte, mündliche Antworten, abgelaufene Zeit. */
export function notes(s, extra = () => null) {
  const { answers = [], attempts, question } = s.game;
  if (question.kind === 'order' && s.game.phase !== 'reveal') return false; // vorher sagt die Reihenfolge nichts
  const words = { timeout: 'hat nicht geantwortet', skipped: 'wurde übersprungen', correct: 'lag richtig', wrong: 'lag falsch' };
  const rows = [
    ...answers.map((a) => ({ ...a, mark: a.correct ? 'ok' : a.correct === null || ['estimate', 'order'].includes(question.kind) ? null : 'no' })),
    ...attempts.map((a) => ({ ...a, mark: a.reason === 'correct' ? 'ok' : a.reason === 'wrong' ? 'no' : null })),
  ].filter((a) => question.kind !== 'options' || a.value === null);
  const estimate = question.kind === 'estimate';
  const solved = estimate && s.game.phase === 'reveal';
  const distance = (a) => Math.abs(a.value - s.game.solution);
  if (solved) rows.sort((a, b) => distance(a) - distance(b));
  const text = (a) => {
    if (a.value === null) return words[a.reason];
    if (question.kind === 'order') return `${a.right} von ${s.game.solution.length} richtig${a.points ? `, +${a.points}` : ''}`;
    if (!estimate) return `„${a.value}“`;
    const off = solved && Number(distance(a).toPrecision(12));
    return solved ? `${formatNumber(a.value)} (${off ? `${formatNumber(off)} daneben` : 'genau richtig'})` : formatNumber(a.value);
  };
  return rows.length > 0 && h('ul.notes', rows.map((a) => h('li',
    pill(s, a.playerId, a.mark),
    h('span.note-text', { class: a.value === null ? 'plain' : '' }, text(a)),
    extra(a))));
}
