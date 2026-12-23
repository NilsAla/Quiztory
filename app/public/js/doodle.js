// Doodle: Zeichenfläche und alles drumherum. Die Leinwand ist ein einziges Element, das jedes
// Neuzeichnen der Seite übersteht. Striche kommen als kleine Stücke direkt über die Verbindung.
import { h, plural } from './common.js';
import { countdown } from './live.js';
import { pill } from './pills.js';

const SIZE = 1000; // wie CANVAS in server/modes/quiz/inputs/doodle.js
const PAPER = '#ffffff';
const COLORS = [['Schwarz', '#1b2426'], ['Rot', '#e03131'], ['Gelb', '#ffc21a'], ['Grün', '#2f9e44'], ['Blau', '#1c6fe0'], ['Radierer', PAPER]];
const WIDTHS = [['Dünn', 8], ['Mittel', 20], ['Dick', 48]];
const SEND_MS = 50;
const CHUNK = 200; // Zahlen je Nachricht, damit sie unter der Größengrenze des Servers bleibt

const canvas = h('canvas.paper', { width: SIZE, height: SIZE, role: 'img', 'aria-label': 'Zeichnung' });
const pen = canvas.getContext('2d');
const tool = { c: 0, w: 1 };

let room;
let step = null;      // welches Bild liegt gerade auf der Leinwand?
let mayDraw = false;
let stale = false;    // eigene Striche kamen nicht an: beim nächsten Zustand den vom Server nehmen
let current = null;   // { c, w, x, y }: der Strich, an dem gerade weitergemalt wird
let finger = null;
let pending = [];
let timer = null;

// ---------- Malen
function wipe() {
  pen.fillStyle = PAPER;
  pen.fillRect(0, 0, SIZE, SIZE);
  current = null;
}

function extend(points) {
  if (!current) return;
  pen.strokeStyle = COLORS[current.c][1];
  pen.lineWidth = WIDTHS[current.w][1];
  pen.lineCap = 'round';
  pen.lineJoin = 'round';
  pen.beginPath();
  pen.moveTo(current.x, current.y);
  for (let i = 0; i < points.length; i += 2) {
    pen.lineTo(points[i] + 0.01, points[i + 1]); // der Hauch macht aus einem Tippen einen Punkt
    current.x = points[i];
    current.y = points[i + 1];
  }
  pen.stroke();
}

function begin({ c, w, p }) {
  current = { c, w, x: p[0], y: p[1] };
  extend(p);
}

// ---------- Vom Server
export function doodleState(s, connection) {
  room = connection;
  const d = s.game?.doodle;
  if (!d?.strokes) { step = null; stop(); mayDraw = false; return; }
  const key = `${s.id}-${s.game.index}-${d.step}`;
  const could = mayDraw;
  mayDraw = d.running && s.game.turn?.playerId === s.me;
  if (could && !mayDraw && finger !== null) {
    stop();
    room?.release(); // sonst stünde die Anzeige still, solange der Finger liegt
  }
  // Wer gerade zeichnet, ist dem Server ein paar Punkte voraus und behält deshalb sein Bild.
  if (mayDraw && could && key === step && !stale) return;
  step = key;
  stale = false;
  wipe();
  for (const { c, w, p } of d.strokes) begin({ c, w, p: p.split(',').map(Number) });
}

export function doodleLive(msg) {
  if (!step?.endsWith(`-${msg.step}`)) return;
  if (msg.op === 'clear') wipe();
  else if (msg.op === 'start') begin(msg);
  else extend(msg.p);
}

// ---------- Vom Finger
const send = (data) => {
  if (!room.stream('draw', data)) { stale = true; stop(); }
};

function flush() {
  clearTimeout(timer);
  timer = null;
  while (pending.length) send({ op: 'move', p: pending.splice(0, CHUNK) });
}

function stop() {
  finger = null;
  pending = [];
  clearTimeout(timer);
  timer = null;
}

const clamp = (n) => Math.min(SIZE, Math.max(0, Math.round(n)));
function at(e) {
  const box = canvas.getBoundingClientRect();
  return [clamp(((e.clientX - box.left) / box.width) * SIZE), clamp(((e.clientY - box.top) / box.height) * SIZE)];
}

canvas.addEventListener('pointerdown', (e) => {
  if (!mayDraw || finger !== null || e.button > 0) return;
  e.preventDefault();
  finger = e.pointerId;
  try { canvas.setPointerCapture(finger); } catch { /* Finger ist schon wieder weg */ }
  const p = at(e);
  begin({ ...tool, p });
  send({ op: 'start', ...tool, p });
});

canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== finger) return;
  const moves = e.getCoalescedEvents?.() ?? [];
  const points = [];
  let { x, y } = current;
  for (const move of moves.length ? moves : [e]) {
    const [nx, ny] = at(move);
    if (Math.hypot(nx - x, ny - y) < 4) continue;
    points.push(nx, ny);
    [x, y] = [nx, ny];
  }
  if (!points.length) return;
  extend(points);
  pending.push(...points);
  timer ??= setTimeout(flush, SEND_MS);
});

