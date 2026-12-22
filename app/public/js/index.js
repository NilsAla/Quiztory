import { api, busy, h, mount } from './common.js';

const app = document.getElementById('app');
const { user } = await api('GET', '/api/me').catch(() => ({ user: null }));

const code = h('input', { id: 'code', placeholder: 'tiger-pizza', autocomplete: 'off', autocapitalize: 'none', spellcheck: false, required: true, maxLength: 60 });

mount(app,
  h('header.top', h('a.logo', { href: '/' }, 'Quiztory'), user && h('a.btn.ghost', { href: '/quizze' }, 'Deine Quizze')),
  h('section.card.join',
    h('h1', 'Mit welchem Code spielst du mit?'),
    h('form', {
      onsubmit: busy(async () => {
        const round = await api('GET', `/api/join/${encodeURIComponent(code.value)}`);
        location.href = `/r/${round.code}`;
      }),
    },
    h('label', { for: 'code' }, 'Code vom Quizmaster'),
    code,
    h('button.btn.primary.big', 'Mitspielen'))),
  !user && h('details.login',
    h('summary', 'Als Quizmaster anmelden'),
    h('form.card', {
      onsubmit: busy(async (e) => {
        const form = new FormData(e.target);
        await api('POST', '/api/login', { name: form.get('name'), password: form.get('password') });
        location.href = '/quizze';
      }),
    },
    h('label', { for: 'name' }, 'Name'),
    h('input', { id: 'name', name: 'name', autocomplete: 'username', autocapitalize: 'none', required: true }),
    h('label', { for: 'password' }, 'Passwort'),
    h('input', { id: 'password', name: 'password', type: 'password', autocomplete: 'current-password', required: true }),
    h('button.btn.primary', 'Anmelden'))),
);
