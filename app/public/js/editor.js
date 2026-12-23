import { api, busy, formatNumber, h, INPUT_NAMES, LETTERS, mount, toast } from './common.js';
import { icon } from './icons.js';
import { ask, chips, header, menu, notice, showImage, slider, toggle } from './ui.js';
import { chainFields, doodleFields, hintFields, missingInList, orderFields, quickFields } from './lists.js';
import { credit } from './picture.js';
import { uploadImage, uploadSong } from './upload.js';

const app = document.getElementById('app');
let id = location.pathname.split('/')[2];
if (id === 'neu') id = null;

const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
let quiz = { title: '', mode: 'quiz', mine: true, public: false, editable: false, content: { defaultInput: 'all', questions: [] } };

// ---------- Zustand der Oberfläche, wird nicht gespeichert
let dirty = false;
let openId = null;          // nur eine Frage ist aufgeklappt, sonst wird die Seite endlos lang
let extrasId = null;        // Frage mit aufgeklappten Einstellungen
let popping = '';           // was beim nächsten Zeichnen aufpoppen soll: 'all' oder 'last'
const songs = new Set();    // Song-Fragen, auch solange die MP3 noch fehlt
const parked = new Map();   // Song einer Frage, die gerade eine andere Art ist, falls man sich nur vertippt hat
const parkedHints = new Map(); // dasselbe für Tipps
const uploads = new Map();  // laufende Uploads und KI-Bilder: id -> Text
const prompts = new Map();  // Beschreibung fürs KI-Bild je Frage, zum Nachbessern
let paintId = null;         // Frage, bei der das Feld für ein KI-Bild offen ist
let aiReady = null;         // Schlüssel hinterlegt? null: noch nicht gefragt

const TYPES = [
  ['options', 'Auswahl', '🔠'], ['open', 'Eintippen', '✍️'], ['spoken', 'Mündlich', '🎤'], ['estimate', 'Schätzen', '🎯'], ['song', 'Song', '🎸'],
  ['hints', 'Hinweise', '🕵️'], ['chain', 'Früher / Später', '⏳'], ['order', 'Sortieren', '🔢'], ['quickfire', 'Quick Fire', '🔥'], ['doodle', 'Doodle', '🎨'],
];
const FIXED = ['song', 'estimate', 'hints', 'chain', 'order', 'quickfire', 'doodle']; // hier steht schon fest, wer antwortet
const STARTERS = { song: 'Wie heißt dieser Song?', hints: 'Wer oder was wird gesucht?', quickfire: 'Schnell antworten!', doodle: 'Was wird gezeichnet?' };
const WHO = [['all', 'Alle gleichzeitig', '👥'], ['buzzer', 'Buzzer', '🔴'], ['turns', 'Reihum', '🔁']];
const HINTS = {
  all: 'Alle antworten verdeckt, du löst auf.',
  buzzer: 'Wer zuerst drückt, darf antworten. Ist es falsch, sind die anderen wieder dran.',
  turns: 'Einer ist dran. Liegt er falsch, bekommt der Nächste dieselbe Frage.',
  spoken: 'Die Antwort wird laut gesagt, du tippst auf richtig oder falsch.',
  estimate: 'Alle tippen verdeckt eine Zahl. Wer am nächsten dran ist, bekommt die Punkte.',
  hints: 'Du deckst Tipp für Tipp auf. Wer früher buzzert, bekommt mehr Punkte. Wer falsch liegt, ist raus.',
  chain: 'Reihum bekommt jeder einen Eintrag und muss sagen, ob er vor oder nach dem letzten liegt. Punkte gibt es pro richtiger Antwort.',
  quickfire: 'Reihum bekommt jeder eine Frage und antwortet laut. Danach wählen alle die dümmste Antwort. Wer die meisten Stimmen hat, verliert Punkte.',
  doodle: 'Jeder zeichnet einmal ein Wort auf dem Handy. Die anderen buzzern und sagen laut, was es ist. Wer es errät, bekommt die Punkte, und der Zeichner auch.',
  order: 'Alle bringen dieselbe gemischte Liste in die richtige Reihenfolge. Punkte gibt es für jeden richtigen Platz.',
  song: 'Du spielst den Song Stück für Stück an. Wer ihn erkennt, buzzert und sagt es laut.',
};
const EFFECTS = [
  ['none', 'Sofort da', '⚡'], ['blur', 'Unscharf', '🌫️'], ['top', 'Von oben', '⬇️'], ['bottom', 'Von unten', '⬆️'], ['left', 'Von links', '➡️'], ['right', 'Von rechts', '⬅️'],
];
const ANSWER_SECONDS = { options: 3, open: 15, spoken: 0 }; // wie in server/config.js
const PLAYBACK = [['on', 'Läuft weiter', '⏩'], ['again', 'Immer von vorne', '🔁']];
const SLOW = 60;
const FAST = 5;
const NO_LIMIT = 61;

