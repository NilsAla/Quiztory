// Mitraten: Der Quizmaster sieht die Lösung erst, wenn der Erste buzzert oder alle geantwortet haben.
// Das gilt nur für die Anzeige auf diesem Gerät. Der Server und die Spieler merken davon nichts.
import { h } from './common.js';
import { icon } from './icons.js';
import { toggle } from './ui.js';

const KEY = 'quiztory-mitraten';
let on = false;
try { on = localStorage.getItem(KEY) === '1'; } catch { /* Speicher gesperrt */ }
let peeked = null; // Frage, bei der die Lösung von Hand aufgedeckt wurde

const keyOf = (s) => `${s.id}-${s.game.index}-${s.game.doodle?.step ?? ''}`;

/** Ab hier darf der Quizmaster alles sehen, zum Bewerten muss er es sogar. */
function settled(g) {
  if (g.quick || g.doodle?.stage === 'done' || g.phase === 'judging' || g.phase === 'reveal') return true;
  if (g.chain) return false; // nach jedem Eintrag kommt der nächste
  if (g.question.input === 'all') return g.allAnswered;
  return Boolean(g.buzz) || g.turn?.answer != null || g.attempts.some((a) => a.reason !== 'skipped');
}

export const covered = (s) => on && peeked !== keyOf(s) && !settled(s.game);

/** Derselbe Zustand ohne alles, was die Lösung verrät. Vor der Frage gehört auch das Bild dazu. */
export function withoutSpoilers(s) {
  const { answers, image, hints, chain, ...game } = s.game;
  if (hints) game.hints = { ...hints, rest: [] };
  if (chain) game.chain = chain.last ? chain : { ...chain, item: { ...chain.item, number: null } };
  return { ...s, game: { ...game, solution: null, credit: null, image: game.phase === 'intro' ? null : image } };
}

/** Der Schalter. Gilt für alle Runden, bis er wieder ausgeschaltet wird. */
export const guessToggle = (redraw) => toggle('guess', 'Ich rate mit', on, (checked) => {
  on = checked;
  peeked = null;
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* gilt dann nur, bis die Seite neu lädt */ }
  redraw();
});

/** Steht dort, wo sonst die Lösung steht. Unscharf ist nur ein Platzhalter, damit nichts durchscheint. */
export const coveredSolution = (s, redraw) => h('button.solution.covered', { type: 'button', id: 'peek', onclick: () => { peeked = keyOf(s); redraw(); } },
  h('span', 'Lösung: ', h('strong.blurred', { 'aria-hidden': 'true' }, 'Noch geheim')),
  h('span.peek', icon('eye'), 'Aufdecken'));
