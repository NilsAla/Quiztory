import { api, busy, formatNumber, h, INPUT_NAMES, LETTERS, mount, toast } from './common.js';
import { credit } from './picture.js';
import { uploadImage, uploadSong } from './upload.js';

const app = document.getElementById('app');
let id = location.pathname.split('/')[2];
if (id === 'neu') id = null;

const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
let dirty = false;
let quiz = { title: '', mode: 'quiz', public: false, content: { defaultInput: 'all', questions: [] } };

/** Nicht jede Antwortform passt zu jeder Eingabeart. */
function fixInput(q) {
  if (q.content.kind === 'estimate') q.settings.input = 'all';
  if (q.content.kind === 'spoken' && q.settings.input === 'all') q.settings.input = 'buzzer';
  return q;
}

// Beide Antwortformen bleiben beim Umschalten erhalten; der Server speichert nur die gewählte.
const newQuestion = (last) => fixInput({
  id: uid(),
  content: { kind: last?.content.kind ?? 'options', text: '', options: ['', '', '', ''], correct: null, solution: '' },
  settings: { effect: { type: 'top', seconds: 20 }, input: quiz.content.defaultInput, points: last?.settings.points ?? 100, penalty: false, editable: false },
});

const HINTS = {
  all: 'Alle antworten verdeckt. Du schließt ab, wenn du so weit bist.',
  buzzer: 'Wer zuerst buzzert, darf antworten. Ist es falsch oder die Zeit um, ist der Buzzer für die anderen wieder frei.',
  turns: 'Einer ist dran. Liegt er falsch, bekommt der Nächste dieselbe Frage.',
};

const SPOKEN = {
  buzzer: 'Wer zuerst buzzert, sagt die Antwort laut. Du tippst auf richtig oder falsch.',
  turns: 'Wer dran ist, sagt die Antwort laut. Du tippst auf richtig oder falsch.',
};
const ESTIMATE = 'Alle tippen verdeckt eine Zahl. Wer am nächsten dran ist, bekommt die Punkte, bei gleichem Abstand alle davon.';
const EFFECTS = {
  top: 'Von oben aufdecken', bottom: 'Von unten aufdecken', left: 'Von links aufdecken', right: 'Von rechts aufdecken',
  blur: 'Unscharf, wird klarer', none: 'Sofort ganz zeigen',
};
const ANSWER_SECONDS = { options: 3, open: 15, spoken: 0 }; // wie in server/config.js
const SLOW = 60;
const FAST = 5;

const change = (fn, redraw = false) => (e) => {
  fn(e.target);
  dirty = true;
  if (redraw) draw();
};

const select = (props, value, hide = []) =>
  h('select', props, Object.entries(INPUT_NAMES).filter(([key]) => !hide.includes(key)).map(([key, name]) => h('option', { value: key, selected: key === value }, name)));

/** Regler für die Zeit nach dem Buzzern. Mündlich steht ganz rechts für "kein Limit". */
function answerTime(q, k) {
  const { content: c, settings: s } = q;
  if (s.input !== 'buzzer') return null;
  const spoken = c.kind === 'spoken';
  const NONE = 61;
  const text = (n) => (n === 0 ? 'Kein Limit, du entscheidest' : `${n} Sekunden`);
  const value = s.answerSeconds ?? ANSWER_SECONDS[c.kind];
  const label = h('output', { id: `${k}-time-text`, class: 'time-value' }, text(value));
  return h('div.answer-time',
    h('div.time-head', h('label', { for: `${k}-time` }, 'Zeit zum Antworten nach dem Buzzern'), label),
    h('div.speed', h('span', '2 s'),
      h('input', {
        id: `${k}-time`, type: 'range', min: 2, max: spoken ? NONE : 60, step: 1, value: value || NONE,
        'aria-describedby': `${k}-time-text`,
        oninput: change((t) => {
          s.answerSeconds = t.valueAsNumber === NONE ? 0 : t.valueAsNumber;
          label.textContent = text(s.answerSeconds);
        }),
      }),
      h('span', spoken ? 'kein Limit' : '60 s')),
    spoken && value > 0 && h('p.hint', 'Den Timer sehen alle. Ist er abgelaufen, entscheidest trotzdem du.'));
}

