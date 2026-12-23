import { api, busy, formatNumber, h, LETTERS, mount } from './common.js';
import { chainBoard, chainButtons, chainNews, chainTotal, hintBoard, orderList, orderPicker, orderResult, signed } from './boards.js';
import { helpButton } from './feedback.js';
import { intro } from './intro.js';
import { credit, picture } from './picture.js';
import { notes, picked, pill } from './pills.js';
import { countdown, leaderboard, live } from './live.js';
import { doodleBoard, doodleLive, doodleState, doodleStatus } from './doodle.js';
import { quickBoard, quickStatus, quickVote } from './quick.js';
import { follow, soundReady, unlock } from './sound.js';
import { icon } from './icons.js';
import { renameMe } from './names.js';
import { judgePanel, leadBar, leadJudge } from './lead.js';
import { trialBar, trialResult } from './trial.js';
import { ask, header, notice, progress, themeButton } from './ui.js';

const app = document.getElementById('app');
const code = decodeURIComponent(location.pathname.split('/')[2]);
let room;
let showAll = false;
let openedAt = 0;
addEventListener('click', (e) => { if (showAll && !e.target.closest('.score-box')) { showAll = false; room.redraw(); } });
const drafts = {}; // Frage-Nummer -> angefangener Text

const nameOf = (s, id) => (id === s.me ? 'Du' : s.players.find((p) => p.id === id)?.name ?? '?');
/** Spielt der Quizmaster mit, bewertet jeder seine Antwort selbst, siehe lead.js. */
const verdict = (s) => (s.trial || s.host ? '' : '. Der Quizmaster entscheidet.');
const show = (q, value) => (q.kind === 'options' ? `${LETTERS[value]}: ${q.options[value]}` : `„${value}“`);

const rename = (s) => renameMe(s.players.find((p) => p.id === s.me).name, { code });

/** Eigener Knopf für die Rangliste. Bleibt offen, bis man daneben tippt, und zählt live mit. */
function ranking(s) {
  const rank = (p) => 1 + s.players.filter((o) => o.score > p.score).length; // Punktgleiche teilen sich den Platz
  return h('div.score-box',
    h('button.btn.rank-button', { id: 'score', type: 'button', 'aria-expanded': String(showAll), onclick: () => { showAll = !showAll; openedAt = performance.now(); room.redraw(); } }, icon('trophy'), 'Rangliste'),
    showAll && h('div.score-list', { class: performance.now() - openedAt < 160 ? 'opening' : '' },
      h('h2', 'Rangliste'),
      h('ol', [...s.players].sort((x, y) => y.score - x.score).map((p) =>
        h('li', { class: p.id === s.me ? 'me' : '' }, h('span.rank', `${rank(p)}.`), h('span.name', p.name), h('span', String(p.score))))),
      h('button.btn.small', { type: 'button', id: 'rename', onclick: () => { showAll = false; room.redraw(); rename(s); } }, icon('edit'), 'Deinen Namen ändern')));
}

/** Darf ich gerade antworten? */
function canAnswer(s) {
  const g = s.game;
  if (g.phase !== 'question' || ['spoken', 'quickfire', 'doodle'].includes(g.question.kind)) return false; // mündlich
  if (g.question.input === 'buzzer') return g.buzz?.playerId === s.me && g.buzz.answer === null;
  if (s.paused) return false;
  if (g.chain) return g.turn?.playerId === s.me;
  if (g.question.input === 'turns') return g.turn?.playerId === s.me && g.turn.answer === null;
  return !g.answers.length || g.question.editable;
}

