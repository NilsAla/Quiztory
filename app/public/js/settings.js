import { api, busy, h, mount, toast } from './common.js';
import { keyForm, modelField } from './gemini.js';
import { icon } from './icons.js';
import { ask, header } from './ui.js';

const app = document.getElementById('app');
let settings;
let changing = false;

const saved = (next) => { settings = next; changing = false; draw(); };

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
        : keyForm(saved, changing && (() => { changing = false; draw(); }))));
}

busy(async () => { settings = await api('GET', '/api/ai'); draw(); })();
