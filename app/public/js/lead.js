// Der Quizmaster spielt selbst mit: Er sieht dasselbe wie alle, darunter kommt eine Leiste zum Leiten.
// Bewertet wird von dem, der gerade geantwortet hat, damit der Quizmaster die Lösung nicht vorher sieht.
import { h } from './common.js';
import { icon } from './icons.js';
import { pill } from './pills.js';
import { soundReady, unlock } from './sound.js';

const nameOf = (s, id) => s.players.find((p) => p.id === id)?.name ?? '?';
const introSeen = { key: '', at: 0 };

export const judgeButtons = (onjudge, decided = null) => h('div.judge',
  h('button.btn.right', { type: 'button', class: decided === false ? 'unpicked' : '', 'aria-pressed': String(decided === true), onclick: () => onjudge(true) }, 'Richtig'),
  h('button.btn.wrong', { type: 'button', class: decided === true ? 'unpicked' : '', 'aria-pressed': String(decided === false), onclick: () => onjudge(false) }, 'Falsch'));

/** Für alle Spieler: die eigene Antwort, beim Zeichnen die der anderen, mit der Lösung vergleichen. */
export function judgePanel(s, room) {
  const { judge, buzz } = s.game;
  if (judge?.by !== s.me) return null;
  if (!judge.looked) {
    return h('div.self-judge', h('p.muted', 'Sag erst laut deine Antwort.'),
      h('button.btn.primary', { type: 'button', id: 'look', disabled: s.paused, onclick: () => room.send('look') }, icon('eye'), 'Lösung ansehen'));
  }
  return h('div.self-judge',
    h('p', s.game.doodle ? `Hat ${nameOf(s, buzz.playerId)} das gesagt?` : 'Die Lösung ist:', ' ', h('strong', String(judge.solution))),
    judgeButtons((correct) => room.send('judge', { correct })));
}

/** Getippte Antworten bei „Alle gleichzeitig“: Da haben schon alle abgegeben, also darf der Quizmaster ran. */
export const leadJudge = (s, room) => (answer) => judgeButtons((correct) => room.send('judge', { playerId: answer.playerId, correct, as: 'gm' }), answer.correct);

export function leadBar(s, room) {
  const g = s.game;
  const q = g.question;
  const lead = (type, data = {}) => room.send(type, { ...data, as: 'gm' });
  const button = (id, label, onclick, primary = true) => h('button.btn', { type: 'button', id, class: primary ? 'primary' : '', onclick }, label);
  const close = (label, primary = false) => button('close', label, () => lead('close'), primary);
  const bar = (...nodes) => h('div.trial-bar.lead-bar', nodes);
  const missing = (done) => {
    const open = s.players.filter((p) => !done.includes(p.id));
    return open.length > 0 && h('p.status.waiting', 'Es fehlen noch', h('span.pills', open.map((p) => pill(s, p.id))));
  };

  if (g.phase === 'intro') {
    const key = `${s.code}-${g.index}`;
    if (introSeen.key !== key) Object.assign(introSeen, { key, at: performance.now() });
    // Ein Doppelklick auf "Nächste Frage" soll die Ankündigung nicht gleich wegklicken.
    return bar(speaker(s, lead), button('open', 'Frage zeigen', () => performance.now() - introSeen.at > 500 && lead('open', { index: g.index })));
  }
  if (g.phase === 'reveal') return bar(button('next', g.index + 1 === g.total ? 'Zum Ergebnis' : 'Nächste Frage', () => lead('next', { index: g.index })));
  if (g.phase === 'judging') {
    const open = g.answers.some((a) => a.correct === null);
    return bar(h('button.btn.primary', { type: 'button', id: 'close', disabled: open, onclick: () => lead('close') }, open ? 'Bewerte erst alle Antworten' : 'Auflösen'));
  }

  // Der Notausgang, falls jemand nicht mehr da ist und deshalb nichts weitergeht.
  if (g.judge && g.judge.by !== s.me) return bar(button('skip-judge', 'Als falsch werten', () => lead('judge', { correct: false }), false));

  if (g.quick) {
    const { stage, step, steps, voted } = g.quick;
    if (stage === 'ask') return bar(button('step', step + 1 < steps ? 'Weiter' : 'Zur Abstimmung', () => lead('step', { step })));
    return bar(missing(voted), close('Auflösen', voted.length === s.players.length));
  }
  if (g.doodle) {
    const { stage, step, steps } = g.doodle;
    const next = (label, primary) => button('step', label, () => lead('step', { step }), primary);
    if (stage === 'done') return bar(next(step + 1 < steps ? 'Der Nächste zeichnet' : 'Zur Übersicht', true));
    if (g.judge) return null;
    return stage === 'ready' ? bar(next('Überspringen', false)) : bar(close('Bild auflösen'));
  }
  if (q.input === 'all') return bar(missing(g.answered), close(q.kind === 'open' ? 'Antworten schließen' : 'Auflösen', g.allAnswered));
  if (q.input === 'buzzer') {
    if (g.buzz) return null;
    return bar(song(s, lead),
      g.hints && g.hints.nextWorth !== null && button('hint', `Nächster Tipp (dann ${g.hints.nextWorth} Punkte)`, () => lead('hint')),
      close('Auflösen'));
  }
  if (g.chain?.last || g.judge?.looked) return null;
  return bar(button('skip', 'Überspringen', () => lead('skip'), false), close('Auflösen'));
}

function song(s, lead) {
  const { song: now } = s.game;
  if (!now) return null;
  return [
    speaker(s, lead),
    h('button.btn.primary', { type: 'button', id: 'play', disabled: now.playing, onclick: () => { unlock(); lead('play'); } },
      icon('music'), now.playing ? 'Song läuft …' : !now.count ? 'Song spielen' : now.next.from ? 'Weiter spielen' : 'Von vorne spielen'),
    now.playing && !soundReady() && !now.everywhere && h('button.btn', { type: 'button', id: 'sound', onclick: () => unlock() }, icon('sound'), 'Ton einschalten'),
  ];
}

/** Wo der Song zu hören ist: nur auf dem Gerät des Quizmasters oder überall. */
function speaker(s, lead) {
  const { song: now } = s.game;
  if (!now) return null;
  const choice = (everywhere, label) => h('button', {
    type: 'button', id: everywhere ? 'speaker-all' : 'speaker-me', 'aria-pressed': String(now.everywhere === everywhere),
    onclick: () => { unlock(); lead('speaker', { everywhere }); },
  }, label);
  return h('div.segmented', { role: 'group', 'aria-label': 'Ton' }, choice(false, 'Nur bei mir'), choice(true, 'Auf allen Geräten'));
}
