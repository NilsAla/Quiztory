import { api, busy, h, mount } from './common.js';
import { icon } from './icons.js';
import { header } from './ui.js';

const app = document.getElementById('app');
const { user, player, ranking } = await api('GET', '/api/me').catch(() => ({ user: null }));

const code = h('input', { id: 'code', placeholder: 'tiger-pizza', autocomplete: 'off', autocapitalize: 'none', spellcheck: false, enterKeyHint: 'go', required: true, maxLength: 60, 'aria-label': 'Code vom Quizmaster' });

mount(app,
  header({ home: '/', actions: [user && h('a.btn.small', { href: '/quizze' }, 'Deine Quizze')] }),
  h('div.hero',
    h('img.hero-logo', { src: '/logo-hero.webp', alt: '', width: 383, height: 333 }),
    h('h1', player ? `Spiel mit, ${player}!` : 'Spiel mit!'),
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
    h('form.card', {
      onsubmit: busy(async (e) => {
        const form = new FormData(e.target);
        await api('POST', '/api/login', { name: form.get('name'), password: form.get('password') });
        location.href = '/quizze';
      }),
    },
    h('div.field', h('label', { for: 'name' }, 'Name'),
      h('input', { id: 'name', name: 'name', autocomplete: 'username', autocapitalize: 'none', required: true })),
    h('div.field', h('label', { for: 'password' }, 'Passwort'),
      h('input', { id: 'password', name: 'password', type: 'password', autocomplete: 'current-password', required: true })),
    h('button.btn.primary', 'Anmelden'))),
);
