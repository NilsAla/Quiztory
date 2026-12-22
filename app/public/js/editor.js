import { api, busy, h, INPUT_NAMES, LETTERS, mount, toast } from './common.js';

const app = document.getElementById('app');
let id = location.pathname.split('/')[2];
if (id === 'neu') id = null;

const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
let dirty = false;
let quiz = { title: '', mode: 'quiz', content: { defaultInput: 'all', questions: [] } };

// Beide Antwortformen bleiben beim Umschalten erhalten; der Server speichert nur die gewählte.
const newQuestion = (last) => ({
  id: uid(),
  content: { kind: last?.content.kind ?? 'options', text: '', options: ['', '', '', ''], correct: null, solution: '' },
  settings: { input: quiz.content.defaultInput, points: last?.settings.points ?? 100, penalty: false, editable: false },
});

const HINTS = {
  all: 'Alle antworten verdeckt. Du schließt ab, wenn du so weit bist.',
  buzzer: 'Wer zuerst buzzert, hat 3 Sekunden (bei offenen Fragen 15). Danach ist der Buzzer für die anderen wieder frei.',
  turns: 'Einer ist dran. Liegt er falsch, bekommt der Nächste dieselbe Frage.',
};

const change = (fn, redraw = false) => (e) => {
  fn(e.target);
  dirty = true;
  if (redraw) draw();
};

const select = (props, value) =>
  h('select', props, Object.entries(INPUT_NAMES).map(([key, name]) => h('option', { value: key, selected: key === value }, name)));

function answers(q, k) {
  const c = q.content;
  if (c.kind === 'open') {
    return [
      h('label', { for: `${k}-solution` }, 'Lösung (sieht nur der Quizmaster, bis aufgelöst wird)'),
      h('input', { id: `${k}-solution`, value: c.solution, maxLength: 200, oninput: change((t) => { c.solution = t.value; }) }),
    ];
  }
  return h('fieldset.options',
    h('legend', 'Antworten, die richtige markieren'),
    c.options.map((option, n) => h('div.option-row',
      h('input', { type: 'radio', name: `${k}-correct`, id: `${k}-correct-${n}`, checked: c.correct === n, 'aria-label': `Antwort ${LETTERS[n]} ist richtig`, onchange: change(() => { c.correct = n; }) }),
      h('input', { id: `${k}-option-${n}`, value: option, maxLength: 200, placeholder: `Antwort ${LETTERS[n]}`, 'aria-label': `Antwort ${LETTERS[n]}`, oninput: change((t) => { c.options[n] = t.value; }) }),
      c.options.length > 2 && h('button.icon', {
        type: 'button', 'aria-label': `Antwort ${LETTERS[n]} entfernen`,
        onclick: change(() => {
          c.options.splice(n, 1);
          if (c.correct === n) c.correct = null;
          else if (c.correct > n) c.correct--;
        }, true),
      }, '×'))),
    c.options.length < 6 && h('button.btn.small', { type: 'button', onclick: change(() => c.options.push(''), true) }, 'Antwort hinzufügen'));
}

