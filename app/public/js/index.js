import { api, busy, h, mount } from './common.js';
import { icon } from './icons.js';
import { codeField } from './mfa.js';
import { renameMe } from './names.js';
import { header } from './ui.js';

const app = document.getElementById('app');
const { user, player, ranking } = await api('GET', '/api/me').catch(() => ({ user: null }));

const code = h('input', { id: 'code', placeholder: 'tiger-pizza', autocomplete: 'off', autocapitalize: 'none', spellcheck: false, enterKeyHint: 'go', required: true, maxLength: 60, 'aria-label': 'Code vom Quizmaster' });

/** Erst Name und Passwort. Will der Server noch einen Code, kommt er in einem zweiten Schritt. */
function loginForm() {
  const first = [
    h('div.field', h('label', { for: 'name' }, 'Name'),
      h('input', { id: 'name', name: 'name', autocomplete: 'username', autocapitalize: 'none', required: true })),
    h('div.field', h('label', { for: 'password' }, 'Passwort'),
      h('input', { id: 'password', name: 'password', type: 'password', autocomplete: 'current-password', required: true })),
  ];
  let second = null;
  const button = h('button.btn.primary', 'Anmelden');
  return h('form.card', {
    onsubmit: busy(async (e) => {
      const { name, password, code: otp } = e.target.elements;
      if (second && !otp.value.trim()) { otp.focus(); throw new Error('Gib den Code ein.'); }
      const { mfa } = await api('POST', '/api/login', { name: name.value, password: password.value, code: otp?.value });
      if (!mfa) { location.href = '/quizze'; return; }
      second = codeField('otp');
      for (const field of first) field.hidden = true;
      button.before(second);
      second.querySelector('input').focus();
    }),
  }, first, button);
}

mount(app,
  header({ home: '/', actions: [user && h('a.btn.small', { href: '/quizze' }, 'Deine Quizze')] }),
  h('div.hero',
    h('img.hero-logo', { src: '/logo-hero.webp', alt: '', width: 383, height: 333 }),
    h('h1', player ? `Spiel mit, ${player}!` : 'Spiel mit!'),
    player && h('button.link', { type: 'button', onclick: () => renameMe(player, { done: () => location.reload() }) }, 'Name ändern'),
    h('p.muted', 'Gib den Code ein, den du vom Quizmaster bekommen hast.')),
  h('section.card',
    h('form', {
      onsubmit: busy(async () => {
        const round = await api('GET', `/api/join/${encodeURIComponent(code.value)}`);
        location.href = `/r/${round.code}`;
      }),
    },
    code,
    h('button.btn.primary.big', 'Mitspielen'))),
  ranking && h('a.btn', { href: '/rangliste' }, icon('trophy'), 'Gesamtrangliste'),
  !user && h('details.login',
    h('summary', 'Als Quizmaster anmelden'),
    loginForm()),
);
