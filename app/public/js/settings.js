import { api, busy, formatNumber, h, mount, plural, toast } from './common.js';
import { keyForm, modelField } from './gemini.js';
import { icon } from './icons.js';
import { mfaCard } from './mfa.js';
import { renamePlayer } from './names.js';
import { ask, header } from './ui.js';

const app = document.getElementById('app');
let settings;
let changing = false;

const saved = (next) => { settings = next; changing = false; draw(); };

const passwordForm = () => h('form', {
  noValidate: true,
  onsubmit: busy(async (e) => {
    const { current, next, repeat } = e.target.elements;
    if (next.value !== repeat.value) { repeat.focus(); throw new Error('Die beiden neuen Passwörter sind verschieden.'); }
    await api('PUT', '/api/password', { current: current.value, next: next.value });
    e.target.reset();
    toast('Neues Passwort gespeichert. Andere Geräte sind abgemeldet.');
  }),
},
[['current', 'Jetziges Passwort', 'current-password'], ['next', 'Neues Passwort', 'new-password'], ['repeat', 'Neues Passwort wiederholen', 'new-password']].map(([name, label, autocomplete]) => h('div.field',
  h('label', { for: name }, label), h('input', { id: name, name, type: 'password', autocomplete, maxLength: 200 }))),
h('div.actions', h('button.btn', 'Passwort ändern')));
let mfa = null;

/** Karte mit allen bekannten Spielern. Zeichnet sich selbst neu. */
function playersCard() {
  const card = h('section.card', { id: 'spieler' });
  let players = [];
  let query = '';
  const list = h('ul.rows');
  const rows = () => {
    const found = players.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));
    mount(list, found.length ? found.map((p) => h('li.row',
      h('div.row-main', h('p.row-name', p.name), h('p.meta', h('span', `${formatNumber(p.score)} Punkte`), h('span', plural(p.rounds, 'Runde', 'Runden')))),
      h('button.btn.small', { type: 'button', 'aria-label': `${p.name} umbenennen`, onclick: () => renamePlayer(p, load) }, icon('edit'), 'Umbenennen')))
      : h('li.row', h('p.muted', 'Unter diesem Namen gibt es niemanden.')));
  };
  async function load() {
    players = await api('GET', '/api/players');
    mount(card,
      h('div.head', h('h2', 'Spieler'), h('p.muted', 'Alle, die schon eine Runde zu Ende gespielt haben.')),
      players.length > 8 && h('input', { type: 'search', placeholder: 'Spieler suchen', 'aria-label': 'Spieler suchen', value: query, oninput: (e) => { query = e.target.value; rows(); } }),
      players.length ? list : h('p', 'Hier ist noch niemand. Spielt eine Runde mit mindestens zwei Spielern zu Ende.'));
    if (players.length) rows();
  }
  return { card, load };
}
const people = playersCard();
const password = passwordForm(); // bleibt stehen, auch wenn der Rest neu zeichnet

function draw() {
  mount(app,
    header({ home: '/quizze', actions: [h('a.btn.small', { href: '/quizze' }, icon('back'), 'Zurück')] }),
    h('section.card',
      h('div.head', h('h1', 'Einstellungen'), h('p.muted', 'Für KI-Quizze brauchst du einen eigenen Gemini-Schlüssel. Er gilt nur für deinen Account.')),
      settings.ready && !changing
        ? [
          h('div.box',
            h('p', h('strong', 'Schlüssel gespeichert'), h('br'), h('span.muted', `Er endet auf ${settings.ending}.`)),
            settings.error && h('p.todo', settings.error),
            h('div.actions',
              h('button.btn.small', { onclick: () => { changing = true; draw(); document.getElementById('key').focus(); } }, 'Schlüssel ändern'),
              h('button.btn.small.danger', {
                onclick: busy(async () => {
                  if (!(await ask('Schlüssel entfernen?', { text: 'KI-Quizze gehen dann erst wieder mit einem neuen Schlüssel. Fertige Quizze bleiben.', yes: 'Entfernen' }))) return;
                  await api('DELETE', '/api/ai');
                  saved({ ready: false, models: [] });
                }),
              }, 'Entfernen'))),
          settings.models.length > 0 && modelField(settings, (model) => busy(async () => {
            settings = await api('PUT', '/api/ai', { model });
            toast('Modell gespeichert.');
          })()),
          settings.models.length > 0 && h('div', h('a.btn.primary', { href: '/ki' }, icon('spark'), 'Quiz mit KI erstellen')),
        ]
        : keyForm(saved, changing && (() => { changing = false; draw(); }))),
    people.card,
    mfa,
    h('section.card', h('h2', 'Passwort ändern'), password));
}

busy(async () => {
  const [ai, me] = await Promise.all([api('GET', '/api/ai'), api('GET', '/api/me'), people.load()]);
  settings = ai;
  if (me.admin || me.mfa) mfa = mfaCard(me.mfa);
  draw();
  if (mfa && location.hash === '#zwei-faktor') mfa.scrollIntoView({ block: 'start' });
})();