for (const type of ['pointerup', 'pointercancel']) {
  canvas.addEventListener(type, (e) => {
    if (e.pointerId !== finger) return;
    flush();
    stop();
  });
}

// ---------- Anzeige
const nameOf = (s, id) => (id === s.me ? 'Du' : s.players.find((p) => p.id === id)?.name ?? '?');
const isDrawer = (s) => s.game.turn?.playerId === s.me;

function tools() {
  const choose = (key, value) => (e) => {
    tool[key] = value;
    for (const b of e.currentTarget.parentElement.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
  };
  const swatch = ([name, color], c) => {
    const dot = h('span.ink', { class: color === PAPER ? 'eraser' : '' });
    dot.style.background = color;
    return h('button.tool', { type: 'button', id: `ink-${c}`, title: name, 'aria-label': name, 'aria-pressed': String(tool.c === c), onclick: choose('c', c) }, dot);
  };
  const width = ([name, px], w) => {
    const dot = h('span.nib');
    dot.style.width = dot.style.height = `${6 + px / 3}px`;
    return h('button.tool', { type: 'button', id: `nib-${w}`, title: name, 'aria-label': `${name} malen`, 'aria-pressed': String(tool.w === w), onclick: choose('w', w) }, dot);
  };
  return h('div.tools',
    h('div.tool-row', { role: 'group', 'aria-label': 'Farbe' }, COLORS.map(swatch)),
    h('div.tool-row',
      h('div.tool-row', { role: 'group', 'aria-label': 'Stiftdicke' }, WIDTHS.map(width)),
      h('button.btn.small', { type: 'button', id: 'wipe', onclick: () => { if (!mayDraw) return; stop(); wipe(); send({ op: 'clear' }); } }, 'Alles löschen')));
}

/** Zeichnung, Wort und am Ende die Übersicht. */
export function doodleBoard(s) {
  const { doodle: d, phase, solution } = s.game;
  if (!d?.log) return null;
  if (phase === 'reveal') {
    return h('ul.quick-list', d.log.map((l) => h('li',
      h('span.quick-who', h('strong', l.word), h('span.muted', 'gezeichnet von'), pill(s, l.drawer)),
      h('span.quick-voters', l.skipped ? h('span.muted', 'übersprungen') : l.winner ? [h('span.muted', 'erraten von'), pill(s, l.winner)] : h('span.muted', 'nicht erraten')))));
  }
  const drawer = isDrawer(s);
  if (d.stage === 'ready') {
    return drawer && h('div.quick-card.own',
      h('p.quick-turn', `Dein Wort · Bild ${d.step + 1} von ${d.steps}`),
      h('p.quick-prompt', solution),
      h('p.muted', `Nur du siehst es. Die ${d.totalMs / 1000} Sekunden laufen, sobald du loslegst.`),
      h('button.btn.primary.big', { type: 'button', id: 'ready', disabled: s.paused, onclick: () => room.send('ready') }, 'Loslegen'));
  }
  return h('div.doodle', { class: drawer && d.stage === 'draw' ? 'drawing' : '' },
    s.role !== 'gm' && (drawer || d.stage === 'done') && h('p.doodle-word', h('span.muted', drawer && d.stage === 'draw' ? 'Dein Wort: ' : 'Das war: '), h('strong', solution)),
    d.stage === 'draw' && h('div.timer-slot', countdown(d)),
    canvas,
    drawer && d.stage === 'draw' && !s.game.judge && tools()); // beim Bewerten zählt der Platz für die Knöpfe
}

/** Wie ging das letzte Bild aus? */
export function doodleOutcome(s) {
  const { doodle: d, question: q } = s.game;
  const { winner, drawer } = d.log.at(-1);
  if (!winner) return h('p.status', 'Niemand hat es erraten');
  if (winner === s.me) return h('p.status.good', `Richtig! +${q.points}`);
  if (drawer === s.me) return h('p.status.good', `${nameOf(s, winner)} hat es erraten! +${q.points}`);
  return h('p.status', `${nameOf(s, winner)} hat es erraten`);
}

export function doodleStatus(s) {
  const { doodle: d, phase, turn, buzz, attempts, question: q } = s.game;
  if (phase === 'reveal') {
    const wins = d.log.filter((l) => l.winner && [l.winner, l.drawer].includes(s.me)).length;
    return wins ? h('p.status.good', `Dabei geholt: ${plural(wins * q.points, 'Punkt', 'Punkte')}`) : h('p.status', 'Alle waren einmal dran');
  }
  if (d.stage === 'done') return doodleOutcome(s);
  if (d.stage === 'ready') return isDrawer(s) ? h('p.status.good', 'Du zeichnest!') : h('p.status', `${nameOf(s, turn?.playerId)} zeichnet gleich`);
  if (buzz) return buzz.playerId === s.me ? h('p.status.good', 'Du bist dran! Sag deine Antwort.') : h('p.status', `${nameOf(s, buzz.playerId)} rät gerade`);
  if (isDrawer(s)) return h('p.status', 'Zeichne drauflos!');
  if (attempts.some((a) => a.playerId === s.me)) return h('p.status', 'Du hattest deinen Versuch');
  return h('p.status', 'Wer erkennt es?');
}

wipe();