const emoji = (list) => list.map(([value, label, symbol]) => [value, label, h('span.emoji', { 'aria-hidden': 'true' }, symbol)]);
const isSong = (q) => Boolean(q.content.audio) || songs.has(q.id);
const typeOf = (q) => (isSong(q) ? 'song' : q.content.hints ? 'hints' : q.content.kind);
const typeInfo = (q) => TYPES.find(([key]) => key === typeOf(q));

function touch() {
  dirty = true;
  const el = document.querySelector('.save-state');
  if (el) el.textContent = 'Noch nicht gespeichert';
}
const change = (fn, redraw = false) => (e) => {
  fn(e?.target);
  touch();
  if (redraw) draw();
};

// ---------- Fragearten
/** Nicht jede Frageart passt zu jeder Eingabeart. */
function setType(q, type) {
  const { content: c, settings: s } = q;
  const before = typeOf(q);
  if (c.text === STARTERS[before]) c.text = ''; // Vorschlag der alten Art
  if (c.hints) parkedHints.set(q.id, c.hints);
  delete c.hints;
  if (type === 'song') {
    songs.add(q.id);
    if (parked.has(q.id)) c.audio = parked.get(q.id);
    c.kind = 'spoken';
    Object.assign(s, { input: 'buzzer', snippetSeconds: s.snippetSeconds ?? 5, fromStart: s.fromStart ?? false, answerSeconds: 10 });
    c.text ||= STARTERS.song;
    return;
  }
  songs.delete(q.id);
  if (c.audio) parked.set(q.id, c.audio);
  delete c.audio;
  c.kind = type === 'hints' ? 'spoken' : type;
  c.text ||= STARTERS[type] ?? '';
  delete s.answerSeconds; // Eintippen braucht mehr Zeit als Antippen
  if (type === 'hints') {
    c.hints = parkedHints.get(q.id) ?? ['', '', ''];
    Object.assign(s, { input: 'buzzer', answerSeconds: 10 });
  }
  if (type === 'order') c.items ??= ['', '', '', ''];
  if (type === 'quickfire') c.prompts ??= ['', '', '', ''];
  if (type === 'doodle') {
    c.doodles ??= ['', '', '', ''];
    s.drawSeconds ??= 60;
  }
  if (type === 'chain') {
    c.words ??= 'time';
    c.entries ??= Array.from({ length: 7 }, () => ({ label: '', number: '' }));
    if (before !== 'chain' && s.points === 100) s.points = 50; // zählt pro Antwort, und Raten trifft jedes zweite Mal
  } else if (before === 'chain' && s.points === 50) s.points = 100;
  if (type === 'estimate' || type === 'order') s.input = 'all';
  if (!['all', 'buzzer', 'turns'].includes(s.input)) s.input = 'all'; // kam von einer Art mit eigenem Ablauf
  if (type === 'spoken' && s.input === 'all') s.input = 'buzzer';
}

function addQuestion(type) {
  const last = quiz.content.questions.at(-1);
  const q = {
    id: uid(),
    content: { kind: 'options', text: '', options: ['', '', '', ''], correct: null, solution: '' },
    settings: { effect: { type: 'top', seconds: 20 }, input: last && !FIXED.includes(typeOf(last)) ? last.settings.input : 'all', points: last && typeOf(last) !== 'chain' ? last.settings.points : 100, penalty: false, editable: false },
  };
  if (type === 'song') { // Songs sollen meist alle gleich laufen
    const { snippetSeconds, fromStart } = quiz.content.questions.findLast(isSong)?.settings ?? {};
    Object.assign(q.settings, { snippetSeconds, fromStart });
  }
  setType(q, type);
  quiz.content.questions.push(q);
  openId = q.id;
  extrasId = null;
  popping = 'all';
  touch();
  draw();
  document.getElementById(`q-${q.id}-text`).focus({ preventScroll: true });
  document.getElementById(`q-${q.id}`).scrollIntoView({ block: 'start', behavior: 'smooth' });
}

