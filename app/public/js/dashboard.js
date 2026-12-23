import { api, busy, h, mount, plural } from './common.js';
import { icon } from './icons.js';
import { startTrial } from './trial.js';
import { ask, header, menu } from './ui.js';

const app = document.getElementById('app');
const date = new Intl.DateTimeFormat('de', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const SHOWN = 3; // so viele offene Runden stehen direkt oben

const remove = (url, title, text) => busy(async () => {
  if (!(await ask(title, { text }))) return;
  await api('DELETE', url);
  await load();
});

const play = (q) => h('button.btn.strong', {
  onclick: busy(async () => {
    const { code } = await api('POST', '/api/rounds', { quizId: q.id });
    location.href = `/leiten/${code}`;
  }),
}, icon('play'), 'Starten');

const state = (r) => ({ lobby: 'Wartet auf den Start', running: `Frage ${r.question} von ${r.total}`, finished: 'Beendet' }[r.status]);

const roundCard = (r) => h('li.item',
  h('div.item-head',
    h('div',
      h('span.tag', { class: r.status === 'running' ? '' : 'idle' }, state(r)),
      h('h3', r.title),
      h('p.meta', h('span', 'Code ', h('span.code-inline', r.code)), h('span', date.format(r.updatedAt))),
      r.players.length > 0 && h('p.meta', h('span', icon('users'), r.players.join(', ')))),
    menu(`round-${r.id}`, `Mehr zu ${r.title}`, [
      r.status !== 'lobby' && {
        label: 'Von vorne starten', icon: 'restart',
        onclick: busy(async () => {
          if (r.status === 'running' && !(await ask('Von vorne starten?', { text: 'Alle Punkte dieser Runde gehen verloren.', yes: 'Von vorne starten' }))) return;
          await api('POST', `/api/rounds/${r.id}/restart`);
          location.href = `/leiten/${r.code}`;
        }),
      },
      { label: 'Runde löschen', icon: 'trash', danger: true, onclick: remove(`/api/rounds/${r.id}`, `Runde „${r.title}“ löschen?`, 'Das lässt sich nicht rückgängig machen. Dein Quiz bleibt erhalten.') },
    ])),
  h('div.actions', h('a.btn', { href: `/leiten/${r.code}`, class: r.status === 'finished' ? '' : 'primary' },
    { lobby: 'Zur Lobby', running: 'Weiterspielen', finished: 'Ergebnis ansehen' }[r.status])));

const quizCard = (q) => h('li.item',
  h('div.item-head',
    h('div',
      h('h3', q.title),
      h('p.meta', h('span', plural(q.questions, 'Frage', 'Fragen')),
        q.mine ? h('span', icon(q.public ? 'users' : 'lock'), !q.public ? 'Nur für dich' : q.editable ? 'Alle dürfen spielen und bearbeiten' : 'Alle dürfen spielen') : h('span', `von ${q.owner}`))),
    menu(`quiz-${q.id}`, `Mehr zu ${q.title}`, [
      { label: 'Probelauf starten', icon: 'eye', onclick: busy(() => startTrial(q.id)) },
      q.mine && { label: 'Quiz löschen', icon: 'trash', danger: true, onclick: remove(`/api/quizzes/${q.id}`, `Quiz „${q.title}“ löschen?`, 'Das lässt sich nicht rückgängig machen.') },
    ])),
  h('div.actions', play(q), (q.mine || q.editable) && h('a.btn', { href: `/quiz/${q.id}` }, icon('edit'), 'Bearbeiten')));

// ---------- Runden der anderen
const POLL_MS = 4000;
const activeSlot = h('div.active-rounds', { hidden: true });
let activeSeen = '';

const activeCard = (r) => h('li.item',
  h('div.item-head', h('div',
    h('span.tag', { class: r.status === 'running' ? 'idle' : '' }, r.status === 'running' ? `Läuft schon, Frage ${r.question} von ${r.total}` : 'Wartet auf den Start'),
    h('h3', r.title),
    h('p.meta', h('span', `von ${r.owner}`), h('span', icon('users'), r.status === 'lobby' ? `${r.players} von ${r.maxPlayers}` : plural(r.players, 'Spieler', 'Spieler'))))),
  r.code
    ? h('div.actions', h('a.btn.primary', { href: `/r/${r.code}` }, icon('play'), r.joined ? 'Zurück ins Spiel' : 'Mitspielen'))
    : r.status === 'lobby' && h('p.muted', 'Alle Plätze sind belegt.'));

/** Aktualisiert sich von selbst, ohne den Rest der Seite anzufassen. */
async function loadActive() {
  const list = await api('GET', '/api/rounds/active');
  const now = JSON.stringify(list);
  if (now === activeSeen) return;
  activeSeen = now;
  activeSlot.hidden = !list.length;
  mount(activeSlot, h('section.block', h('h2', 'Gerade aktiv bei anderen'), h('ul.grid', list.map(activeCard))));
}
const refresh = () => { if (!document.hidden) loadActive().catch(() => { /* kurz offline: beim nächsten Mal */ }); };
setInterval(refresh, POLL_MS);
document.addEventListener('visibilitychange', refresh);

async function load() {
  const [all, rounds, me] = await Promise.all([api('GET', '/api/quizzes'), api('GET', '/api/rounds'), api('GET', '/api/me')]);
  const quizzes = all.filter((q) => q.mine);
  const shared = all.filter((q) => !q.mine);
  const open = rounds.filter((r) => r.status !== 'finished');
  const recent = open.slice(0, SHOWN);
  const older = rounds.filter((r) => !recent.includes(r));
  const create = [
    h('a.btn', { href: '/ki' }, icon('spark'), 'Mit KI erstellen'),
    h('a.btn', { href: '/quiz/neu', class: quizzes.length ? '' : 'primary' }, icon('plus'), 'Neues Quiz'),
  ];
  mount(app,
    header({ home: '/quizze', actions: [
      h('a.btn.quiet', { href: '/rangliste', 'aria-label': 'Gesamtrangliste' }, icon('trophy'), h('span.wide', 'Rangliste')),
      me.admin && h('a.btn.quiet', { href: '/verwaltung', 'aria-label': me.feedback ? `Verwaltung, ${me.feedback} neue Rückmeldungen` : 'Verwaltung' }, icon('shield'), h('span.wide', 'Verwaltung'), me.feedback > 0 && h('span.count', String(me.feedback))),
      h('a.btn.quiet', { href: '/einstellungen', 'aria-label': 'Einstellungen' }, icon('settings'), h('span.wide', 'Einstellungen')),
      h('button.btn.quiet', { 'aria-label': 'Abmelden', onclick: busy(async () => { await api('POST', '/api/logout'); location.href = '/'; }) }, icon('logout'), h('span.wide', 'Abmelden')),
    ] }),

    activeSlot,
    recent.length > 0 && h('section.block', h('h2', 'Deine offenen Runden'), h('ul.grid', recent.map(roundCard))),

    h('section.block',
      h('div.section-head', h('h1', 'Deine Quizze'), quizzes.length > 0 && h('div.actions', create)),
      quizzes.length
        ? h('ul.grid', quizzes.map(quizCard))
        : h('div.card.empty', h('h2', 'Hier ist noch nichts'), h('p.muted', 'Schreib dein erstes Quiz selbst oder lass dir von der KI helfen.'), h('div.actions', create))),

    shared.length > 0 && h('section.block', h('h2', 'Quizze von anderen'), h('ul.grid', shared.map(quizCard))),
    older.length > 0 && h('details.more-rounds', h('summary', `Frühere Runden (${older.length})`, icon('chevron')), h('ul.grid', older.map(roundCard))));
}

busy(load)();
refresh();
