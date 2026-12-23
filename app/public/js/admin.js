import { api, busy, formatNumber, h, mount, plural, toast } from './common.js';
import { icon } from './icons.js';
import { ask, dialog, header, menu, notice, toggle } from './ui.js';

const app = document.getElementById('app');
const day = new Intl.DateTimeFormat('de', { day: 'numeric', month: 'short', year: 'numeric' });
let data;
let query = '';

/** Führt eine Änderung aus und zeigt danach den neuen Stand. */
const change = (fn, done) => busy(async (e) => {
  if ((await fn(e)) === false) return;
  await load();
  if (done) toast(done);
});

/** Das Passwort steht nur hier und lässt sich später nicht mehr anzeigen. */
const showPassword = (title, { name, password }) => dialog(title, (close) => [
  h('p', 'Gib beides weiter. Das Passwort wird nur jetzt angezeigt.'),
  h('dl.login-data', h('dt', 'Name'), h('dd', name), h('dt', 'Passwort'), h('dd', password)),
  h('p.muted', 'Ein eigenes Passwort lässt sich danach in den Einstellungen setzen.'),
  h('div.actions',
    h('button.btn', {
      type: 'button',
      onclick: async () => {
        try {
          await navigator.clipboard.writeText(`${location.origin}\nName: ${name}\nPasswort: ${password}`);
          toast('Kopiert.');
        } catch { toast('Kopieren geht hier nicht. Markier den Text von Hand.'); }
      },
    }, icon('copy'), 'Kopieren'),
    h('button.btn.primary', { type: 'button', onclick: () => close() }, 'Fertig')),
]);

// ---------- Accounts
const accountRow = (u) => h('li.row',
  h('div.row-main',
    h('p.row-name', u.name, u.me && h('span.muted', ' (du)')),
    h('p.meta', h('span.tag', { class: u.admin ? '' : 'idle' }, u.admin ? 'Admin' : 'Gamemaster'), h('span', plural(u.quizzes, 'Quiz', 'Quizze')), u.admin && !u.mfa && h('span', 'Zwei-Faktor fehlt noch'))),
  !u.me && menu(`user-${u.name}`, `Mehr zu ${u.name}`, [
    {
      label: u.admin ? 'Admin-Rechte entziehen' : 'Zum Admin machen', icon: 'key',
      onclick: change(async () => {
        if (!u.admin && !(await ask(`${u.name} zum Admin machen?`, { text: 'Admins können alle anderen Accounts und alle Spieler verwalten, auch deinen Account.', yes: 'Zum Admin machen', danger: false }))) return false;
        await api('PUT', `/api/admin/users/${u.name}`, { admin: !u.admin });
      }, 'Gespeichert.'),
    },
    {
      label: 'Neues Passwort', icon: 'restart',
      onclick: busy(async () => {
        if (!(await ask(`Neues Passwort für ${u.name}?`, { text: 'Das alte gilt dann nicht mehr, und der Account wird überall abgemeldet.', yes: 'Neues Passwort', danger: false }))) return;
        await showPassword('Neues Passwort', await api('POST', `/api/admin/users/${u.name}/password`));
      }),
    },
    {
      label: 'Account löschen', icon: 'trash', danger: true,
      onclick: change(async () => {
        const text = `Das lässt sich nicht rückgängig machen. ${u.quizzes ? `${plural(u.quizzes, 'Quiz geht', 'Quizze gehen')} an dich über.` : 'Eigene Quizze hat der Account nicht.'}`;
        if (!(await ask(`Account ${u.name} löschen?`, { text }))) return false;
        await api('DELETE', `/api/admin/users/${u.name}`);
      }, 'Account gelöscht.'),
    },
  ]));

const createAccount = () => dialog('Neuer Account', (close) => {
  let admin = false;
  return h('form.stack', {
    noValidate: true,
    onsubmit: busy(async (e) => {
      const made = await api('POST', '/api/admin/users', { name: e.target.elements.name.value, admin });
      close();
      await load();
      await showPassword('Account angelegt', made);
    }),
  },
  h('div.field',
    h('label', { for: 'new-name' }, 'Name'),
    h('input', { id: 'new-name', name: 'name', maxLength: 30, autocomplete: 'off', autocapitalize: 'none', spellcheck: false }),
    h('p.hint', 'Kleinbuchstaben, Ziffern, - und _. Das Passwort denkt sich Quiztory aus.')),
  toggle('new-admin', 'Ist Admin und darf Accounts und Spieler verwalten', false, (on) => { admin = on; }),
  h('div.actions',
    h('button.btn', { type: 'button', onclick: () => close() }, 'Abbrechen'),
    h('button.btn.primary', 'Anlegen')));
});