/** Was fehlt noch? Steht an der zugeklappten Frage. */
function missing(q) {
  const c = q.content;
  if (isSong(q) && !c.audio) return 'Der Song fehlt noch';
  if (!c.text.trim()) return 'Der Fragetext fehlt noch';
  if (c.kind === 'options') {
    if (c.options.some((o) => !o.trim())) return 'Eine Antwort ist noch leer';
    return c.correct === null && 'Welche Antwort stimmt?';
  }
  const gap = missingInList(c);
  if (gap || ['order', 'chain', 'quickfire', 'doodle'].includes(c.kind)) return gap;
  return !String(c.solution ?? '').trim() && 'Die Lösung fehlt noch';
}

// ---------- Dateien: hineinziehen, antippen oder einfügen
const BUSY = 'Warte kurz, hier ist noch ein Bild oder Song in Arbeit.';
async function addFile(q, file) {
  if (uploads.has(q.id)) throw new Error(BUSY);
  const { content: c } = q;
  const song = file.type === 'audio/mpeg' || /\.mp3$/i.test(file.name);
  if (!song && !file.type.startsWith('image/')) throw new Error('Das geht hier nicht. Nimm ein Bild oder einen Song als MP3.');
  const show = (text) => {
    uploads.set(q.id, text);
    const el = document.getElementById(`q-${q.id}-drop-text`);
    if (el) el.textContent = text;
  };
  openId = q.id;
  uploads.set(q.id, song ? 'Song wird hochgeladen …' : 'Bild wird hochgeladen …');
  draw();
  try {
    if (song) {
      const audio = await uploadSong(file, (percent) => show(`Song wird hochgeladen … ${percent} %`));
      if (!isSong(q)) setType(q, 'song');
      c.audio = audio;
    } else {
      c.image = await uploadImage(file);
    }
    touch();
  } finally {
    uploads.delete(q.id);
    popping = 'media';
    draw();
  }
}

const PASTE_KEYS = /Mac|iP/.test(navigator.platform) ? '⌘ V' : 'Strg + V';

function dropZone(q, k, { song = false, label, compact = false }) {
  const pick = h('input.visually-hidden', {
    id: `${k}-${song ? 'song' : 'image'}-file`, type: 'file',
    accept: song ? '.mp3,audio/mpeg' : 'image/jpeg,image/png,image/webp,image/gif,.mp3,audio/mpeg',
    onchange: busy(async () => { if (pick.files[0]) await addFile(q, pick.files[0]); }),
  });
  if (compact) return h('label.btn.small.file', pick, icon('restart'), label);
  const busyText = uploads.get(q.id);
  return h('label.drop.file', { class: busyText ? 'loading' : '' }, pick,
    h('span.emoji', { 'aria-hidden': 'true' }, song ? '🎸' : '🖼️'),
    h('span', h('strong', { id: `${k}-drop-text` }, busyText ?? label), h('span.muted.drop-hint', `Hierher ziehen, antippen oder ${PASTE_KEYS}`)));
}

/** Die ganze Karte nimmt Dateien an, nicht nur das gestrichelte Feld. */
function droppable(card, q) {
  let depth = 0;
  const files = (e) => e.dataTransfer?.types.includes('Files');
  card.addEventListener('dragenter', (e) => { if (files(e)) { depth++; card.classList.add('dropping'); } });
  card.addEventListener('dragleave', (e) => { if (files(e) && --depth <= 0) { depth = 0; card.classList.remove('dropping'); } });
  card.addEventListener('drop', (e) => {
    e.preventDefault();
    depth = 0;
    card.classList.remove('dropping');
    const file = e.dataTransfer.files[0];
    if (file) busy(() => addFile(q, file))();
  });
  return card;
}
// Daneben fallen gelassen, würde der Browser die Datei öffnen und die Seite wäre weg.
for (const type of ['dragover', 'drop']) addEventListener(type, (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });

