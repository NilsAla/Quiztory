import { api, busy, formatNumber, h, INPUT_NAMES, LETTERS, mount, plural, toast } from './common.js';
import { chainBoard, chainNews, hintBoard, orderList } from './boards.js';
import { helpButton } from './feedback.js';
import { covered, coveredSolution, guessToggle, withoutSpoilers } from './guess.js';
import { intro } from './intro.js';
import { credit, picture } from './picture.js';
import { notes, picked, pill } from './pills.js';
import { countdown, leaderboard, live } from './live.js';
import { doodleBoard, doodleLive, doodleOutcome, doodleState } from './doodle.js';
import { judgeButtons } from './lead.js';
import { quickBoard } from './quick.js';
import { follow, soundReady, unlock } from './sound.js';
import { icon } from './icons.js';
import { ask, header, menu, notice, progress, toggle } from './ui.js';

const app = document.getElementById('app');
const code = decodeURIComponent(location.pathname.split('/')[2]);
let invite = null;
let inviteFor = null;
let room;
const introSeen = { key: '', at: 0 };

const redraw = () => room.redraw();
const show = (q, value) => (q.kind === 'options' ? `${LETTERS[value]}: ${q.options[value]}` : `„${value}“`);

function loadInvite(s) {
  if (inviteFor === s.id) return;
  inviteFor = s.id;
  api('GET', `/api/rounds/${s.id}/invite`).then((data) => { invite = data; room.redraw(); }).catch((e) => toast(e.message));
}

const judge = (playerId, decided = null) => judgeButtons((correct) => room.send('judge', { playerId, correct }), decided);

function players(s) {
  const game = s.game;
  const active = game?.buzz?.playerId ?? game?.turn?.playerId;
  return h('aside.card.scores',
    h('h2', s.status === 'lobby' ? `Spieler (${s.players.length} von ${s.maxPlayers})` : 'Punkte'),
    s.players.length
      ? h('ul', s.players.map((p) => h('li', { class: p.id === active ? 'active' : '' },
        h('span.dot', { class: p.online ? 'on' : '', title: p.online ? 'Verbunden' : 'Nicht verbunden' }),
        h('span.name', pill(s, p.id), !p.online && h('small', ' offline')),
        game?.answered?.includes(p.id) && game.phase === 'question' && h('span.tick', { title: 'Hat geantwortet' }, icon('check')),
        s.status === 'lobby'
          ? h('button.icon', { 'aria-label': `${p.name} entfernen`, onclick: async () => { if (await ask(`${p.name} entfernen?`, { yes: 'Entfernen' })) room.send('kick', { playerId: p.id }); } }, icon('close'))
          : h('span.score', String(p.score)))))
      : h('p.muted', 'Noch niemand da.'),
    s.status !== 'lobby' && h('p.muted.code-line', 'Code: ', h('span.code-inline', s.code)));
}

