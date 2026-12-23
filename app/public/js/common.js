/** Baut ein DOM-Element: h('button.primary', { onclick }, 'Text'). Text wird nie als HTML gelesen. */
export function h(selector, ...args) {
  const [tag, ...classes] = selector.split('.');
  const el = document.createElement(tag || 'div');
  if (classes.length) el.className = classes.join(' ');
  const props = args[0] && Object.getPrototypeOf(args[0]) === Object.prototype ? args.shift() : {};
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key.includes('-') || key === 'for' || key === 'role') el.setAttribute(key, value);
    else if (key === 'class') el.classList.add(...value.split(' ').filter(Boolean));
    else el[key] = value;
  }
  el.append(...args.flat(3).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

export async function api(method, url, data) {
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: data === undefined ? {} : { 'Content-Type': data instanceof Blob ? data.type : 'application/json' },
      body: data === undefined || data instanceof Blob ? data : JSON.stringify(data),
    });
  } catch {
    throw Object.assign(new Error('Keine Verbindung zum Server.'), { status: 0 });
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error || 'Da ist etwas schiefgelaufen.'), { status: res.status });
  return body;
}

let toastTimer;
export function toast(message) {
  let el = document.querySelector('.toast');
  if (!el) el = h('div.toast', { role: 'status' });
  const root = document.querySelector('dialog[open]') ?? document.body; // sonst läge sie hinter dem Fenster
  if (el.parentNode !== root) root.append(el);
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3500);
}

/** Führt eine Aktion aus, sperrt solange den Knopf und zeigt Fehler an. */
export const busy = (fn) => async (event) => {
  event?.preventDefault?.();
  const button = event?.submitter ?? event?.currentTarget;
  if (button) button.disabled = true;
  try {
    await fn(event);
  } catch (err) {
    if (err.status === 401 && location.pathname !== '/') location.href = '/';
    toast(err.message);
  } finally {
    if (button) button.disabled = false;
  }
};

/** Ersetzt den Inhalt und behält Fokus und Cursor im gleichen Feld (über die id). */
export function mount(root, ...nodes) {
  const active = document.activeElement;
  const id = root.contains(active) ? active.id : '';
  let range = null;
  try { range = [active.selectionStart, active.selectionEnd]; } catch { /* Feld ohne Cursor */ }
  root.replaceChildren(...nodes.flat(3).filter(Boolean));
  const next = id && document.getElementById(id);
  if (!next) return;
  next.focus({ preventScroll: true });
  try { if (range?.[0] != null) next.setSelectionRange(...range); } catch { /* Feld ohne Cursor */ }
}

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** 12345.5 wird zu 12.345,5. Vierstellige Zahlen bleiben ohne Punkt, das liest sich bei Jahren besser. */
export const formatNumber = (n) => n.toLocaleString('de-DE', { maximumFractionDigits: 12, useGrouping: Math.abs(n) >= 10_000 });
export const INPUT_NAMES = { all: 'Alle gleichzeitig', buzzer: 'Buzzer', turns: 'Reihum', chain: 'Reihum', quickfire: 'Quick Fire', doodle: 'Doodle' };
export const LETTERS = 'ABCDEF';