addEventListener('paste', (e) => {
  const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
  if (!file || document.querySelector('dialog[open]')) return;
  // Word und Excel legen zum Text noch ein Bild davon dazu. In einem Textfeld ist dann der Text gemeint.
  if (e.target.closest?.('input, textarea') && e.clipboardData.getData('text/plain').trim()) return;
  e.preventDefault();
  const q = quiz.content.questions.find((x) => x.id === openId);
  if (!q) { toast('Klapp erst die Frage auf, zu der das Bild gehört.'); return; }
  busy(() => addFile(q, file))();
});

// ---------- Bild mit KI
async function paint(q) {
  if (uploads.has(q.id)) throw new Error(BUSY);
  const { job } = await api('POST', '/api/ai/images', { prompt: prompts.get(q.id) ?? '' });
  uploads.set(q.id, 'Gemini malt dein Bild …');
  draw();
  try {
    for (let misses = 0; ;) {
      await new Promise((r) => setTimeout(r, 1500));
      let state;
      try {
        state = await api('GET', `/api/ai/jobs/${job}`);
        misses = 0;
      } catch (err) {
        if (err.status === 0 && ++misses < 10) continue; // kurz kein Netz
        throw err;
      }
      if (state.status === 'failed') throw new Error(state.error);
      if (state.status !== 'done') continue;
      q.content.image = state.image;
      if (paintId === q.id) paintId = null;
      if (openId === q.id) popping = 'media';
      touch();
      return;
    }
  } finally {
    uploads.delete(q.id);
    draw();
  }
}

const openPaint = (q, k) => busy(async () => {
  if (!aiReady) aiReady = (await api('GET', '/api/ai')).ready;
  paintId = q.id;
  draw();
  document.getElementById(`${k}-prompt`)?.focus();
});

const paintButton = (q, k, label) => h('button.btn.small', { type: 'button', id: `${k}-paint`, onclick: openPaint(q, k) }, icon('spark'), label);

function paintBox(q, k) {
  const running = uploads.has(q.id);
  const cancel = h('button.btn', { type: 'button', onclick: () => { paintId = null; draw(); } }, 'Schließen');
  if (!aiReady) {
    return h('div.box.paint',
      h('p', 'Dafür brauchst du einen Gemini-Schlüssel. Trag ihn in den ', h('a', { href: '/einstellungen', target: '_blank' }, 'Einstellungen'), ' ein und komm dann hierher zurück.'),
      h('div.actions', h('button.btn', { type: 'button', onclick: openPaint(q, k) }, 'Schlüssel ist drin'), cancel));
  }
  return h('div.box.paint',
    h('div.field',
      h('label', { for: `${k}-prompt` }, 'Was soll auf dem Bild sein?'),
      h('textarea', {
        id: `${k}-prompt`, rows: 3, maxLength: 1000, value: prompts.get(q.id) ?? '', disabled: running,
        placeholder: 'Ein Gorilla, der genüsslich eine Banane vertilgt', oninput: (e) => prompts.set(q.id, e.target.value),
      }),
      h('p.hint', 'Google berechnet jedes Bild über deinen Schlüssel, meist ein paar Cent.')),
    h('div.actions',
      h('button.btn.primary', { type: 'button', id: `${k}-generate`, disabled: running, onclick: busy(() => paint(q)) }, icon('spark'), running ? 'Gemini malt …' : 'Generieren'),
      cancel));
}

