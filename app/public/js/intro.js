// Ankündigung vor jeder Frage: Was für eine Art Frage kommt gleich?
import { h, plural } from './common.js';
import { icon } from './icons.js';

const TITLES = { all: 'Alle antworten', buzzer: 'Buzzer-Frage', turns: 'Reihum' };
const ANSWERS = { options: 'Antwort antippen', open: 'Antwort eintippen', spoken: 'Antwort laut sagen', estimate: 'Zahl eintippen' };
const EFFECTS = {
  none: 'Mit Bild', blur: 'Bild wird langsam scharf',
  top: 'Bild kommt von oben', bottom: 'Bild kommt von unten', left: 'Bild kommt von links', right: 'Bild kommt von rechts',
};

function hint(s) {
  const { question: q, turn, song } = s.game;
  if (song) return 'Hör gut hin! Wer den Song erkennt, buzzert.';
  if (q.kind === 'estimate') return 'Wer am nächsten dran ist, bekommt die Punkte.';
  if (q.input === 'buzzer') return 'Finger bereit! Wer zuerst drückt, darf antworten.';
  if (q.input === 'all') return 'Gleichzeitig und jeder für sich.';
  if (turn?.playerId === s.me) return 'Du fängst an!';
  return `${s.players.find((p) => p.id === turn?.playerId)?.name ?? 'Jemand'} fängt an.`;
}

export function intro(s) {
  const { question: q, hasImage, song } = s.game;
  const facts = [
    song && (q.fromStart ? `Song immer von vorne, jedes Mal ${plural(q.snippetSeconds, 'Sekunde', 'Sekunden')} mehr` : `${plural(q.snippetSeconds, 'Sekunde', 'Sekunden')} Song am Stück`),
    ANSWERS[q.kind],
    q.input === 'buzzer' && q.answerSeconds > 0 && `${q.answerSeconds} Sekunden zum Antworten`,
    hasImage && EFFECTS[q.effect?.type ?? 'none'],
    plural(q.points, 'Punkt', 'Punkte'),
    q.penalty && 'Falsch kostet Punkte',
  ];
  return h('div.intro', { role: 'status' },
    h('span.intro-icon', icon(song ? 'music' : q.kind === 'estimate' ? 'estimate' : q.input)),
    h('p.intro-lead', 'Gleich kommt'),
    h('p.intro-title', song ? 'Song-Frage' : q.kind === 'estimate' ? 'Schätzfrage' : TITLES[q.input]),
    h('p.intro-hint', hint(s)),
    h('ul.facts', facts.filter(Boolean).map((f) => h('li', f))));
}