// ---------- Spieler
const rename = (p) => dialog(`${p.name} umbenennen`, (close) => h('form.stack', {
  noValidate: true,
  onsubmit: change(async (e) => { await api('PUT', `/api/admin/players/${p.id}`, { name: e.target.elements.name.value }); close(); }, 'Umbenannt.'),
},
h('div.field',
  h('label', { for: 'player-name' }, 'Name in der Gesamtrangliste'),
  h('input', { id: 'player-name', name: 'name', value: p.name, maxLength: 20, autocomplete: 'off' })),
h('div.actions',
  h('button.btn', { type: 'button', onclick: () => close() }, 'Abbrechen'),
  h('button.btn.primary', 'Speichern'))));

const stats = (p) => `${formatNumber(p.score)} Punkte, ${plural(p.rounds, 'Runde', 'Runden')}`;

const merge = (p) => dialog(`${p.name} zusammenlegen`, (close) => h('form.stack', {
  noValidate: true,
  onsubmit: change(async (e) => { await api('POST', `/api/admin/players/${p.id}/merge`, { into: e.target.elements.into.value }); close(); }, 'Zusammengelegt.'),
},
h('p', 'Für alle, die mit zwei Handys oder zwei Namen spielen. Punkte, Siege und Runden werden zusammengezählt, auch künftige.'),
h('div.field',
  h('label', { for: 'into' }, `${p.name} gehört zu`),
  h('select', { id: 'into', name: 'into' }, data.players.filter((o) => o.id !== p.id).map((o) => h('option', { value: o.id }, `${o.name} (${stats(o)}, zuletzt ${day.format(o.lastAt)})`)))),
h('div.actions',
  h('button.btn', { type: 'button', onclick: () => close() }, 'Abbrechen'),
  h('button.btn.primary', 'Zusammenlegen'))));

const playerRow = (p) => h('li.row',
  h('div.row-main', h('p.row-name', p.name), h('p.meta', h('span', stats(p)), h('span', `zuletzt ${day.format(p.lastAt)}`), p.entries > 1 && h('span', icon('users'), `${p.entries} Einträge zusammengelegt`))),
  menu(`player-${p.id}`, `Mehr zu ${p.name}`, [
    { label: 'Umbenennen', icon: 'edit', onclick: () => rename(p) },
    data.players.length > 1 && { label: 'Zusammenlegen', icon: 'users', onclick: () => merge(p) },
    p.entries > 1 && {
      label: 'Wieder trennen', icon: 'turns',
      onclick: change(() => api('POST', `/api/admin/players/${p.id}/split`), 'Getrennt.'),
    },
    {
      label: 'Spieler löschen', icon: 'trash', danger: true,
      onclick: change(async () => {
        if (!(await ask(`${p.name} löschen?`, { text: 'Name und Punkte verschwinden aus der Gesamtrangliste. Das lässt sich nicht rückgängig machen. Wer wieder mitspielt, fängt bei null an.' }))) return false;
        await api('DELETE', `/api/admin/players/${p.id}`);
      }, 'Spieler gelöscht.'),
    },
  ]));

function draw() {
  const found = data.players.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));
  mount(app,
    header({ home: '/quizze', actions: [h('a.btn.small', { href: '/quizze' }, icon('back'), 'Zurück')] }),
    h('section.block',
      h('div.section-head', h('h1', 'Accounts'), h('button.btn.primary', { type: 'button', onclick: createAccount }, icon('plus'), 'Neuer Account')),
      h('ul.rows', data.users.map(accountRow))),
    h('section.block',
      h('div.head', h('h2', 'Spieler'), h('p.muted', 'Alle, die schon eine Runde zu Ende gespielt haben. Erkannt werden sie am Browser und am Namen.')),
      data.players.length > 8 && h('input', { id: 'query', type: 'search', placeholder: 'Spieler suchen', 'aria-label': 'Spieler suchen', value: query, oninput: (e) => { query = e.target.value; draw(); } }),
      found.length
        ? h('ul.rows', found.map(playerRow))
        : h('div.card', h('p', data.players.length ? 'Unter diesem Namen gibt es niemanden.' : 'Hier ist noch niemand. Spielt eine Runde mit mindestens zwei Spielern zu Ende.'))));
}

async function load() {
  data = await api('GET', '/api/admin');
  draw();
}

load().catch(async (err) => {
  if (err.status === 401) { location.href = '/'; return; }
  const me = await api('GET', '/api/me').catch(() => ({}));
  if (me.admin && !me.mfa) {
    mount(app, header({ home: '/quizze' }), notice('Erst absichern', 'Hier verwaltest du alle Accounts. Deshalb brauchst du als Admin eine Zwei-Faktor-Anmeldung. Das dauert eine Minute.', '/einstellungen#zwei-faktor', 'Jetzt einrichten'));
    return;
  }
  mount(app, header({ home: '/quizze' }), notice('Verwaltung', err.message, '/quizze', 'Zu deinen Quizzen'));
});