function statusLine(s) {
  const g = s.game;
  const q = g.question;
  const mine = g.attempts.find((a) => a.playerId === s.me);

  const worth = g.hints?.worth ?? q.points;

  if (g.judge?.looked && q.kind === 'spoken') return h('p.status', g.judge.by === s.me ? 'Lagst du richtig?' : `${nameOf(s, g.judge.by)} vergleicht mit der Lösung`);
  if (g.quick) return quickStatus(s);
  if (g.doodle) return doodleStatus(s);
  if (g.phase === 'reveal' && g.chain) {
    const { right, total, points } = chainTotal(g, s.me);
    return total ? h('p.status', { class: points > 0 ? 'good' : '' }, `${right} von ${total} richtig${points ? `, ${signed(points)}` : ''}`) : h('p.status', 'Aufgelöst');
  }
  if (g.phase === 'reveal' && q.kind === 'order') {
    const own = g.answers.find((a) => a.playerId === s.me);
    return own ? h('p.status', { class: own.points > 0 ? 'good' : 'bad' }, orderResult(own, g.solution.length)) : h('p.status', 'Aufgelöst');
  }
  if (g.phase === 'reveal') {
    const won = q.input === 'all' ? g.answers.find((a) => a.playerId === s.me)?.correct : mine?.reason === 'correct';
    const tried = q.input === 'all' ? g.answers.some((a) => a.playerId === s.me) : mine && mine.reason !== 'skipped';
    if (q.kind === 'estimate' && tried) {
      return won ? h('p.status.good', `Am nächsten dran! +${q.points}`) : h('p.status.bad', 'Jemand war näher dran');
    }
    if (won) return h('p.status.good', `Richtig! +${worth}`);
    if (tried) return h('p.status.bad', q.penalty && !g.hints ? `Leider falsch, −${q.points}` : 'Leider falsch');
    return h('p.status', 'Aufgelöst');
  }
  if (g.phase === 'judging') return h('p.status', s.leads ? 'Welche Antworten stimmen?' : s.trial ? 'Vergleich deine Antwort mit der Lösung' : 'Der Quizmaster bewertet die Antworten');
  if (q.input === 'all') {
    if (!g.answers.length) return h('p.status', { estimate: 'Was schätzt du?', order: 'Wie ist die Reihenfolge?' }[q.kind] ?? 'Was meinst du?');
    return h('p.status.good', q.editable ? 'Abgegeben. Du kannst noch ändern.' : 'Abgegeben');
  }
  if (q.input === 'buzzer') {
    if (g.buzz?.answer != null) return h('p.status', `${nameOf(s, g.buzz.playerId)}: ${show(q, g.buzz.answer)}${verdict(s)}`);
    if (g.buzz && q.kind === 'spoken') return h('p.status', { class: g.buzz.playerId === s.me ? 'good' : '' }, g.buzz.playerId === s.me ? 'Du bist dran! Sag deine Antwort.' : `${nameOf(s, g.buzz.playerId)} antwortet`);
    if (g.buzz) return h('p.status', { class: g.buzz.playerId === s.me ? 'good' : '' }, g.buzz.playerId === s.me ? 'Du bist dran, schnell!' : `${nameOf(s, g.buzz.playerId)} hat gebuzzert`);
    if (mine) return h('p.status', 'Du hattest deinen Versuch');
    if (g.song?.count === 0) return h('p.status', 'Gleich geht der Song los');
    if (g.song?.playing) return h('p.status', 'Hör gut hin!');
    return h('p.status', g.attempts.length ? 'Der Buzzer ist wieder frei!' : 'Wer weiß es?');
  }
  if (g.chain?.last) return chainNews(s);
  if (g.turn?.answer != null) return h('p.status', `${nameOf(s, g.turn.playerId)}: ${show(q, g.turn.answer)}${verdict(s)}`);
  return g.turn?.playerId === s.me ? h('p.status.good', q.kind === 'spoken' ? 'Du bist dran! Sag deine Antwort.' : 'Du bist dran!') : h('p.status', `${nameOf(s, g.turn?.playerId)} ist dran`);
}

function answerArea(s) {
  const g = s.game;
  const q = g.question;
  const enabled = canAnswer(s);
  const mine = g.answers?.find((a) => a.playerId === s.me)?.value;

  if (g.doodle) return null; // geantwortet wird laut
  if (g.quick) return quickVote(s, (playerId) => room.send('vote', { playerId }));
  if (g.chain) return g.phase !== 'reveal' && chainButtons(s, enabled, (value) => room.send('answer', { value }));
  if (q.kind === 'order') {
    const { items } = g.order;
    const own = mine?.map((i) => items[i]);
    if (g.phase === 'reveal') return orderList(g.solution, own);
    if (!enabled) return own && orderList(own);
    return orderPicker({ key: `${g.index}|${items.join('|')}`, items, sent: mine, redraw: room.redraw, send: (value) => room.send('answer', { value }) });
  }
  if (q.kind === 'options') {
    const myTry = g.attempts.find((a) => a.playerId === s.me)?.value;
    const tried = new Set(g.attempts.filter((a) => a.reason === 'wrong').map((a) => a.value));
    const chosen = mine ?? myTry;
    return h('div.tiles', { class: enabled ? '' : 'locked' }, q.options.map((option, i) => {
      const solved = g.phase === 'reveal';
      let state = ''; // Grün: richtig. Rot: von mir falsch gewählt. Grau: der Rest. Gelb: meine offene Wahl.
      if (solved && i === g.solution) state = 'correct';
      else if (i === chosen && (solved || tried.has(i))) state = 'mistake';
      else if (solved || tried.has(i)) state = 'gray';
      else if (i === chosen) state = 'chosen';
      else if (chosen !== undefined && !enabled) state = 'gray';
      const mark = { correct: ' ✓', mistake: ' ✗' }[state];
      return h('button.tile', { id: `tile-${i}`, class: `${state} ${option.length > 16 ? 'long' : ''}`, disabled: !enabled, 'aria-pressed': String(mine === i), onclick: () => room.send('answer', { value: i }) },
        h('span.letter', LETTERS[i]), h('span.option-text', option, mark), picked(s, i));
    }));
  }
  const estimate = q.kind === 'estimate';
  const text = (value) => (estimate ? formatNumber(value) : value);
  if (g.phase === 'reveal') {
    const solution = String(text(g.solution));
    return h('p.solution.big', { class: solution.length > 60 ? 'longest' : solution.length > 14 ? 'long' : '' }, h('span', 'Lösung'), h('strong', solution));
  }
  if (!enabled) return mine !== undefined && h('p.solution.mine', 'Deine Antwort: ', h('strong', text(mine)));

  const input = h('input', {
    id: `answer-${g.index}`, value: drafts[g.index] ?? (mine === undefined ? '' : text(mine)), maxLength: 200, autocomplete: 'off',
    placeholder: estimate ? 'Deine Zahl' : 'Deine Antwort', 'aria-label': estimate ? 'Deine Zahl' : 'Deine Antwort', inputMode: estimate ? 'decimal' : 'text', oninput: (e) => { drafts[g.index] = e.target.value; },
  });
  return h('form.answer-form', { onsubmit: (e) => { e.preventDefault(); if (input.value.trim()) room.send('answer', { value: input.value }); } },
    input, h('button.btn.primary', mine !== undefined ? 'Ändern' : 'Antworten'));
}

