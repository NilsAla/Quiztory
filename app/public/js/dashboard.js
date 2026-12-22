import { api, busy, h, mount, plural } from './common.js';

const app = document.getElementById('app');
const date = new Intl.DateTimeFormat('de', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

const statusText = (r) => {
  if (r.status === 'lobby') return 'Noch nicht gestartet';
  if (r.status === 'finished') return 'Beendet';
  return `Offen bei Frage ${r.question} von ${r.total}`;
};
const openText = { lobby: 'Zur Lobby', running: 'Fortsetzen', finished: 'Ergebnis' };

const remove = (url, question) => busy(async () => {
  if (!confirm(question)) return;
  await api('DELETE', url);
  await load();
});

const play = (q) => h('button.btn.primary', {
  onclick: busy(async () => {
    const { code } = await api('POST', '/api/rounds', { quizId: q.id });
    location.href = `/leiten/${code}`;
  }),
}, 'Runde starten');

async function load() {
  const [all, rounds] = await Promise.all([api('GET', '/api/quizzes'), api('GET', '/api/rounds')]);
  const quizzes = all.filter((q) => q.mine);
  const shared = all.filter((q) => !q.mine);
  mount(app,
    h('header.top',
      h('a.logo', { href: '/' }, 'Quiztory'),
      h('button.btn.ghost', { onclick: busy(async () => { await api('POST', '/api/logout'); location.href = '/'; }) }, 'Abmelden')),

    rounds.length > 0 && h('section.card',
      h('h2', 'Deine Runden'),
      h('ul.rows', rounds.map((r) => h('li',
        h('div.info',
          h('strong', r.title),
          h('span.muted', statusText(r), ' · ', h('span.code-inline', r.code)),
          h('span.muted', r.players.length ? r.players.join(', ') : 'Noch keine Spieler', ' · ', date.format(r.updatedAt))),
        h('div.actions',
          h('a.btn', { href: `/leiten/${r.code}`, class: r.status === 'finished' ? '' : 'primary' }, openText[r.status]),
          r.status !== 'lobby' && h('button.btn', {
            onclick: busy(async () => {
              if (r.status === 'running' && !confirm(`„${r.title}“ von vorne starten? Alle Punkte gehen verloren.`)) return;
              await api('POST', `/api/rounds/${r.id}/restart`);
              location.href = `/leiten/${r.code}`;
            }),
          }, 'Neu starten'),
          h('button.btn.danger', { onclick: remove(`/api/rounds/${r.id}`, `Runde „${r.title}“ (${r.code}) löschen? Das lässt sich nicht rückgängig machen.`) }, 'Löschen')))))),

    h('section.card',
      h('div.section-head', h('h1', 'Deine Quizze'), h('div.actions', h('a.btn', { href: '/ki' }, 'Mit KI erstellen'), h('a.btn.primary', { href: '/quiz/neu' }, 'Neues Quiz'))),
      quizzes.length
        ? h('ul.rows', quizzes.map((q) => h('li',
          h('div.info', h('strong', q.title), h('span.muted', plural(q.questions, 'Frage', 'Fragen'), ' · ', date.format(q.updatedAt), ' · ', q.public ? 'Für alle Gamemaster' : 'Privat')),
          h('div.actions',
            play(q),
            h('a.btn', { href: `/quiz/${q.id}` }, 'Bearbeiten'),
            h('button.btn.danger', { onclick: remove(`/api/quizzes/${q.id}`, `Quiz „${q.title}“ löschen? Das lässt sich nicht rückgängig machen.`) }, 'Löschen')))))
        : h('p.muted', 'Noch keine Quizze. Leg dein erstes an, dann kannst du eine Runde starten.')),

    shared.length > 0 && h('section.card',
      h('h2', 'Quizze von anderen'),
      h('ul.rows', shared.map((q) => h('li',
        h('div.info', h('strong', q.title), h('span.muted', plural(q.questions, 'Frage', 'Fragen'), ' · von ', q.owner)),
        h('div.actions', play(q)))))),
  );
}

busy(load)();
