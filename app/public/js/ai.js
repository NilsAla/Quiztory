import { api, busy, h, mount, plural } from './common.js';
import { keyForm, modelField } from './gemini.js';
import { icon } from './icons.js';
import { chips, header, slider, toggle } from './ui.js';

const app = document.getElementById('app');
const LEVELS = [['kids', 'Kinder'], ['beginner', 'Einsteiger'], ['normal', 'Allgemeinwissen'], ['fan', 'Fans'], ['expert', 'Experten']];
const DIFFICULTIES = [['easy', 'Leicht'], ['medium', 'Mittel'], ['hard', 'Schwer'], ['mixed', 'Wird immer schwerer']];
const KINDS = [['options', 'Multiple Choice', 'options'], ['estimate', 'Schätzen', 'estimate'], ['buzzer', 'Buzzer, mündlich', 'buzzer'],
  ['hints', 'Hinweise', 'eye'], ['chain', 'Früher / Später', 'turns'], ['order', 'Sortieren', 'options'], ['quickfire', 'Quick Fire', 'spark'], ['doodle', 'Doodle', 'edit']];

const wishes = { topic: '', level: 'normal', difficulty: 'medium', count: 10, kinds: ['options', 'estimate', 'buzzer'], pictures: true, model: '' };
let settings;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const page = (...content) => mount(app,
  header({ home: '/quizze', actions: [h('a.btn.small', { href: '/quizze' }, icon('back'), 'Zurück')] }),
  h('section.card', content));

function form() {
  page(
    h('div.head', h('h1', 'Quiz mit KI erstellen'), h('p.muted', 'Beschreib dein Thema, Gemini schreibt die Fragen.')),
    h('form', { onsubmit: busy(create), noValidate: true },
      h('div.field', h('label', { for: 'topic' }, 'Worum soll es gehen?'),
        h('textarea', { id: 'topic', rows: 3, maxLength: 500, value: wishes.topic, placeholder: 'Zum Beispiel: Tiere in Australien, gern auch Kurioses', oninput: (e) => { wishes.topic = e.target.value; } })),
      chips({ id: 'level', label: 'Für wen?', options: LEVELS, value: wishes.level, onchange: (v) => { wishes.level = v; } }),
      chips({ id: 'difficulty', label: 'Wie schwer?', options: DIFFICULTIES, value: wishes.difficulty, onchange: (v) => { wishes.difficulty = v; } }),
      slider({ id: 'count', label: 'Wie viele?', min: 3, max: 30, value: wishes.count, text: (n) => plural(n, 'Frage', 'Fragen'), left: '3', right: '30', oninput: (n) => { wishes.count = n; } }),
      chips({ id: 'kinds', label: 'Welche Arten?', options: KINDS, value: wishes.kinds, multiple: true, onchange: (v, on) => { wishes.kinds = KINDS.map(([k]) => k).filter((k) => (k === v ? on : wishes.kinds.includes(k))); } }),
      toggle('pictures', 'Mit freien Bildern aus Wikipedia', wishes.pictures, (on) => { wishes.pictures = on; }),
      modelField(settings, (model) => { wishes.model = settings.model = model; }),
      h('button.btn.primary.big', icon('spark'), 'Quiz erstellen'),
      h('p.hint', 'Dein Text geht an Google Gemini, schreib also nichts Privates hinein. Schlüssel und Modell änderst du auch in den ', h('a', { href: '/einstellungen' }, 'Einstellungen'), '.')));
}

function open(next) {
  settings = next;
  if (!settings.ready) return page(h('div.head', h('h1', 'Quiz mit KI erstellen'), h('p.muted', 'Dafür brauchst du einmalig einen eigenen Gemini-Schlüssel.')), keyForm(open));
  if (!settings.models.length) return page(h('h1', 'Quiz mit KI erstellen'), h('p', settings.error ?? 'Mit deinem Schlüssel gibt es kein passendes Modell.'), h('div.actions', h('a.btn.primary', { href: '/einstellungen' }, 'Zu den Einstellungen'), h('button.btn', { onclick: () => location.reload() }, 'Noch mal versuchen')));
  wishes.model = settings.model;
  form();
}

async function create() {
  if (!wishes.topic.trim()) { document.getElementById('topic').focus(); throw new Error('Schreib, worum es im Quiz gehen soll.'); }
  const { job } = await api('POST', '/api/ai/jobs', wishes);
  const step = h('p.ai-step', { role: 'status' }, 'Gemini schreibt die Fragen …');
  page(h('h1', 'Dein Quiz entsteht'), step, h('div.track.busy', h('div.bar')), h('p.hint', 'Mit Bildern dauert es etwas länger. Lass die Seite so lange offen.'));
  let misses = 0;
  for (;;) {
    await wait(1500);
    let state;
    try {
      state = await api('GET', `/api/ai/jobs/${job}`);
      misses = 0;
    } catch (err) {
      if (err.status === 0 && ++misses < 10) continue; // kurz kein Netz
      form();
      throw err;
    }
    if (state.status === 'running') { step.textContent = state.step; continue; }
    if (state.status === 'failed') { form(); throw new Error(state.error); }
    return done(state);
  }
}

function done({ quizId, missing }) {
  page(
    h('h1', 'Dein Quiz ist fertig'),
    missing > 0 && h('p', `${plural(missing, 'Frage fehlt', 'Fragen fehlen')}, weil sie unbrauchbar waren oder es kein freies Bild gab.`),
    h('p', 'Schau die Fragen und Bilder vor dem Spielen einmal durch. Die KI liegt auch mal daneben.'),
    h('div.actions', h('a.btn.primary', { href: `/quiz/${quizId}` }, 'Fragen ansehen'), h('a.btn', { href: '/quizze' }, 'Zur Übersicht')));
}

busy(async () => open(await api('GET', '/api/ai')))();