function songPart(q, k) {
  const { content: c, settings: s } = q;
  if (!c.audio) return dropZone(q, k, { song: true, label: 'Song als MP3 hinzufügen' });
  const length = Math.round(c.audio.durationMs / 1000);
  const example = () => {
    const n = s.snippetSeconds;
    return s.fromStart ? `Jeder Klick startet am Anfang und spielt länger: erst ${n}, dann ${n * 2}, dann ${n * 3} Sekunden.` : `Jeder Klick spielt ${n === 1 ? 'die nächste Sekunde' : `die nächsten ${n} Sekunden`}.`;
  };
  const hint = h('p.hint', example());
  return h('div.box', { class: popping === 'media' ? 'pop' : '' },
    h('p', h('strong', c.audio.name), h('span.muted', ` ${Math.floor(length / 60)}:${String(length % 60).padStart(2, '0')}`)),
    h('audio', { src: `/api/songs/${c.audio.id}`, controls: true, preload: 'none' }),
    slider({
      id: `${k}-snippet`, label: s.fromStart ? 'So viel kommt pro Klick dazu' : 'So lange läuft er pro Klick', min: 1, max: 30, value: s.snippetSeconds,
      text: (n) => (n === 1 ? '1 Sekunde' : `${n} Sekunden`), left: '1 s', right: '30 s',
      oninput: (n) => { s.snippetSeconds = n; hint.textContent = example(); touch(); },
    }),
    chips({ id: `${k}-playback`, label: 'Beim nächsten Klick', options: emoji(PLAYBACK), value: s.fromStart ? 'again' : 'on', onchange: (v) => { s.fromStart = v === 'again'; touch(); draw(); } }),
    hint,
    h('div.actions', uploads.has(q.id) ? h('p.muted', { id: `${k}-drop-text` }, uploads.get(q.id)) : dropZone(q, k, { song: true, label: 'Anderer Song', compact: true })));
}

function picturePart(q, k) {
  const { content: c, settings: s } = q;
  const painting = paintId === q.id;
  const src = `/api/images/${c.image?.id}`;
  if (!c.image) {
    return h('div.picture-empty',
      dropZone(q, k, { label: isSong(q) ? 'Bild dazu (muss nicht sein)' : 'Bild oder Song dazu (muss nicht sein)' }),
      painting ? paintBox(q, k) : !uploads.has(q.id) && paintButton(q, k, 'Bild mit KI generieren'));
  }
  return [painting && paintBox(q, k), h('div.box.picture-edit', { class: popping === 'media' ? 'pop' : '' },
    h('div.thumb-box',
      h('button.thumb-button', { type: 'button', id: `${k}-zoom`, 'aria-label': 'Bild groß ansehen', title: 'Groß ansehen', onclick: () => showImage(src, 'Bild zur Frage') },
        h('img.thumb', { src, alt: '' }),
        h('span.thumb-zoom', icon('zoom'))),
      credit(c.image.credit),
      h('div.actions',
        uploads.has(q.id) ? h('p.muted', { id: `${k}-drop-text` }, uploads.get(q.id)) : [dropZone(q, k, { label: 'Ersetzen', compact: true }), !painting && paintButton(q, k, 'Mit KI')],
        h('button.btn.small.danger', { type: 'button', onclick: change(() => { delete c.image; }, true) }, icon('trash'), 'Entfernen'))),
    h('div.picture-settings',
      chips({ id: `${k}-effect`, label: 'Wie erscheint es?', options: emoji(EFFECTS), value: s.effect.type, onchange: (v) => { s.effect.type = v; touch(); draw(); } }),
      s.effect.type !== 'none' && slider({
        id: `${k}-speed`, label: 'Bis es ganz da ist', min: FAST, max: SLOW, value: SLOW + FAST - s.effect.seconds,
        text: (n) => `${SLOW + FAST - n} Sekunden`, left: 'langsam', right: 'schnell',
        oninput: (n) => { s.effect.seconds = SLOW + FAST - n; touch(); },
      })))];
}

// ---------- Antworten
function solutionField(q, k) {
  const c = q.content;
  const number = c.kind === 'estimate';
  return h('div.answers', { class: popping === 'all' ? 'popping' : '' },
    h('p.answers-title', { id: `${k}-solution-label` }, number ? 'Die richtige Zahl' : 'Die Lösung', h('span.muted', number ? 'ohne Einheit' : 'siehst bis zum Auflösen nur du')),
    h('div.answer.correct',
      h('span.badge', icon('check')),
      h('input', {
        id: `${k}-solution`, value: typeof c.solution === 'number' ? formatNumber(c.solution) : c.solution, maxLength: 200, autocomplete: 'off',
        placeholder: number ? '330' : 'Richtige Antwort', 'aria-labelledby': `${k}-solution-label`, inputMode: number ? 'decimal' : 'text',
        onkeydown: (e) => { if (e.key === 'Enter') e.preventDefault(); },
        oninput: change((t) => { c.solution = t.value; }),
      })));
}

