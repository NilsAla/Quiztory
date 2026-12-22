import { api, busy, h, INPUT_NAMES, LETTERS, mount, plural, toast } from './common.js';
import { picture } from './picture.js';
import { countdown, leaderboard, live } from './live.js';

const app = document.getElementById('app');
const code = decodeURIComponent(location.pathname.split('/')[2]);
let invite = null;
let inviteFor = null;
let room;

const nameOf = (s, id) => s.players.find((p) => p.id === id)?.name ?? '?';
const show = (q, value) => (q.kind === 'options' ? `${LETTERS[value]}: ${q.options[value]}` : `„${value}“`);

function loadInvite(s) {
  if (inviteFor === s.id) return;
  inviteFor = s.id;
  api('GET', `/api/rounds/${s.id}/invite`).then((data) => { invite = data; room.redraw(); }).catch((e) => toast(e.message));
}

const judge = (playerId) => h('div.judge',
  h('button.btn.right', { onclick: () => room.send('judge', { playerId, correct: true }) }, 'Richtig'),
  h('button.btn.wrong', { onclick: () => room.send('judge', { playerId, correct: false }) }, 'Falsch'));

function players(s) {
  const game = s.game;
  const active = game?.buzz?.playerId ?? game?.turn?.playerId;
  return h('aside.card.scores',
    h('h2', s.status === 'lobby' ? `Spieler (${s.players.length} von ${s.maxPlayers})` : 'Punkte'),
    s.players.length
      ? h('ul', s.players.map((p) => h('li', { class: p.id === active ? 'active' : '' },
        h('span.dot', { class: p.online ? 'on' : '', title: p.online ? 'Verbunden' : 'Nicht verbunden' }),
        h('span.name', p.name, !p.online && h('small', ' offline')),
        game?.answered?.includes(p.id) && game.phase === 'question' && h('span.tick', { title: 'Hat geantwortet' }, '✓'),
        s.status === 'lobby'
          ? h('button.icon', { 'aria-label': `${p.name} entfernen`, onclick: () => confirm(`${p.name} entfernen?`) && room.send('kick', { playerId: p.id }) }, '×')
          : h('span.score', String(p.score)))))
      : h('p.muted', 'Noch niemand da.'),
    s.status !== 'lobby' && h('p.muted.code-line', 'Code: ', h('span.code-inline', s.code)));
}

function lobby(s) {
  loadInvite(s);
  return h('section.card.lobby',
    h('p', 'Sag deinen Freunden diesen Code:'),
    h('p.code', s.code),
    invite && h('img.qr', { src: invite.qr, alt: 'QR-Code zum Mitspielen', width: 240, height: 240 }),
    invite && h('div.link-row',
      h('span.link', invite.url),
      h('button.btn.small', {
        onclick: async () => {
          try { await navigator.clipboard.writeText(invite.url); toast('Link kopiert.'); } catch { toast('Kopieren geht hier nicht. Markier den Link von Hand.'); }
        },
      }, 'Link kopieren')),
    h('button.btn.primary.big', { id: 'start', disabled: !s.players.length, onclick: () => room.send('start') },
      s.players.length ? `Mit ${plural(s.players.length, 'Spieler', 'Spielern')} starten` : 'Warte auf Spieler'));
}

function attempts(s) {
  const text = { timeout: 'keine Antwort', skipped: 'übersprungen' };
  return s.game.attempts.length > 0 && h('ul.attempts', s.game.attempts.map((a) =>
    h('li', { class: a.reason === 'correct' ? 'ok' : 'no' }, h('strong', nameOf(s, a.playerId)), ' ', text[a.reason] ?? (a.value === null ? (a.reason === 'correct' ? 'richtig' : 'falsch') : show(s.game.question, a.value)))));
}

