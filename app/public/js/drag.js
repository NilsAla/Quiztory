// Ziehen mit Finger oder Maus. Solange der Finger liegt, zeichnet live.js nicht neu,
// die Elemente bleiben also stehen. Fertig ist es erst beim Loslassen.
const SLOP = 6; // ab so vielen Pixeln ist es kein Tippen mehr
let endedAt = 0;

/** Nach dem Ziehen kommt oft noch ein Klick hinterher, der nicht gemeint war. */
export const justDragged = () => performance.now() - endedAt < 250;

function follow(e, el, { axis, move, end }) {
  const at = (ev) => (axis === 'x' ? ev.clientX - e.clientX : ev.clientY - e.clientY);
  let moving = false;
  const onMove = (ev) => {
    if (ev.pointerId !== e.pointerId) return;
    if (!moving) {
      if (Math.abs(at(ev)) < SLOP) return;
      moving = true;
      el.setPointerCapture?.(e.pointerId);
      el.classList.add('dragged');
    }
    move(at(ev));
  };
  const onEnd = (ev) => {
    if (ev.pointerId !== e.pointerId) return;
    removeEventListener('pointermove', onMove);
    removeEventListener('pointerup', onEnd);
    removeEventListener('pointercancel', onEnd);
    if (!moving) return;
    endedAt = performance.now();
    el.classList.remove('dragged');
    end(ev.type === 'pointerup');
  };
  addEventListener('pointermove', onMove);
  addEventListener('pointerup', onEnd);
  addEventListener('pointercancel', onEnd);
}

/** Zeile einer Liste an eine andere Stelle ziehen. Mit dem Finger am Griff, sonst ließe sich die Seite nicht scrollen. */
export function sortRow(e, drop) {
  if (e.button || !e.isPrimary || (e.pointerType !== 'mouse' && !e.target.closest('.grip'))) return;
  const row = e.currentTarget;
  const rows = [...row.parentElement.children];
  const boxes = rows.map((r) => r.getBoundingClientRect());
  const from = rows.indexOf(row);
  const own = boxes[from];
  const gap = boxes.length > 1 ? boxes[1].top - boxes[0].bottom : 0;
  let to = from;
  follow(e, row, {
    axis: 'y',
    move(delta) {
      const by = Math.min(boxes.at(-1).bottom - own.bottom, Math.max(boxes[0].top - own.top, delta));
      const middle = (b) => b.top + b.height / 2;
      to = from;
      while (to > 0 && own.top + by < middle(boxes[to - 1])) to--;
      while (to < boxes.length - 1 && own.bottom + by > middle(boxes[to + 1])) to++;
      rows.forEach((r, i) => {
        const shift = i === from ? by : i >= to && i < from ? own.height + gap : i > from && i <= to ? -own.height - gap : 0;
        r.style.transform = shift ? `translateY(${shift}px)` : '';
      });
    },
    end(ok) {
      for (const r of rows) r.style.transform = '';
      if (ok && to !== from) drop(from, to);
    },
  });
}

/** Karte nach links oder rechts ziehen. aim(-1 | 0 | 1) zeigt schon beim Ziehen, was Loslassen auslöst. */
export function swipeCard(e, { aim, drop }) {
  if (e.button || !e.isPrimary) return;
  const card = e.currentTarget;
  const enough = Math.min(90, card.offsetWidth * 0.25);
  let side = 0;
  follow(e, card, {
    axis: 'x',
    move(delta) {
      side = Math.abs(delta) < enough ? 0 : Math.sign(delta);
      card.style.transform = `translateX(${delta}px) rotate(${Math.max(-8, Math.min(8, delta / 25))}deg)`;
      aim(side);
    },
    end(ok) {
      aim(0);
      if (ok && side) {
        card.style.transform = `translateX(${side * 110}vw) rotate(${side * 12}deg)`;
        drop(side);
        setTimeout(() => { card.style.transform = ''; }, 900); // kam nichts zurück, etwa ohne Netz, ist sie wieder da
      } else card.style.transform = '';
    },
  });
}