function optionFields(q, k) {
  const c = q.content;
  const add = () => {
    c.options.push('');
    popping = 'last';
    touch(); draw();
    document.getElementById(`${k}-option-${c.options.length - 1}`).focus();
  };
  return h('fieldset.answers', { class: popping === 'all' ? 'popping' : popping === 'last' ? 'popping-last' : '' },
    h('legend.answers-title', 'Antworten', c.correct === null && h('span.muted', 'Hak die richtige ab')),
    h('div.answer-grid',
      c.options.map((option, n) => h('div.answer', { class: c.correct === n ? 'correct' : '' },
        h('span.badge', LETTERS[n]),
        h('input', {
          id: `${k}-option-${n}`, value: option, maxLength: 200, autocomplete: 'off', placeholder: `Antwort ${LETTERS[n]}`, 'aria-label': `Antwort ${LETTERS[n]}`,
          oninput: change((t) => { c.options[n] = t.value; }),
          onkeydown: (e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault(); // weiter zur nächsten Antwort statt speichern
            document.getElementById(`${k}-option-${n + 1}`)?.focus();
          },
        }),
        c.options.length > 2 && h('button.icon.remove', {
          type: 'button', 'aria-label': `Antwort ${LETTERS[n]} entfernen`,
          onclick: change(() => {
            c.options.splice(n, 1);
            if (c.correct === n) c.correct = null;
            else if (c.correct > n) c.correct--;
          }, true),
        }, icon('close')),
        h('label.mark', { title: 'Das ist die richtige Antwort' },
          h('input', { type: 'radio', name: `${k}-correct`, id: `${k}-correct-${n}`, checked: c.correct === n, 'aria-label': `Antwort ${LETTERS[n]} ist richtig`, onchange: change(() => { c.correct = n; }, true) }),
          h('span', icon('check'))))),
      c.options.length < 6 && h('button.answer.add', { type: 'button', id: `${k}-add`, onclick: add }, icon('plus'), 'Antwort')));
}

// ---------- Seltener gebraucht, deshalb eingeklappt
function extras(q, k) {
  const { content: c, settings: s } = q;
  const open = extrasId === q.id;
  const seconds = s.answerSeconds ?? ANSWER_SECONDS[c.kind];
  const chain = c.kind === 'chain';
  const quick = c.kind === 'quickfire';
  const doodle = c.kind === 'doodle';
  const summary = [`${s.points || 0} Punkte${chain ? ' pro Antwort' : quick ? ' Abzug' : ''}`, doodle && `${s.drawSeconds} s zum Zeichnen`, !chain && s.input === 'buzzer' && (seconds ? `${seconds} s zum Antworten` : 'ohne Zeitlimit'), s.penalty && s.input !== 'all' && 'Minuspunkte', s.editable && s.input === 'all' && 'änderbar'];
  const spoken = c.kind === 'spoken';
  const points = h('input', { id: `${k}-points`, type: 'number', min: 1, max: 100000, step: 1, value: s.points, inputMode: 'numeric', oninput: change((t) => { s.points = t.valueAsNumber; }) });
  const step = (by, label, symbol) => h('button.btn', { type: 'button', 'aria-label': label, onclick: change(() => { s.points = Math.max(1, Math.round(((s.points || 0) + by) / 50) * 50 || 1); points.value = s.points; }) }, symbol);
  return h('div.extras', { class: open ? 'open' : '' },
    h('button.extras-toggle', { type: 'button', id: `${k}-extras`, 'aria-expanded': String(open), onclick: () => { extrasId = open ? null : q.id; draw(); } },
      icon('settings'), h('span', summary.filter(Boolean).join(' · ')), icon('chevron')),
    open && h('div.box',
      h('div.field', h('label', { for: `${k}-points` }, chain ? 'Punkte pro richtiger Antwort' : quick ? 'Minuspunkte für die dümmste Antwort' : doodle ? 'Punkte für Rater und Zeichner' : c.hints ? 'Punkte beim ersten Tipp' : 'Punkte'), h('div.stepper', step(-50, 'Weniger Punkte', '−'), points, step(50, 'Mehr Punkte', '+'))),
      s.input === 'buzzer' && slider({
        id: `${k}-time`, label: 'Zeit zum Antworten nach dem Buzzern', min: 2, max: spoken ? NO_LIMIT : 60, value: seconds || NO_LIMIT,
        text: (n) => (n === NO_LIMIT ? 'Kein Limit' : `${n} Sekunden`), left: '2 s', right: spoken ? 'kein Limit' : '60 s',
        oninput: (n) => { s.answerSeconds = n === NO_LIMIT ? 0 : n; touch(); },
      }),
      !quick && !doodle && (s.input === 'all'
        ? toggle(`${k}-editable`, 'Antwort darf noch geändert werden', s.editable, (on) => { s.editable = on; touch(); })
        : toggle(`${k}-penalty`, 'Falsche Antwort kostet Punkte', s.penalty, (on) => { s.penalty = on; touch(); }))));
}