function pictureFields(q, k) {
  const { content: c, settings: s } = q;
  const pick = h('input.visually-hidden', {
    id: `${k}-file`, type: 'file', accept: 'image/jpeg,image/png,image/webp,image/gif',
    onchange: busy(async () => {
      const file = pick.files[0];
      if (!file) return;
      toast('Bild wird hochgeladen …');
      const first = !c.image;
      c.image = await uploadImage(file);
      // Bei noch leeren Antworten passt mündlich mit Buzzer am besten.
      if (first && !c.solution && c.options.every((o) => !o)) {
        c.kind = 'spoken';
        delete s.answerSeconds;
        if (s.input === 'all') s.input = 'buzzer';
      }
      dirty = true;
      toast('Bild ist da.');
      draw();
    }),
  });
  const chooser = h('label.btn.small.file', pick, c.image ? 'Anderes Bild' : 'Bild hinzufügen');
  if (!c.image) return chooser;
  const speed = (seconds) => `${seconds} Sekunden bis zum ganzen Bild`;
  const label = h('output', { id: `${k}-speed-text`, class: 'hint' }, speed(s.effect.seconds));
  return h('div.picture-edit',
    h('div.thumb-box', h('img.thumb', { src: `/api/images/${c.image.id}`, alt: 'Bild zur Frage' }), credit(c.image.credit)),
    h('div.picture-settings',
      h('label', { for: `${k}-effect` }, 'Wie erscheint das Bild?'),
      h('select', { id: `${k}-effect`, onchange: change((t) => { s.effect.type = t.value; }, true) },
        Object.entries(EFFECTS).map(([key, name]) => h('option', { value: key, selected: key === s.effect.type }, name))),
      s.effect.type !== 'none' && [
        h('label', { for: `${k}-speed` }, 'Tempo'),
        h('div.speed', h('span', 'langsam'),
          h('input', {
            id: `${k}-speed`, type: 'range', min: FAST, max: SLOW, step: 1, value: SLOW + FAST - s.effect.seconds,
            'aria-describedby': `${k}-speed-text`,
            oninput: change((t) => { s.effect.seconds = SLOW + FAST - t.valueAsNumber; label.textContent = speed(s.effect.seconds); }),
          }),
          h('span', 'schnell')),
        label,
      ],
      h('div.actions', chooser,
        h('button.btn.small.danger', { type: 'button', onclick: change(() => { delete c.image; }, true) }, 'Bild entfernen'))));
}

function songFields(q, k) {
  const { content: c, settings: s } = q;
  const pick = h('input.visually-hidden', {
    id: `${k}-song-file`, type: 'file', accept: '.mp3,audio/mpeg',
    onchange: busy(async () => {
      const file = pick.files[0];
      if (!file) return;
      const song = await uploadSong(file, (percent) => toast(`Song wird hochgeladen … ${percent} %`));
      if (!c.audio) {
        Object.assign(s, { input: 'buzzer', snippetSeconds: 5, answerSeconds: 10 });
        c.kind = 'spoken';
        c.text ||= 'Wie heißt dieser Song?';
      }
      c.audio = song;
      dirty = true;
      toast('Song ist da.');
      draw();
    }),
  });
  const chooser = h('label.btn.small.file', pick, c.audio ? 'Anderer Song' : 'Song hinzufügen');
  if (!c.audio) return chooser;
  const text = () => (s.snippetSeconds === 1 ? '1 Sekunde' : `${s.snippetSeconds} Sekunden`);
  const label = h('output', { id: `${k}-snippet-text`, class: 'time-value' }, text());
  const length = Math.round(c.audio.durationMs / 1000);
  return h('div.song-edit',
    h('p', h('strong', c.audio.name), ` (${Math.floor(length / 60)}:${String(length % 60).padStart(2, '0')})`),
    h('audio', { src: `/api/songs/${c.audio.id}`, controls: true, preload: 'none' }),
    h('div.answer-time',
      h('div.time-head', h('label', { for: `${k}-snippet` }, 'So lange läuft der Song pro Klick'), label),
      h('div.speed', h('span', '1 s'),
        h('input', {
          id: `${k}-snippet`, type: 'range', min: 1, max: 30, step: 1, value: s.snippetSeconds,
          'aria-describedby': `${k}-snippet-text`,
          oninput: change((t) => { s.snippetSeconds = t.valueAsNumber; label.textContent = text(); }),
        }),
        h('span', '30 s'))),
    h('div.actions', chooser,
      h('button.btn.small.danger', { type: 'button', onclick: change(() => { delete c.audio; }, true) }, 'Song entfernen')));
}