function lobby(s) {
  loadInvite(s);
  return h('section.card.lobby',
    h('p.muted', 'Mit diesem Code spielen deine Freunde mit:'),
    h('p.code', s.code),
    invite && h('img.qr', { src: invite.qr, alt: 'QR-Code zum Mitspielen', width: 240, height: 240 }),
    invite && h('span.link', invite.url),
    invite && h('button.btn.small', {
      onclick: async () => {
        try { await navigator.clipboard.writeText(invite.url); toast('Link kopiert.'); } catch { toast('Kopieren geht hier nicht. Markier den Link von Hand.'); }
      },
    }, icon('copy'), 'Link kopieren'),
    h('div.speaker', h('span', { id: 'size-label' }, 'Spieler'),
      h('div.segmented', { role: 'group', 'aria-labelledby': 'size-label' }, s.sizes.map((max) => h('button', {
        type: 'button', id: `size-${max}`, 'aria-pressed': String(s.maxPlayers === max), disabled: s.players.length > max,
        onclick: () => room.send('size', { max }),
      }, `Bis ${max}`)))),
    s.shortages.length > 0 && h('div.shortage', { role: 'status' },
      h('p', h('strong', `Für ${s.maxPlayers} Spieler fehlt noch was`)),
      s.shortages.map((line) => h('p', line)),
      h('a.btn.small', { href: `/quiz/${s.quizId}` }, icon('edit'), 'Quiz ergänzen')),
    h('button.btn.primary.big', { id: 'start', disabled: !s.players.length, onclick: () => room.send('start') },
      s.players.length ? `Mit ${plural(s.players.length, 'Spieler', 'Spielern')} starten` : 'Warte auf Spieler'),
    h('div.guess-box',
      toggle('seat', 'Ich spiele mit', Boolean(s.host), busy(async () => { try { await api(s.host ? 'DELETE' : 'POST', `/api/rounds/${s.id}/seat`); } finally { redraw(); } })),
      h('p.muted', s.host ? 'Du buzzerst, zeichnest und sammelst Punkte wie alle. Die Lösung siehst du nicht vorher, und mündliche Antworten bewertet jeder selbst.' : 'Mit eigenem Buzzer und Punkten.')),
    !s.host && h('div.guess-box', guessToggle(redraw), h('p.muted', 'Du leitest nur, aber die Lösung bleibt verdeckt, bis der Erste buzzert oder alle geantwortet haben.')));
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
  const seconds = plural(Math.max(1, Math.round(song.next.lengthMs / 1000)), 'Sekunde', 'Sekunden');
  const label = !song.count ? `${seconds} Song spielen` : song.next.from ? `Weitere ${seconds} spielen` : `Von vorne: ${seconds} spielen`;
  return h('div.song',
    phase === 'question' && [
      h('button.btn.primary.big', { id: 'play', disabled: song.playing || Boolean(buzz), onclick: () => { unlock(); room.send('play'); } },
        icon('music'), song.playing ? 'Song läuft …' : label),
      h('div.timer-slot', song.playing ? countdown(song) : h('p.muted', `Gespielt bis ${clock(song.position)} von ${clock(song.durationMs)}`)),
    ],
    h('div.speaker', h('span', { id: 'speaker-label' }, 'Ton'),
      h('div.segmented', { role: 'group', 'aria-labelledby': 'speaker-label' }, speaker(false, 'Nur bei mir'), speaker(true, 'Auf allen Geräten'))),
    song.playing && !soundReady() && h('button.btn', { id: 'sound', onclick: () => { unlock(); } }, icon('sound'), 'Ton einschalten'));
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
  if (g.quick?.stage === 'ask') {
    const { step, steps } = g.quick;
    return [h('p.status', pill(s, g.turn.playerId), ' antwortet'),
      h('div.actions',
        h('button.btn.primary', { id: 'step', onclick: () => room.send('step', { step }) }, step + 1 < steps ? 'Weiter' : 'Zur Abstimmung'),
        step + 1 < steps && step > 0 && close('Schon abstimmen'))];
  }
  if (g.quick) {
    const open = s.players.filter((p) => !g.quick.voted.includes(p.id));
    return [open.length ? h('p.status.waiting', 'Es fehlen noch', h('span.pills', open.map((p) => pill(s, p.id)))) : h('p.status.ready', 'Alle haben abgestimmt'), close('Auflösen', !open.length)];
  }
  if (g.doodle) {
    const { stage, step, steps } = g.doodle;
    const next = (label, primary) => h('button.btn', { id: 'step', class: primary ? 'primary' : '', onclick: () => room.send('step', { step }) }, label);
    if (stage === 'done') return [doodleOutcome(s), next(step + 1 < steps ? 'Der Nächste zeichnet' : 'Zur Übersicht', true)];
    if (stage === 'ready') return [h('p.status', pill(s, g.turn.playerId), ' sieht sich das Wort an'), next('Überspringen')];
    if (g.buzz) return [h('p.status', pill(s, g.buzz.playerId), ' hat gebuzzert. Stimmt die Antwort?'), judge(g.buzz.playerId)];
    return [h('p.status', pill(s, g.turn.playerId), ' zeichnet'), close('Auflösen')];
  }
  if (q.input === 'buzzer') {
    if (g.song?.count === 0) return [h('p.status', 'Buzzer sind gesperrt, bis der Song läuft'), close('Auflösen')];
    if (!g.buzz && g.hints && g.hints.nextWorth !== null) {
      return [h('p.status', g.attempts.length ? 'Buzzer ist wieder frei' : 'Buzzer ist frei'),
        h('div.actions', h('button.btn.primary', { id: 'hint', onclick: () => room.send('hint') }, `Nächster Tipp (dann ${plural(g.hints.nextWorth, 'Punkt', 'Punkte')})`), close('Auflösen'))];
    }
    if (!g.buzz) return [h('p.status', g.attempts.length ? 'Buzzer ist wieder frei' : 'Buzzer ist frei'), close('Auflösen')];
    if (q.kind === 'spoken') return [h('p.status', pill(s, g.buzz.playerId), ' hat gebuzzert. Stimmt die Antwort?'), g.buzz.endsAt != null && countdown(g.buzz), judge(g.buzz.playerId)];
    if (g.buzz.answer === null) return [h('p.status', pill(s, g.buzz.playerId), ' hat gebuzzert'), countdown(g.buzz)];
    return [h('p.status', pill(s, g.buzz.playerId), ' sagt: ', show(q, g.buzz.answer)), judge(g.buzz.playerId)];
  }
  if (g.chain?.last) return [chainNews(s), close('Auflösen')];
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

const text = (state) => {
  const secret = covered(state);
  const s = secret ? withoutSpoilers(state) : state;
  const g = s.game;
  const q = g.question;
  return [
    h('h1.question-text', q.text),
    picture(s.code, g, { gm: true, full: !secret }),
    credit(g.credit),
    g.phase !== 'intro' && g.image && g.image.effect !== 'none' && h('p.muted.reveal-state', revealState(g)),
    q.kind === 'options' && h('ol.gm-options', { class: g.phase === 'reveal' ? 'resolved' : '' }, q.options.map((o, i) => h('li', { class: `${i === g.solution ? 'correct' : ''} ${o.length > 16 ? 'long' : ''}` },
        h('span.badge', LETTERS[i]),
        h('span.option-text', o, i === g.solution && h('span.right-tag', 'Richtig')),
        picked(s, i)))),
    hintBoard(g),
    chainBoard(s),
    quickBoard(s),
    g.phase !== 'intro' && doodleBoard(s),
    q.kind === 'order' && (g.solution ? orderList(g.solution) : h('ul.order-list', g.order.items.map((item) => h('li', h('span.option-text', item))))),
    g.doodle && g.phase === 'reveal' ? null : secret ? coveredSolution(s, redraw)
      : !['options', 'order', 'chain', 'quickfire'].includes(q.kind) && h('p.solution', 'Lösung: ', h('strong', q.kind === 'estimate' ? formatNumber(g.solution) : g.solution)),
  ];
};

/** Die Knöpfe stehen immer unten in der Karte, egal was gerade passiert. */
function question(s) {
  const g = s.game;
  const q = g.question;
  return h('section.card.stage',
    h('div.stage-head',
      h('p.muted', g.phase === 'intro' ? 'Das sehen gerade alle:' : `${INPUT_NAMES[q.input]} · ${g.hints?.worth ?? q.points} Punkte${g.chain ? ' pro Antwort' : g.quick ? ' Abzug' : ''}${q.penalty ? ', falsch kostet Punkte' : ''}`),
      guessToggle(redraw)),
    g.phase === 'intro'
      ? [intro(s), h('div.preview', h('p.muted', 'Nur du siehst schon die Frage:'), text(s)), songPanel(s)]
      : [text(s), songPanel(s), !covered(s) && notes(s, (a) => g.phase === 'judging' && judge(a.playerId, a.correct))],
    h('div.control', control(s)));
}

const restart = (s) => busy(async () => {
  if (s.status === 'running' && !(await ask('Von vorne starten?', { text: 'Alle Punkte dieser Runde gehen verloren.', yes: 'Von vorne starten' }))) return;
  await api('POST', `/api/rounds/${s.id}/restart`);
});

function draw(s) {
  document.title = `${s.title} · Quiztory`;
  const running = s.status === 'running';
  if (running && s.host) return location.replace(`/r/${s.code}`); // hier stünde die Lösung
  mount(app,
    header({ home: '/quizze', title: running ? `Frage ${s.game.index + 1} von ${s.game.total}` : s.title, actions: [
      helpButton(code, { gm: true }),
      menu('round-menu', 'Mehr zur Runde', [
        { label: 'Zu deinen Quizzen', icon: 'back', href: '/quizze' },
        running && { label: 'Von vorne starten', icon: 'restart', danger: true, onclick: restart(s) },
      ]),
    ] }),
    running && h('div.host-progress', progress(s.game.index, s.game.total)),
    h('div.host-grid',
      s.status === 'lobby' ? lobby(s)
        : s.status === 'finished'
          ? h('section.card.result', leaderboard(s.leaderboard), h('div.actions',
            h('button.btn.primary', { onclick: restart(s) }, icon('restart'), 'Noch mal spielen'), h('a.btn', { href: '/quizze' }, 'Zu deinen Quizzen')))
          : question(s),
      s.status !== 'finished' && players(s)));
}

const message = (title) => mount(app, header({ home: '/quizze' }), notice(title, null, '/quizze', 'Zu deinen Quizzen'));

busy(async () => {
  const { user } = await api('GET', '/api/me');
  if (!user) { location.href = '/'; return; }
  const mine = (await api('GET', '/api/rounds')).some((r) => r.code === code);
  if (!mine) return message('Diese Runde gibt es nicht');
  room = live({ code, gm: true, draw, onLive: doodleLive, onState: (s) => { doodleState(s, room); follow(code, s, { gm: true, onChange: () => room.redraw() }); }, gone: () => message('Diese Runde wurde gelöscht') });
})();
