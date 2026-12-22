import { api, busy, formatNumber, h, INPUT_NAMES, LETTERS, mount, plural, toast } from './common.js';
import { intro } from './intro.js';
import { credit, picture } from './picture.js';
import { notes, picked, pill } from './pills.js';
import { countdown, leaderboard, live } from './live.js';
import { follow, soundReady, unlock } from './sound.js';

const app = document.getElementById('app');
const code = decodeURIComponent(location.pathname.split('/')[2]);
let invite = null;
let inviteFor = null;
let room;
const introSeen = { key: '', at: 0 };

const show = (q, value) => (q.kind === 'options' ? `${LETTERS[value]}: ${q.options[value]}` : `„${value}“`);

function loadInvite(s) {
  if (inviteFor === s.id) return;
  inviteFor = s.id;
  api('GET', `/api/rounds/${s.id}/invite`).then((data) => { invite = data; room.redraw(); }).catch((e) => toast(e.message));
}

const judge = (playerId, decided = null) => h('div.judge',
  h('button.btn.right', { class: decided === false ? 'unpicked' : '', 'aria-pressed': String(decided === true), onclick: () => room.send('judge', { playerId, correct: true }) }, 'Richtig'),
  h('button.btn.wrong', { class: decided === true ? 'unpicked' : '', 'aria-pressed': String(decided === false), onclick: () => room.send('judge', { playerId, correct: false }) }, 'Falsch'));

function players(s) {
  const game = s.game;
  const active = game?.buzz?.playerId ?? game?.turn?.playerId;
  return h('aside.card.scores',
    h('h2', s.status === 'lobby' ? `Spieler (${s.players.length} von ${s.maxPlayers})` : 'Punkte'),
    s.players.length
      ? h('ul', s.players.map((p) => h('li', { class: p.id === active ? 'active' : '' },
        h('span.dot', { class: p.online ? 'on' : '', title: p.online ? 'Verbunden' : 'Nicht verbunden' }),
        h('span.name', pill(s, p.id), !p.online && h('small', ' offline')),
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

const clock = (ms) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

/** Song starten und wählen, wo er zu hören ist. */
function songPanel(s) {
  const { song, phase, buzz, question: q } = s.game;
  if (!song || !['intro', 'question'].includes(phase)) return null;
  const speaker = (everywhere, label) => h('button', {
    type: 'button', id: everywhere ? 'speaker-all' : 'speaker-me', 'aria-pressed': String(song.everywhere === everywhere),
    onclick: () => { unlock(); room.send('speaker', { everywhere }); },
  }, label);
  const seconds = plural(q.snippetSeconds, 'Sekunde', 'Sekunden');
  return h('div.song',
    phase === 'question' && [
      h('button.btn.primary.big', { id: 'play', disabled: song.playing || Boolean(buzz), onclick: () => { unlock(); room.send('play'); } },
        song.playing ? 'Song läuft …' : song.count ? `Weitere ${seconds} spielen` : `${seconds} Song spielen`),
      h('div.timer-slot', song.playing ? countdown(song) : h('p.muted', `Gespielt bis ${clock(song.position)} von ${clock(song.durationMs)}`)),
    ],
    h('div.speaker', h('span', { id: 'speaker-label' }, 'Ton'),
      h('div.segmented', { role: 'group', 'aria-labelledby': 'speaker-label' }, speaker(false, 'Nur bei mir'), speaker(true, 'Auf allen Geräten'))),
    song.playing && !soundReady() && h('button.btn', { id: 'sound', onclick: () => { unlock(); } }, 'Ton einschalten'));
}

/** Was gerade passiert und was der Quizmaster tun kann. */
function control(s) {
  const g = s.game;
  const q = g.question;
  const last = g.index + 1 === g.total;
  const close = (label, primary) => h('button.btn', { id: 'close', class: primary ? 'primary' : '', onclick: () => room.send('close') }, label);

  if (g.phase === 'intro') {
    const key = `${s.id}-${g.index}`;
    if (introSeen.key !== key) Object.assign(introSeen, { key, at: performance.now() });
    // Ein Doppelklick auf "Nächste Frage" soll die Ankündigung nicht gleich wegklicken.
    const open = () => performance.now() - introSeen.at > 500 && room.send('open', { index: g.index });
    return [h('button.btn.primary.big', { id: 'open', onclick: open }, 'Frage zeigen')];
  }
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
      g.allAnswered
        ? h('p.status.ready', 'Alle haben geantwortet')
        : h('p.status.waiting', 'Es fehlen noch', h('span.pills', s.players.filter((p) => !g.answered.includes(p.id)).map((p) => pill(s, p.id)))),
      close(q.kind === 'open' ? 'Antworten schließen' : 'Auflösen', g.allAnswered),
    ];
  }
  if (q.input === 'buzzer') {
    if (g.song?.count === 0) return [h('p.status', 'Buzzer sind gesperrt, bis der Song läuft'), close('Auflösen')];
    if (!g.buzz) return [h('p.status', g.attempts.length ? 'Buzzer ist wieder frei' : 'Buzzer ist frei'), close('Auflösen')];
    if (q.kind === 'spoken') return [h('p.status', pill(s, g.buzz.playerId), ' hat gebuzzert. Stimmt die Antwort?'), g.buzz.endsAt != null && countdown(g.buzz), judge(g.buzz.playerId)];
    if (g.buzz.answer === null) return [h('p.status', pill(s, g.buzz.playerId), ' hat gebuzzert'), countdown(g.buzz)];
    return [h('p.status', pill(s, g.buzz.playerId), ' sagt: ', show(q, g.buzz.answer)), judge(g.buzz.playerId)];
  }
  if (g.turn?.answer != null) return [h('p.status', pill(s, g.turn.playerId), ' sagt: ', show(q, g.turn.answer)), judge(g.turn.playerId)];
  return [
    h('p.status', pill(s, g.turn.playerId), ' ist dran'),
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
    h('p.muted', `Frage ${g.index + 1} von ${g.total}`, g.phase !== 'intro' && ` · ${INPUT_NAMES[q.input]} · ${q.points} Punkte${q.penalty ? ', falsch kostet Punkte' : ''}`),
    g.phase === 'intro' && [intro(s), songPanel(s), h('div.control', control(s)), h('p.muted', 'Nur du siehst die Frage schon:')],
    h('h1.question-text', q.text),
    picture(s.code, g, { gm: true }),
    credit(g.credit),
    g.phase !== 'intro' && g.image && g.image.effect !== 'none' && h('p.muted.reveal-state', revealState(g)),
    q.kind === 'options'
      ? h('ol.gm-options', { class: g.phase === 'reveal' ? 'resolved' : '' }, q.options.map((o, i) => h('li', { class: i === g.solution ? 'correct' : '' },
        h('span.badge', LETTERS[i]),
        h('span.option-text', o, i === g.solution && h('span.right-tag', 'Richtig')),
        picked(s, i))))
      : h('p.solution', 'Lösung: ', h('strong', q.kind === 'estimate' ? formatNumber(g.solution) : g.solution)),
    g.phase === 'question' && songPanel(s),
    notes(s, (a) => g.phase === 'judging' && judge(a.playerId, a.correct)),
    g.phase !== 'intro' && h('div.control', control(s)));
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
  room = live({ code, gm: true, draw, onState: (s) => follow(code, s, { gm: true, onChange: () => room.redraw() }), gone: () => message('Diese Runde wurde gelöscht') });
})();
