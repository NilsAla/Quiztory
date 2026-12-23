// Probelauf: Der Quizmaster spielt sein Quiz allein durch, in derselben Ansicht wie die Spieler.
// Unten kommt eine Leiste dazu, mit der er sich selbst leitet.
import { api, busy, formatNumber, h } from './common.js';
import { icon } from './icons.js';
import { unlock } from './sound.js';

let looked = -1; // mündliche Frage, bei der er seine Antwort schon mit der Lösung vergleicht

export const startTrial = async (quizId) => {
  const { code } = await api('POST', '/api/trials', { quizId });
  location.href = `/probelauf/${code}`;
};

export function trialBar(s, room) {
  const g = s.game;
  const q = g.question;
  const lead = (type, data = {}) => room.send(type, { ...data, as: 'gm' });
  const button = (id, label, onclick, primary = true) => h('button.btn', { type: 'button', id, class: primary ? 'primary' : '', onclick }, label);
  const bar = (...nodes) => h('div.trial-bar', nodes);

  if (g.phase === 'intro') return bar(button('open', 'Frage zeigen', () => { looked = -1; lead('open', { index: g.index }); }));
  if (g.phase === 'reveal') return bar(button('next', g.index + 1 === g.total ? 'Zum Ergebnis' : 'Nächste Frage', () => lead('next', { index: g.index })));

  if (g.quick) return bar(button('step', g.quick.step + 1 < g.quick.steps ? 'Nächste Frage' : 'Fertig', () => lead('step', { step: g.quick.step })), h('p.muted', 'Abgestimmt wird erst mit mehreren Spielern.'));

  if (g.doodle) {
    if (g.doodle.stage === 'ready') return null; // los geht es oben
    const { stage, step, steps } = g.doodle;
    return bar(
      stage === 'draw' ? button('close', 'Fertig', () => lead('close')) : button('step', step + 1 < steps ? 'Nächstes Bild' : 'Zur Übersicht', () => lead('step', { step })),
      stage !== 'draw' && h('p.muted', 'Geraten wird erst mit mehreren Spielern.'));
  }

  const own = g.answers?.find((a) => a.playerId === s.me);
  if (g.phase === 'judging' && !own) return bar(button('close', 'Auflösen', () => lead('close')));

  // Getippte und mündliche Antworten bewertet sonst der Quizmaster, hier also er selbst.
  const spoken = q.kind === 'spoken' && (q.input === 'buzzer' ? g.buzz : g.turn);
  if (spoken && looked !== g.index) {
    return bar(button('look', 'Lösung ansehen', () => { looked = g.index; room.redraw(); }));
  }
  if (spoken || g.phase === 'judging' || g.buzz?.answer != null || g.turn?.answer != null) {
    const judge = (correct) => () => {
      lead('judge', { playerId: s.me, correct });
      if (g.phase === 'judging') lead('close');
    };
    return bar(
      h('p.status', 'Lösung: ', h('strong', String(s.trial.solution)), '. Lagst du richtig?'),
      h('div.judge', h('button.btn.right', { type: 'button', id: 'was-right', onclick: judge(true) }, 'Richtig'), h('button.btn.wrong', { type: 'button', id: 'was-wrong', onclick: judge(false) }, 'Falsch')));
  }
  if (g.buzz || g.chain?.last) return null; // geht gleich von selbst weiter

  const { song } = g;
  const done = q.input === 'all' && g.answers.length > 0;
  const hint = g.hints && g.hints.nextWorth !== null && !g.attempts.length;
  return bar(
    hint && button('hint', `Nächster Tipp (dann ${g.hints.nextWorth} Punkte)`, () => lead('hint')),
    song && h('button.btn.primary', {
      type: 'button', id: 'play', disabled: song.playing,
      onclick: () => { unlock(); if (!song.everywhere) lead('speaker', { everywhere: true }); lead('play'); },
    }, icon('music'), song.playing ? 'Song läuft …' : !song.count ? 'Song spielen' : song.next.from ? 'Weiter spielen' : 'Von vorne spielen'),
    button('close', 'Auflösen', () => lead('close'), done));
}

export const trialResult = (s) => h('section.card.notice',
  h('h1', 'Probelauf geschafft!'),
  h('p', 'Du hast ', h('strong', formatNumber(s.leaderboard[0].score)), ' Punkte geholt. Gespeichert wird davon nichts.'),
  h('div.actions',
    h('button.btn.primary', { type: 'button', onclick: busy(() => startTrial(s.trial.quizId)) }, icon('restart'), 'Noch mal'),
    h('a.btn', { href: '/quizze' }, 'Zu deinen Quizzen')));