function questionBody(q, k) {
  const { content: c, settings: s } = q;
  const type = typeOf(q);
  return h('div.q-body',
    h('div.types', chips({
      id: `${k}-type`, label: 'Was für eine Frage?', options: emoji(TYPES), value: type,
      onchange: (v) => { setType(q, v); popping = 'all'; touch(); draw(); },
    })),
    h('div.who',
      !FIXED.includes(type) && chips({
        id: `${k}-input`, label: 'Wer antwortet?', options: emoji(WHO.filter(([key]) => type !== 'spoken' || key !== 'all')), value: s.input,
        onchange: (v) => { s.input = v; touch(); draw(); },
      }),
      h('p.hint', HINTS[type] ?? HINTS[s.input])),
    type === 'song' && songPart(q, k),
    h('textarea.q-text', { id: `${k}-text`, rows: 2, maxLength: 500, value: c.text, placeholder: { chain: 'Wer ist wann gestorben?', order: 'Sortiere vom ältesten zum neuesten' }[type] ?? 'Schreib deine Frage …', 'aria-label': 'Frage', oninput: change((t) => { c.text = t.value; }) }),
    type !== 'doodle' && picturePart(q, k),
    type === 'hints' && hintFields(c, k, change),
    c.kind === 'options' ? optionFields(q, k) : c.kind === 'order' ? orderFields(c, k, change) : c.kind === 'chain' ? chainFields(c, k, change) : c.kind === 'quickfire' ? quickFields(c, k, change) : c.kind === 'doodle' ? doodleFields(c, s, k, change) : solutionField(q, k),
    extras(q, k));
}

function questionCard(q, i) {
  const list = quiz.content.questions;
  const { content: c, settings: s } = q;
  const k = `q-${q.id}`;
  const open = openId === q.id;
  const move = (by) => change(() => { list.splice(i, 1); list.splice(i + by, 0, q); }, true);
  const problem = !open && missing(q);
  const [type, name, symbol] = typeInfo(q);
  return droppable(h('section.card.question', { id: k, class: open ? 'open' : '' },
    h('div.q-head',
      h('button.q-toggle', { type: 'button', id: `${k}-toggle`, 'aria-expanded': String(open), onclick: () => toggleQuestion(q) },
        h('span.q-num', String(i + 1)),
        h('span.q-info',
          h('strong', open ? `Frage ${i + 1}` : c.text.trim() || 'Neue Frage'),
          !open && (problem ? h('span.muted.todo', problem) : h('span.muted', `${symbol} ${name}`, !FIXED.includes(type) && ` · ${INPUT_NAMES[s.input]}`, ` · ${s.points || 0} Punkte`))),
        c.image && !open && h('img.q-thumb', { src: `/api/images/${c.image.id}`, alt: '' }),
        icon('chevron')),
      menu(`${k}-menu`, `Mehr zu Frage ${i + 1}`, [
        { label: 'Nach oben', icon: 'up', disabled: i === 0, keep: true, onclick: move(-1) },
        { label: 'Nach unten', icon: 'down', disabled: i === list.length - 1, keep: true, onclick: move(1) },
        {
          label: 'Frage löschen', icon: 'trash', danger: true,
          onclick: async () => {
            if (c.text && !(await ask(`Frage ${i + 1} löschen?`, { text: `„${c.text}“` }))) return;
            list.splice(list.indexOf(q), 1); touch(); draw();
          },
        },
      ])),
    open && questionBody(q, k),
    h('div.drop-over', { 'aria-hidden': 'true' }, 'Loslassen zum Hinzufügen')), q);
}

