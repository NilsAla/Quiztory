import { api, busy, h, mount, plural, toast } from './common.js';

const app = document.getElementById('app');
const LEVELS = { kids: 'Kinder', beginner: 'Einsteiger', normal: 'Normale Allgemeinbildung', fan: 'Kennt sich gut aus', expert: 'Experten' };
const DIFFICULTIES = { easy: 'Leicht', medium: 'Mittel', hard: 'Schwer', mixed: 'Gemischt, wird schwerer' };
const KINDS = { options: 'Multiple Choice', estimate: 'Schätzfragen', buzzer: 'Buzzer mit mündlicher Antwort' };
const MODEL = 'quiztory-model';

const wishes = { topic: '', level: 'normal', difficulty: 'medium', count: 10, kinds: ['options', 'estimate', 'buzzer'], pictures: true, model: '' };
let models = [];

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const page = (...content) => mount(app,
  h('header.top', h('a.logo', { href: '/quizze' }, 'Quiztory'), h('a.btn.ghost', { href: '/quizze' }, 'Zurück')),
  h('section.card', content));

const choice = (id, label, options, key) => h('div',
  h('label', { for: id }, label),
  h('select', { id, onchange: (e) => { wishes[key] = e.target.value; } },
    options.map(([value, name]) => h('option', { value, selected: value === wishes[key] }, name))));

function form() {
  const amount = h('output', { id: 'count-text', class: 'time-value' }, plural(wishes.count, 'Frage', 'Fragen'));
  page(
    h('h1', 'Quiz mit KI erstellen'),
    h('form', { onsubmit: busy(create), noValidate: true },
      h('label', { for: 'topic' }, 'Worum soll es gehen?'),
      h('textarea', { id: 'topic', rows: 3, maxLength: 500, value: wishes.topic, placeholder: 'Zum Beispiel: Tiere in Australien, gern auch Kurioses', oninput: (e) => { wishes.topic = e.target.value; } }),
      h('div.fields',
        choice('level', 'Wissensstand', Object.entries(LEVELS), 'level'),
        choice('difficulty', 'Schwierigkeit', Object.entries(DIFFICULTIES), 'difficulty')),
      h('div.answer-time',
        h('div.time-head', h('label', { for: 'count' }, 'Anzahl'), amount),
        h('div.speed', h('span', '3'),
          h('input', { id: 'count', type: 'range', min: 3, max: 30, step: 1, value: wishes.count, 'aria-describedby': 'count-text', oninput: (e) => { wishes.count = e.target.valueAsNumber; amount.textContent = plural(wishes.count, 'Frage', 'Fragen'); } }),
          h('span', '30'))),
      h('fieldset', h('legend', 'Fragearten'),
        Object.entries(KINDS).map(([key, name]) => h('label.check',
          h('input', { type: 'checkbox', id: `kind-${key}`, checked: wishes.kinds.includes(key), onchange: (e) => { wishes.kinds = Object.keys(KINDS).filter((k) => (k === key ? e.target.checked : wishes.kinds.includes(k))); } }),
          name))),
      h('label.check', h('input', { type: 'checkbox', id: 'pictures', checked: wishes.pictures, onchange: (e) => { wishes.pictures = e.target.checked; } }), 'Mit freien Bildern aus Wikipedia'),
      choice('model', 'Gemini-Modell', models.map((m) => [m.id, m.name === m.id ? m.id : `${m.name} (${m.id})`]), 'model'),
      h('p.hint', 'Dein Text geht an Google Gemini, schreib also nichts Privates hinein. Das Quiz ist erst mal nur für dich sichtbar.'),
      h('button.btn.primary.big', 'Quiz erstellen')));
}

async function create() {
  if (!wishes.topic.trim()) { document.getElementById('topic').focus(); throw new Error('Schreib, worum es im Quiz gehen soll.'); }
  localStorage.setItem(MODEL, wishes.model);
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

busy(async () => {
  let info;
  try {
    info = await api('GET', '/api/ai');
  } catch (err) {
    if (err.status === 401) throw err;
    return page(h('h1', 'Quiz mit KI erstellen'), h('p', err.message), h('button.btn.primary', { onclick: () => location.reload() }, 'Noch mal versuchen'));
  }
  if (!info.enabled) {
    return page(h('h1', 'Quiz mit KI erstellen'), h('p', 'Auf dem Server ist noch kein Gemini-Schlüssel hinterlegt. Wie das geht, steht in der Datei app/README.md unter „KI-Quizze“.'));
  }
  models = info.models;
  const has = (id) => models.some((m) => m.id === id);
  wishes.model = [localStorage.getItem(MODEL), 'gemini-flash-latest'].find(has) ?? models.find((m) => m.id.includes('flash'))?.id ?? models[0]?.id ?? '';
  form();
})();