function questionCard(q, i) {
  const list = quiz.content.questions;
  const { content: c, settings: s } = q;
  const k = `q-${q.id}`;
  const move = (by) => change(() => { list.splice(i, 1); list.splice(i + by, 0, q); }, true);
  return h('section.card.question',
    h('div.section-head',
      h('h2', `Frage ${i + 1}`),
      h('div.actions',
        h('button.icon', { type: 'button', id: `${k}-up`, disabled: i === 0, 'aria-label': 'Nach oben', onclick: move(-1) }, '↑'),
        h('button.icon', { type: 'button', id: `${k}-down`, disabled: i === list.length - 1, 'aria-label': 'Nach unten', onclick: move(1) }, '↓'),
        h('button.btn.small.danger', {
          type: 'button',
          onclick: () => {
            if (c.text && !confirm(`Frage ${i + 1} löschen?`)) return;
            list.splice(i, 1); dirty = true; draw();
          },
        }, 'Löschen'))),
    h('label', { for: `${k}-text` }, 'Frage'),
    h('textarea', { id: `${k}-text`, rows: 2, maxLength: 500, value: c.text, oninput: change((t) => { c.text = t.value; }) }),
    h('div.fields',
      h('div', h('label', { for: `${k}-kind` }, 'Antwortform'),
        h('select', { id: `${k}-kind`, onchange: change((t) => { c.kind = t.value; }, true) },
          h('option', { value: 'options', selected: c.kind === 'options' }, 'Zur Auswahl'),
          h('option', { value: 'open', selected: c.kind === 'open' }, 'Offen'))),
      h('div', h('label', { for: `${k}-input` }, 'Wer antwortet'),
        select({ id: `${k}-input`, onchange: change((t) => { s.input = t.value; }, true) }, s.input)),
      h('div', h('label', { for: `${k}-points` }, 'Punkte'),
        h('input', { id: `${k}-points`, type: 'number', min: 1, max: 100000, step: 1, value: s.points, inputMode: 'numeric', oninput: change((t) => { s.points = t.valueAsNumber; }) }))),
    h('p.hint', HINTS[s.input]),
    answers(q, k),
    s.input === 'all'
      ? h('label.check', h('input', { type: 'checkbox', id: `${k}-editable`, checked: s.editable, onchange: change((t) => { s.editable = t.checked; }) }), 'Spieler dürfen ihre Antwort noch ändern')
      : h('label.check', h('input', { type: 'checkbox', id: `${k}-penalty`, checked: s.penalty, onchange: change((t) => { s.penalty = t.checked; }) }), 'Falsche Antwort kostet die Punkte der Frage'));
}

function draw() {
  const list = quiz.content.questions;
  mount(app,
    h('header.top', h('a.logo', { href: '/quizze' }, 'Quiztory'), h('a.btn.ghost', { href: '/quizze' }, 'Zurück')),
    h('form', { onsubmit: busy(save), noValidate: true },
      h('section.card',
        h('h1', id ? 'Quiz bearbeiten' : 'Neues Quiz'),
        h('label', { for: 'title' }, 'Name'),
        h('input', { id: 'title', value: quiz.title, maxLength: 80, placeholder: 'Freitagsquiz', oninput: change((t) => { quiz.title = t.value; }) }),
        h('label', { for: 'default' }, 'Wer antwortet bei neuen Fragen?'),
        select({ id: 'default', onchange: change((t) => { quiz.content.defaultInput = t.value; }) }, quiz.content.defaultInput),
        h('p.hint', 'Du kannst das bei jeder Frage einzeln ändern.')),
      list.map(questionCard),
      h('div.editor-bar',
        h('button.btn', {
          type: 'button',
          onclick: () => {
            const q = newQuestion(list.at(-1));
            list.push(q); dirty = true; draw();
            const field = document.getElementById(`q-${q.id}-text`);
            field.focus({ preventScroll: true });
            field.closest('.card').scrollIntoView({ block: 'start', behavior: 'smooth' });
          },
        }, 'Frage hinzufügen'),
        h('button.btn.primary', 'Speichern'))));
}

async function save() {
  const saved = await api(id ? 'PUT' : 'POST', id ? `/api/quizzes/${id}` : '/api/quizzes', quiz);
  dirty = false;
  if (!id) {
    id = saved.id;
    history.replaceState(null, '', `/quiz/${id}`);
    draw();
  }
  toast('Gespeichert.');
}

addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

busy(async () => {
  const { user } = await api('GET', '/api/me');
  if (!user) { location.href = '/'; return; }
  if (id) {
    try {
      quiz = await api('GET', `/api/quizzes/${id}`);
    } catch (err) {
      mount(app, h('header.top', h('a.logo', { href: '/quizze' }, 'Quiztory')), h('section.card', h('h1', err.message), h('a.btn.primary', { href: '/quizze' }, 'Zu deinen Quizzen')));
      return;
    }
    for (const q of quiz.content.questions) q.content = { options: ['', '', '', ''], correct: null, solution: '', ...q.content };
  } else {
    quiz.content.questions.push(newQuestion());
  }
  draw();
})();