function buzzerButton(s) {
  const g = s.game;
  if (g.judge?.by === s.me) return null; // da steht jetzt die eigene Bewertung
  const guessing = g.doodle && g.phase === 'question' && g.doodle.stage !== 'done' && g.turn?.playerId !== s.me;
  if (!guessing && (g.question.input !== 'buzzer' || !['intro', 'question'].includes(g.phase) || canAnswer(s))) return null;
  const locked = g.phase === 'intro' || g.doodle?.stage === 'ready' || g.song?.count === 0 || Boolean(g.buzz) || s.paused || g.attempts.some((a) => a.playerId === s.me);
  const press = () => { room.send('buzz'); room.release(); };
  // pointerdown statt click: zählt beim Berühren, nicht erst beim Loslassen.
  return h('div.buzz-slot', h('button.buzzer', {
    id: 'buzzer', disabled: locked,
    onpointerdown: (e) => { e.preventDefault(); if (!locked) press(); },
    onkeydown: (e) => { if (!locked && !e.repeat && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); press(); } },
  }, h('span', 'BUZZ')));
}

/** Läuft der Song auf allen Geräten, muss jeder den Ton einmal per Tippen erlauben. */
function soundButton(s) {
  const g = s.game;
  if (!g.song?.everywhere || soundReady() || !['intro', 'question'].includes(g.phase)) return null;
  return h('button.btn.primary.big', { id: 'sound', onclick: () => { unlock(); } }, icon('sound'), 'Ton einschalten');
}

/** Balken unter der Statuszeile: erst der Song, nach dem Buzzern die Antwortzeit. */
function timer(s) {
  const { question: q, buzz, song, phase } = s.game;
  // Der Platz ist immer reserviert, sonst verrutschen die Antworten beim Buzzern.
  if (q.input !== 'buzzer' || (q.kind === 'spoken' && !q.answerSeconds && !song)) return null;
  return h('div.timer-slot',
    buzz?.endsAt != null ? countdown(buzz) : phase === 'question' && song?.playing && countdown(song));
}