function toggleQuestion(q) {
  openId = openId === q.id ? null : q.id;
  extrasId = null;
  draw();
  // Klappt darüber etwas zu, rutscht die Frage sonst aus dem Bild.
  const card = document.getElementById(`q-${q.id}`);
  if (card.getBoundingClientRect().top < 0) card.scrollIntoView();
}

function draw() {
  const list = quiz.content.questions;
  mount(app,
    header({ home: '/quizze', actions: [h('a.btn.small', { href: '/quizze' }, icon('back'), 'Zurück')] }),
    h('form', { onsubmit: busy(save), noValidate: true },
      h('section.card.quiz-head',
        h('input', { id: 'title', value: quiz.title, maxLength: 80, placeholder: 'Wie heißt dein Quiz?', 'aria-label': 'Name des Quiz', autocomplete: 'off', oninput: change((t) => { quiz.title = t.value; }) }),
        !quiz.mine && h('p.hint', `Dieses Quiz gehört ${quiz.owner}. Du darfst es mit bearbeiten.`),
        quiz.mine && chips({
          id: 'visibility', label: 'Wer darf es spielen?', options: emoji([['private', 'Nur ich', '🔒'], ['public', 'Alle Gamemaster', '👥']]),
          value: quiz.public ? 'public' : 'private', onchange: (v) => { quiz.public = v === 'public'; touch(); draw(); },
        }),
        quiz.mine && quiz.public && [
          toggle('editable', 'Andere dürfen es auch bearbeiten', quiz.editable, (on) => { quiz.editable = on; touch(); draw(); }),
          h('p.hint', quiz.editable ? 'Alle mit Account können Runden starten und Fragen ändern. Löschen kannst nur du.' : 'Alle mit Account können Runden starten. Ändern und löschen kannst nur du.'),
        ]),
      list.map(questionCard),
      h('section.adder',
        h('h2', list.length ? 'Nächste Frage' : 'Womit fängst du an?'),
        h('div.type-buttons', TYPES.map(([key, name, symbol]) => h('button.type-button', { type: 'button', id: `add-${key}`, onclick: () => addQuestion(key) }, h('span.emoji', { 'aria-hidden': 'true' }, symbol), name)))),
      h('div.editor-bar',
        h('span.save-state', { role: 'status' }, dirty ? 'Noch nicht gespeichert' : id ? 'Alles gespeichert' : ''),
        h('button.btn.primary', 'Speichern'))));
  popping = '';
}

function showQuestion(q) {
  openId = q.id;
  draw();
  document.getElementById(`q-${q.id}`).scrollIntoView({ block: 'start', behavior: 'smooth' });
}

async function save() {
  const { questions } = quiz.content;
  if (uploads.size) throw new Error('Warte kurz, es ist noch ein Bild oder Song in Arbeit.');
  const silent = questions.find((q) => isSong(q) && !q.content.audio);
  if (silent) { showQuestion(silent); throw new Error(`Frage ${questions.indexOf(silent) + 1}: Der Song fehlt noch.`); }
  const send = () => api(id ? 'PUT' : 'POST', id ? `/api/quizzes/${id}` : '/api/quizzes', quiz);
  let saved;
  try {
    saved = await send().catch(async (err) => {
      if (err.status !== 409) throw err;
      const yes = await ask('Trotzdem speichern?', { text: `${err.message} Speicherst du trotzdem, gehen die anderen Änderungen verloren.`, yes: 'Überschreiben', danger: true });
      if (!yes) return null;
      delete quiz.updatedAt;
      return send();
    });
    if (!saved) return;
  } catch (err) {
    // Der Server nennt die Nummer der Frage: gleich dorthin springen.
    const q = questions[Number(/^Frage (\d+):/.exec(err.message)?.[1]) - 1];
    if (q) showQuestion(q);
    throw err;
  }
  quiz.updatedAt = saved.updatedAt;
  dirty = false;
  if (!id) {
    id = saved.id;
    history.replaceState(null, '', `/quiz/${id}`);
  }
  draw();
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
      mount(app, header({ home: '/quizze' }), notice(err.message, null, '/quizze', 'Zu deinen Quizzen'));
      return;
    }
    for (const q of quiz.content.questions) {
      q.content = { options: ['', '', '', ''], correct: null, solution: '', ...q.content };
      q.settings = { effect: { type: 'top', seconds: 20 }, ...q.settings };
    }
  }
  draw();
})();
