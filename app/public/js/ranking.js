import { api, formatNumber, h, mount, plural } from './common.js';
import { icon } from './icons.js';
import { renamePlayer } from './names.js';
import { header, notice } from './ui.js';

const app = document.getElementById('app');
const { user } = await api('GET', '/api/me').catch(() => ({ user: null }));
const home = user ? '/quizze' : '/';

async function load() {
  const rows = await api('GET', '/api/ranking');
  mount(app,
    header({ home, actions: [h('a.btn.small', { href: home }, icon('back'), 'Zurück')] }),
    h('section.card',
      h('div.head', h('h1', 'Gesamtrangliste'), h('p.muted', 'Alle Punkte aus allen beendeten Runden mit mindestens zwei Spielern.')),
      rows.length
        ? h('ol.leaderboard', rows.map((r) => h('li', { class: `${r.rank === 1 ? 'first' : ''} ${r.me ? 'me' : ''}` },
          h('span.rank', `${r.rank}.`),
          h('span.person', h('span.name', r.name), h('span.stats', `${plural(r.rounds, 'Runde', 'Runden')}, ${plural(r.wins, 'Sieg', 'Siege')}`)),
          r.me && h('button.icon', { type: 'button', 'aria-label': `${r.name} umbenennen`, title: 'Name ändern', onclick: () => renamePlayer(r, load) }, icon('edit')),
          h('span.score', formatNumber(r.score)))))
        : h('p', 'Hier ist noch nichts. Spielt eine Runde zu Ende, dann geht es los.')));
}

try {
  await load();
} catch (err) {
  mount(app, header({ home: '/' }), notice('Gesamtrangliste', err.message, '/', 'Zur Startseite'));
}