function draw(s) {
  document.title = `${s.title} · Quiztory`;
  if (s.status === 'lobby' && s.leads) return location.replace(`/leiten/${s.code}`); // dort stehen Code und Start
  if (s.status === 'lobby') {
    mount(app, header({ actions: [helpButton(code)] }),
      h('section.card.lobby',
        h('h1', s.title),
        h('p', 'Du bist dabei. Gleich geht’s los!'),
        h('ul.names', s.players.map((p) => h('li', { class: `${p.id === s.me ? 'me' : ''} ${p.online ? '' : 'away'}` }, p.name))),
        h('div.actions',
          h('button.btn.small', { id: 'rename', onclick: () => rename(s) }, icon('edit'), 'Name ändern'),
          h('button.btn.small', { onclick: async () => { if (await ask('Runde verlassen?', { yes: 'Verlassen' })) room.send('leave'); } }, 'Verlassen'))));
    return;
  }
  if (s.status === 'finished' && s.trial) {
    mount(app, header({ home: '/quizze', actions: [helpButton(code)] }), trialResult(s));
    return;
  }
  if (s.status === 'finished') {
    mount(app, header({ actions: [helpButton(code)] }), h('section.card.result', leaderboard(s.leaderboard, s.me),
      (s.leads || s.players.length > 1) && h('div.actions',
        s.leads && h('a.btn.primary', { href: `/leiten/${s.code}` }, 'Zurück zur Runde'),
        s.players.length > 1 && h('a.btn', { href: '/rangliste' }, icon('trophy'), 'Gesamtrangliste'))));
    return;
  }
  const g = s.game;
  const compact = g.question.options && (g.question.options.length > 4 || g.image || g.question.input === 'buzzer') || g.hints || g.doodle || (g.order && g.order.items.length > 4);
  const layout = `${compact ? 'compact' : ''} ${g.image || (g.doodle && g.phase === 'question') ? 'with-picture' : ''} split`;
  mount(app,
    h('header.top.playing',
      h('div.where', h('span', 'Frage '), h('strong', `${g.index + 1} von ${g.total}`)),
      helpButton(code),
      themeButton(),
      h('div.my-score', h('span', 'Deine Punkte '), h('strong', formatNumber(s.players.find((p) => p.id === s.me).score))),
      s.trial ? h('a.btn.rank-button', { id: 'quit', href: '/quizze' }, 'Beenden') : ranking(s),
      progress(g.index, g.total)),
    s.paused && h('p.paused', { role: 'status' }, 'Pause: Der Quizmaster ist gerade weg'),
    g.phase === 'intro'
      ? h('section.play-area.split', h('div.prompt', intro(s)), h('div.reply', soundButton(s)), buzzerButton(s))
      : h('section.play-area', { class: layout },
        h('div.prompt',
          // Beim Zeichnen zählt jeder Zentimeter, und da steht schon das Wort.
          !(g.doodle && g.phase === 'question' && g.turn?.playerId === s.me) && h('h1.question-text', g.question.text),
          picture(s.code, g),
          credit(g.credit),
          hintBoard(g),
          chainBoard(s, canAnswer(s) && ((value) => room.send('answer', { value }))),
          quickBoard(s),
          doodleBoard(s)),
        h('div.reply',
          h('div.live-line', { 'aria-live': 'polite' }, statusLine(s)),
          timer(s),
          soundButton(s),
          judgePanel(s, room),
          g.phase === 'judging' && s.leads ? [h('p.solution', 'Lösung: ', h('strong', g.solution)), notes(s, leadJudge(s, room))] : answerArea(s),
          // Eigene getippte Antwort steht vor dem Auflösen schon im Feld bzw. darüber.
          (g.phase === 'reveal' || g.question.input !== 'all') && g.doodle?.stage !== 'done' && notes(s)),
        buzzerButton(s)),
    s.trial ? trialBar(s, room) : s.leads && leadBar(s, room));
}

function joinForm(info) {
  mount(app, header({ home: '/' }),
    h('section.card.notice',
      h('div.head', h('p.muted', 'Du spielst mit bei'), h('h1', info.title)),
      h('form.stack', { onsubmit: busy(async (e) => { await api('POST', `/api/join/${encodeURIComponent(code)}`, { name: new FormData(e.target).get('name') }); start(); }) },
        h('div.field', h('label', { for: 'name' }, 'Wie heißt du?'),
          h('input', { id: 'name', name: 'name', maxLength: 20, autocomplete: 'nickname', enterKeyHint: 'go', required: true, value: info.name }),
          info.status !== 'lobby' && h('p.hint', 'Die Runde läuft schon. Warst du dabei? Dann nimm genau deinen Namen von vorhin.')),
        h('p.hint', 'Dein Name und deine Punkte werden für die Gesamtrangliste gespeichert. Ein Cookie erkennt dich beim nächsten Mal wieder.'),
        h('button.btn.primary.big', 'Mitspielen'))));
}

const message = (title) => mount(app, header({ home: '/' }), notice(title, null, '/', 'Zur Startseite'));

function start() {
  const trial = location.pathname.startsWith('/probelauf/');
  room = live({ code, draw, onLive: doodleLive, onState: (s) => { doodleState(s, room); follow(code, s, { gm: s.leads, onChange: () => room.redraw() }); }, gone: (reason) => message(trial ? 'Dieser Probelauf ist vorbei' : reason === 'deleted' ? 'Diese Runde wurde beendet' : 'Du bist nicht mehr in dieser Runde') });
}

try {
  const info = await api('GET', `/api/join/${encodeURIComponent(code)}`);
  if (info.joined) start();
  else joinForm(info);
} catch (err) {
  message(err.message);
}