function answers(q, k) {
  const c = q.content;
  if (c.kind !== 'options') {
    return [
      h('label', { for: `${k}-solution` }, c.kind === 'estimate' ? 'Richtige Zahl, ohne Einheit (sieht nur der Quizmaster, bis aufgelöst wird)' : 'Lösung (sieht nur der Quizmaster, bis aufgelöst wird)'),
      h('input', { id: `${k}-solution`, value: typeof c.solution === 'number' ? formatNumber(c.solution) : c.solution, maxLength: 200, inputMode: c.kind === 'estimate' ? 'decimal' : 'text', oninput: change((t) => { c.solution = t.value; }) }),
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
    h('div.media', { class: c.image || c.audio ? 'filled' : '' }, pictureFields(q, k), songFields(q, k)),
    h('div.fields',
      !c.audio && h('div', h('label', { for: `${k}-kind` }, 'Antwortform'),
        h('select', { id: `${k}-kind`, onchange: change((t) => {
          c.kind = t.value;
          delete s.answerSeconds; // Eintippen braucht mehr Zeit als Antippen
          fixInput(q);
        }, true) },
          h('option', { value: 'options', selected: c.kind === 'options' }, 'Zur Auswahl'),
          h('option', { value: 'open', selected: c.kind === 'open' }, 'Eintippen'),
          h('option', { value: 'spoken', selected: c.kind === 'spoken' }, 'Mündlich'),
          h('option', { value: 'estimate', selected: c.kind === 'estimate' }, 'Schätzen'))),
      !c.audio && c.kind !== 'estimate' && h('div', h('label', { for: `${k}-input` }, 'Wer antwortet'),
        select({ id: `${k}-input`, onchange: change((t) => { s.input = t.value; }, true) }, s.input, c.kind === 'spoken' ? ['all'] : [])),
      h('div', h('label', { for: `${k}-points` }, 'Punkte'),
        h('input', { id: `${k}-points`, type: 'number', min: 1, max: 100000, step: 1, value: s.points, inputMode: 'numeric', oninput: change((t) => { s.points = t.valueAsNumber; }) }))),
    h('p.hint', c.audio ? 'Du spielst den Song Stück für Stück an. ' + SPOKEN.buzzer : c.kind === 'estimate' ? ESTIMATE : c.kind === 'spoken' ? SPOKEN[s.input] : HINTS[s.input]),
    answerTime(q, k),
    answers(q, k),
    s.input === 'all'
      ? h('label.check', h('input', { type: 'checkbox', id: `${k}-editable`, checked: s.editable, onchange: change((t) => { s.editable = t.checked; }) }), 'Spieler dürfen ihre Antwort noch ändern')
      : h('label.check', h('input', { type: 'checkbox', id: `${k}-penalty`, checked: s.penalty, onchange: change((t) => { s.penalty = t.checked; }) }), 'Falsche Antwort kostet die Punkte der Frage'));
}

function visibility() {
  const option = (value, label) => h('button', {
    type: 'button', id: value ? 'public' : 'private', 'aria-pressed': String((quiz.public === true) === value),
    onclick: change(() => { quiz.public = value; }, true),
  }, label);
  return [
    h('div.speaker', h('span', { id: 'visibility' }, 'Wer darf es spielen?'),
      h('div.segmented', { role: 'group', 'aria-labelledby': 'visibility' }, option(false, 'Nur ich'), option(true, 'Alle Gamemaster'))),
    h('p.hint', quiz.public ? 'Alle mit Account können damit Runden starten. Bearbeiten und löschen kannst nur du.' : 'Nur du siehst dieses Quiz.'),
  ];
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
        h('p.hint', 'Du kannst das bei jeder Frage einzeln ändern.'),
        visibility()),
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
    for (const q of quiz.content.questions) {
      q.content = { options: ['', '', '', ''], correct: null, solution: '', ...q.content };
      q.settings = { effect: { type: 'top', seconds: 20 }, ...q.settings };
    }
  } else {
    quiz.content.questions.push(newQuestion());
  }
  draw();
})();
