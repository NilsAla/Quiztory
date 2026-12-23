// Live-Verbindung zur Runde: verbindet neu und zeichnet bei jedem neuen Zustand.
import { api, h, toast } from './common.js';
import { icon } from './icons.js';

export function live({ code, gm = false, draw, gone, onState, onLive }) {
  let ws;
  let state = null;
  let stopped = false;
  let delay = 500;
  let retry;
  let held = false;    // Finger liegt auf dem Bildschirm
  let waiting = false; // Neuer Zustand wartet, bis er weg ist

  const banner = h('div.offline', { role: 'status', hidden: true }, 'Verbindung weg. Ich verbinde neu …');
  document.body.append(banner);

  function redraw() {
    waiting = false;
    if (state) draw(state);
  }
  // Würde beim Tippen neu gezeichnet, ginge der Klick verloren.
  addEventListener('pointerdown', () => { held = true; }, true);
  for (const type of ['pointerup', 'pointercancel']) {
    addEventListener(type, () => setTimeout(release), true);
  }
  function release() {
    held = false;
    if (waiting) redraw();
  }

  function stop(reason) {
    stopped = true;
    clearTimeout(retry);
    banner.hidden = true;
    ws?.close();
    gone(reason);
  }

  function connect() {
    clearTimeout(retry);
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    const socket = new WebSocket(`${scheme}://${location.host}/ws?code=${encodeURIComponent(code)}${gm ? '&as=gm' : ''}`);
    ws = socket;
    socket.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.type === 'gone') return stop(msg.reason);
      if (msg.type === 'error') return toast(msg.message);
      if (msg.type === 'live') return onLive?.(msg);
      delay = 500;
      banner.hidden = true;
      state = msg.state;
      // Die Restzeit kommt vom Server, damit falsch gestellte Uhren egal sind.
      const buzz = state.game?.buzz;
      if (buzz?.remainingMs != null) buzz.endsAt = performance.now() + buzz.remainingMs;
      const doodle = state.game?.doodle;
      if (doodle?.remainingMs != null) doodle.endsAt = performance.now() + doodle.remainingMs;
      const song = state.game?.song;
      if (song?.playing) {
        song.startsAt = performance.now() + song.startsInMs;
        song.endsAt = song.startsAt + song.lengthMs;
        song.totalMs = song.lengthMs;
      }
      onState?.(state); // sofort, auch wenn das Zeichnen noch wartet
      if (held) waiting = true;
      else redraw();
    };
    socket.onclose = async () => {
      if (stopped || ws !== socket) return;
      banner.hidden = false;
      const next = delay;
      delay = Math.min(delay * 2, 8000);
      try {
        const info = await api('GET', `/api/join/${encodeURIComponent(code)}`);
        if (!gm && !info.joined) return stop('removed');
      } catch (err) {
        if (err.status === 404) return stop('deleted');
      }
      if (!stopped && ws === socket) retry = setTimeout(connect, next);
    };
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !stopped && ws.readyState === WebSocket.CLOSED) connect();
  });
  connect();

  return {
    release,
    redraw,
    /** Für viele kleine Nachrichten: sagt nur, ob es ging, statt jedes Mal zu meckern. */
    stream(type, data) {
      if (ws.readyState !== WebSocket.OPEN) return false;
      ws.send(JSON.stringify({ type, ...data }));
      return true;
    },
    send(type, data = {}) {
      if (ws.readyState !== WebSocket.OPEN) return toast('Gerade keine Verbindung.');
      ws.send(JSON.stringify({ type, ...data }));
    },
  };
}

/** Balken mit Restzeit, nach dem Buzzern, für einen Song-Ausschnitt oder ein Bild. Steht bei running: false. */
export function countdown(buzz) {
  const bar = h('div.bar');
  const label = h('span.seconds');
  const el = h('div.countdown', { role: 'timer' }, h('div.track', bar), label);
  const tick = () => {
    const stopped = buzz.running === false;
    const left = Math.min(buzz.totalMs, Math.max(0, stopped ? buzz.remainingMs : buzz.endsAt - performance.now()));
    bar.style.transform = `scaleX(${left / buzz.totalMs})`;
    label.textContent = `${(left / 1000).toFixed(1).replace('.', ',')} s`;
    if (!stopped && left > 0 && (el.isConnected || !el.dataset.started)) {
      if (el.isConnected) el.dataset.started = '1';
      requestAnimationFrame(tick);
    }
  };
  tick();
  return el;
}

export function leaderboard(rows, me) {
  const winners = rows.filter((r) => r.rank === 1).map((r) => r.name);
  const names = winners.length > 1 ? `${winners.slice(0, -1).join(', ')} und ${winners.at(-1)}` : winners[0];
  return [
    h('h1.winner', h('span.trophy', icon('trophy')), h('span', names, winners.length > 1 ? ' gewinnen!' : ' gewinnt!')),
    h('ol.leaderboard', rows.map((r) =>
      h('li', { class: `${r.rank === 1 ? 'first' : ''} ${r.id === me ? 'me' : ''}` },
        h('span.rank', `${r.rank}.`), h('span.name', r.name), h('span.score', String(r.score))))),
  ];
}
