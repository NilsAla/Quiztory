// Ankündigung vor jeder Frage: Was für eine Art Frage kommt gleich?
import { h, plural } from './common.js';
import { icon } from './icons.js';
import { WORDS } from './lists.js';

const TITLES = { all: 'Alle antworten', buzzer: 'Buzzer-Frage', turns: 'Reihum' };
const ANSWERS = { doodle: 'Buzzern und laut sagen', quickfire: 'Antwort laut sagen', order: 'Ziehen oder antippen', chain: 'Karte nach links oder rechts ziehen', options: 'Antwort antippen', open: 'Antwort eintippen', spoken: 'Antwort laut sagen', estimate: 'Zahl eintippen' };
const EFFECTS = {
  none: 'Mit Bild', blur: 'Bild wird langsam scharf',
  top: 'Bild kommt von oben', bottom: 'Bild kommt von unten', left: 'Bild kommt von links', right: 'Bild kommt von rechts',
};

function hint(s) {
  const { question: q, turn, song, hints, quick, doodle } = s.game;
  if (doodle) return `Jeder zeichnet einmal ein Wort, die anderen raten. ${turn?.playerId === s.me ? 'Du fängst an!' : `${s.players.find((p) => p.id === turn?.playerId)?.name ?? 'Jemand'} fängt an.`}`;
  if (song) return 'Hör gut hin! Wer den Song erkennt, buzzert.';
  if (hints) return 'Tipp für Tipp wird es leichter. Wer früher buzzert, bekommt mehr Punkte.';
  if (quick) return 'Jeder bekommt eine Frage. Danach wählt ihr die dümmste Antwort.';
  if (q.kind === 'order') return 'Bringt alles in die richtige Reihenfolge. Jeder richtige Platz zählt.';
  if (q.kind === 'estimate') return 'Wer am nächsten dran ist, bekommt die Punkte.';
  if (q.input === 'buzzer') return 'Finger bereit! Wer zuerst drückt, darf antworten.';
  if (q.input === 'all') return 'Gleichzeitig und jeder für sich.';
  if (turn?.playerId === s.me) return 'Du fängst an!';
  return `${s.players.find((p) => p.id === turn?.playerId)?.name ?? 'Jemand'} fängt an.`;
}

/** Eigene Namen und Symbole für Fragen, die mehr sind als ihre Antwortart. */
function special({ question: q, song, hints, chain, quick, doodle }) {
  if (doodle) return ['Doodle', 'edit'];
  if (song) return ['Song-Frage', 'music'];
  if (hints) return ['Hinweis-Frage', 'eye'];
  if (chain) return [`${WORDS[chain.words][0]} oder ${WORDS[chain.words][1].toLowerCase()}?`, 'turns'];
  if (quick) return ['Quick Fire', 'spark'];
  if (q.kind === 'order') return ['Sortieren', 'options'];
  if (q.kind === 'estimate') return ['Schätzfrage', 'estimate'];
  return [TITLES[q.input], q.input];
}

export function intro(s) {
  const { question: q, hasImage, song, hints, chain, quick, doodle } = s.game;
  const [title, symbol] = special(s.game);
  const facts = [
    song && (q.fromStart ? `Song immer von vorne, jedes Mal ${plural(q.snippetSeconds, 'Sekunde', 'Sekunden')} mehr` : `${plural(q.snippetSeconds, 'Sekunde', 'Sekunden')} Song am Stück`),
    ANSWERS[q.kind],
    q.input === 'buzzer' && q.answerSeconds > 0 && `${q.answerSeconds} Sekunden zum Antworten`,
    hasImage && EFFECTS[q.effect?.type ?? 'none'],
    hints && `${hints.total} Tipps`,
    doodle && `${q.drawSeconds} Sekunden pro Bild`,
    chain && `${chain.steps} Einträge`,
    quick ? `Verlierer: −${plural(q.points, 'Punkt', 'Punkte')}` : hints ? `Bis zu ${plural(q.points, 'Punkt', 'Punkte')}` : `${plural(q.points, 'Punkt', 'Punkte')}${chain ? ' pro Antwort' : doodle ? ' für Rater und Zeichner' : ''}`,
    q.penalty && 'Falsch kostet Punkte',
  ];
  return h('div.intro', { role: 'status' },
    h('span.intro-icon', icon(symbol)),
    h('p.intro-lead', 'Gleich kommt'),
    h('p.intro-title', title),
    h('p.intro-hint', hint(s)),
    h('ul.facts', facts.filter(Boolean).map((f) => h('li', f))));
}
