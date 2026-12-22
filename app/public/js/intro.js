// Ankündigung vor jeder Frage: Was für eine Art Frage kommt gleich?
import { h, plural } from './common.js';

const TITLES = { all: 'Alle antworten', buzzer: 'Buzzer-Frage', turns: 'Reihum' };
const ANSWERS = { options: 'Antwort antippen', open: 'Antwort eintippen', spoken: 'Antwort laut sagen' };
const EFFECTS = {
  none: 'Mit Bild', blur: 'Bild wird langsam scharf',
  top: 'Bild kommt von oben', bottom: 'Bild kommt von unten', left: 'Bild kommt von links', right: 'Bild kommt von rechts',
};

function hint(s) {
  const { question: q, turn } = s.game;
  if (q.input === 'buzzer') return 'Finger bereit! Wer zuerst drückt, darf antworten.';
  if (q.input === 'all') return 'Gleichzeitig und jeder für sich.';
  if (turn?.playerId === s.me) return 'Du fängst an!';
  return `${s.players.find((p) => p.id === turn?.playerId)?.name ?? 'Jemand'} fängt an.`;
}

export function intro(s) {
  const { question: q, hasImage } = s.game;
  const facts = [
    ANSWERS[q.kind],
    q.input === 'buzzer' && q.answerSeconds > 0 && `${q.answerSeconds} Sekunden Zeit`,
    hasImage && EFFECTS[q.effect?.type ?? 'none'],
    plural(q.points, 'Punkt', 'Punkte'),
    q.penalty && 'Falsch kostet Punkte',
  ];
  return h('div.intro', { role: 'status' },
    h('p.intro-lead', 'Gleich kommt'),
    h('p.intro-title', TITLES[q.input]),
    h('p.intro-hint', hint(s)),
    h('ul.facts', facts.filter(Boolean).map((f) => h('li', f))));
}