/** Was gerade passiert und was der Quizmaster tun kann. */
function control(s) {
  const g = s.game;
  const q = g.question;
  const last = g.index + 1 === g.total;
  const close = (label, primary) => h('button.btn', { id: 'close', class: primary ? 'primary' : '', onclick: () => room.send('close') }, label);

  if (g.phase === 'reveal') {
    return [h('button.btn.primary.big', { id: 'next', onclick: () => room.send('next', { index: g.index }) }, last ? 'Zum Ergebnis' : 'Nächste Frage')];
  }
  if (q.input === 'all') {
    if (g.phase === 'judging') {
      const open = g.answers.filter((a) => a.correct === null).length;
      return [
        h('p.status', open ? `Noch ${plural(open, 'Antwort', 'Antworten')} zu bewerten` : 'Alles bewertet'),
        h('button.btn.primary', { id: 'close', disabled: open > 0, onclick: () => room.send('close') }, 'Auflösen'),
      ];
    }
    return [
      h('p.status', { class: g.allAnswered ? 'ready' : '' }, g.allAnswered ? 'Alle haben geantwortet' : `${g.answered.length} von ${s.players.length} haben geantwortet`),
      close(q.kind === 'open' ? 'Antworten schließen' : 'Auflösen', g.allAnswered),
    ];
  }
  if (q.input === 'buzzer') {
    if (!g.buzz) return [h('p.status', g.attempts.length ? 'Buzzer ist wieder frei' : 'Buzzer ist frei'), close('Auflösen')];
    if (q.kind === 'spoken') return [h('p.status', h('strong', nameOf(s, g.buzz.playerId)), ' hat gebuzzert. Stimmt die Antwort?'), judge(g.buzz.playerId)];
    if (g.buzz.answer === null) return [h('p.status', h('strong', nameOf(s, g.buzz.playerId)), ' hat gebuzzert'), countdown(g.buzz)];
    return [h('p.status', h('strong', nameOf(s, g.buzz.playerId)), ' sagt: ', show(q, g.buzz.answer)), judge(g.buzz.playerId)];
  }
  if (g.turn?.answer != null) return [h('p.status', h('strong', nameOf(s, g.turn.playerId)), ' sagt: ', show(q, g.turn.answer)), judge(g.turn.playerId)];
  return [
    h('p.status', h('strong', nameOf(s, g.turn.playerId)), ' ist dran'),
    q.kind === 'spoken' && judge(g.turn.playerId),
    h('div.actions', h('button.btn', { onclick: () => room.send('skip') }, 'Überspringen'), close('Auflösen')),
  ];
}

function revealState({ image, phase, buzz }) {
  const shown = Math.round(((image.stage + 1) / (image.last + 1)) * 100);
  const text = image.effect === 'blur' ? `Die Spieler sehen es zu ${shown} % scharf` : `Die Spieler sehen ${shown} % davon`;
  return phase === 'question' && buzz ? `${text}, angehalten` : text;
}

function question(s) {
  const g = s.game;
  const q = g.question;
  return h('section.card.stage',
    h('p.muted', `Frage ${g.index + 1} von ${g.total} · ${INPUT_NAMES[q.input]} · ${q.points} Punkte${q.penalty ? ', falsch kostet Punkte' : ''}`),
    h('h1.question-text', q.text),
    picture(s.code, g, { gm: true }),
    g.image && g.image.effect !== 'none' && h('p.muted.reveal-state', revealState(g)),
    q.kind === 'options'
      ? h('ol.gm-options', q.options.map((o, i) => h('li', { class: i === g.solution ? 'correct' : '' }, h('span.letter', LETTERS[i]), h('span', o), i === g.solution && h('span.tick', { 'aria-label': 'richtig' }, '✓'))))
      : h('p.solution', 'Lösung: ', h('strong', g.solution)),
    g.answers?.length > 0 && h('ul.answers', g.answers.map((a) => h('li', { class: a.correct === true ? 'ok' : a.correct === false ? 'no' : '' },
      h('span', h('strong', nameOf(s, a.playerId)), ' ', show(q, a.value)),
      g.phase === 'judging' && judge(a.playerId)))),
    attempts(s),
    h('div.control', control(s)));
}

const restart = (s) => busy(async () => {
  if (s.status === 'running' && !confirm('Runde von vorne starten? Alle Punkte gehen verloren.')) return;
  await api('POST', `/api/rounds/${s.id}/restart`);
});

function draw(s) {
  document.title = `${s.title} · Quiztory`;
  mount(app,
    h('header.top',
      h('a.logo', { href: '/quizze' }, 'Quiztory'),
      h('span.title', s.title),
      s.status === 'running' && h('button.btn.ghost', { onclick: restart(s) }, 'Neu starten')),
    h('div.host-grid',
      s.status === 'lobby' ? lobby(s)
        : s.status === 'finished'
          ? h('section.card.result', leaderboard(s.leaderboard), h('div.actions',
            h('button.btn.primary', { onclick: restart(s) }, 'Noch mal spielen'), h('a.btn', { href: '/quizze' }, 'Zu deinen Quizzen')))
          : question(s),
      s.status !== 'finished' && players(s)));
}

function message(title) {
  mount(app, h('header.top', h('a.logo', { href: '/quizze' }, 'Quiztory')),
    h('section.card', h('h1', title), h('a.btn.primary', { href: '/quizze' }, 'Zu deinen Quizzen')));
}

busy(async () => {
  const { user } = await api('GET', '/api/me');
  if (!user) { location.href = '/'; return; }
  const mine = (await api('GET', '/api/rounds')).some((r) => r.code === code);
  if (!mine) return message('Diese Runde gibt es nicht');
  room = live({ code, gm: true, draw, gone: () => message('Diese Runde wurde gelöscht') });
})();
