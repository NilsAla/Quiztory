// HTTP-Routen, statische Dateien und WebSocket. Startet selbst nichts.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import QRCode from 'qrcode';
import { WebSocketServer } from 'ws';
import { UserError } from './errors.js';
import { limiter } from './limiter.js';
import { quizService } from './quizzes.js';
import { roundService } from './rounds.js';
import { collection } from './storage.js';
import { userStore } from './users.js';

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };
const PAGES = [
  [/^\/$/, 'index.html'],
  [/^\/quizze$/, 'dashboard.html'],
  [/^\/quiz\/[\w-]+$/, 'editor.html'],
  [/^\/leiten\/[\w-]+$/, 'host.html'],
  [/^\/r\/[^/]+$/, 'play.html'],
];
const HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data:; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
};

export function createApp(config) {
  const users = userStore(config.dataDir);
  const quizzes = quizService(collection(path.join(config.dataDir, 'quizzes')));
  const rounds = roundService({ store: collection(path.join(config.dataDir, 'rounds')), quizzes, config });
  const loginLimit = limiter(10, 10 * 60_000);
  const codeLimit = limiter(20, 10 * 60_000);

  // ---------- Hilfen je Anfrage
  const clientIp = (req) =>
    (config.trustProxy && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress;
  const isHttps = (req) =>
    config.publicUrl.startsWith('https:') || (config.trustProxy && req.headers['x-forwarded-proto'] === 'https');
  const baseUrl = (req) => config.publicUrl || `${isHttps(req) ? 'https' : 'http'}://${req.headers.host}`;

  function cookies(req) {
    const out = new Map();
    for (const part of String(req.headers.cookie || '').split(';')) {
      const i = part.indexOf('=');
      if (i > 0) out.set(part.slice(0, i).trim(), part.slice(i + 1).trim());
    }
    return out;
  }

  function setCookie(req, res, name, value, days) {
    const secure = isHttps(req) ? '; Secure' : '';
    res.setHeader('Set-Cookie', `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${days * 86_400}${secure}`);
  }

  function sameOrigin(req) {
    if (!req.headers.origin) return true;
    try {
      const { host } = new URL(req.headers.origin);
      return host === req.headers.host || (config.publicUrl !== '' && host === new URL(config.publicUrl).host);
    } catch {
      return false;
    }
  }

  const currentUser = (req) => users.check(cookies(req).get('login'));
  function requireUser(req) {
    const user = currentUser(req);
    if (!user) throw new UserError('Bitte melde dich an.', 401);
    return user;
  }

  function findRound(req, code) {
    const ip = clientIp(req);
    codeLimit.check(ip);
    try {
      return rounds.byCode(code);
    } catch (err) {
      codeLimit.fail(ip);
      throw err;
    }
  }
  const playerCookie = (req, round) => cookies(req).get(`p_${round.id}`);

  async function body(req) {
    if (!String(req.headers['content-type']).startsWith('application/json')) throw new UserError('JSON erwartet.', 415);
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > config.bodyLimit) throw new UserError('Das ist zu groß.', 413);
      chunks.push(chunk);
    }
    try {
      return JSON.parse(Buffer.concat(chunks).toString('utf8')) ?? {};
    } catch {
      throw new UserError('Ungültige Anfrage.');
    }
  }

  // ---------- API: [Methode, Pfad, Funktion]. Der Rückgabewert wird als JSON gesendet.
  const routes = [
    ['GET', /^\/api\/me$/, (req) => ({ user: currentUser(req) })],
    ['POST', /^\/api\/login$/, async (req, res) => {
      const { name, password } = await body(req);
      const ip = clientIp(req);
      loginLimit.check(ip);
      const user = String(name ?? '').trim().toLowerCase();
      if (!(await users.verify(user, String(password ?? '').slice(0, 200)))) {
        loginLimit.fail(ip);
        throw new UserError('Name oder Passwort stimmt nicht.', 401);
      }
      setCookie(req, res, 'login', users.issue(user, config.loginDays), config.loginDays);
      return { user };
    }],
    ['POST', /^\/api\/logout$/, (req, res) => (setCookie(req, res, 'login', '', 0), {})],

    ['GET', /^\/api\/quizzes$/, (req) => quizzes.list(requireUser(req))],
    ['POST', /^\/api\/quizzes$/, async (req) => quizzes.create(requireUser(req), await body(req))],
    ['GET', /^\/api\/quizzes\/([\w-]+)$/, (req, res, id) => quizzes.get(id, requireUser(req))],
    ['PUT', /^\/api\/quizzes\/([\w-]+)$/, async (req, res, id) => quizzes.update(id, requireUser(req), await body(req))],
    ['DELETE', /^\/api\/quizzes\/([\w-]+)$/, (req, res, id) => (quizzes.remove(id, requireUser(req)), {})],

    ['GET', /^\/api\/rounds$/, (req) => rounds.list(requireUser(req))],
    ['POST', /^\/api\/rounds$/, async (req) => {
      const user = requireUser(req);
      return { code: rounds.create(user, (await body(req)).quizId).code };
    }],
    ['POST', /^\/api\/rounds\/([\w-]+)\/restart$/, (req, res, id) => (rounds.restart(id, requireUser(req)), {})],
    ['DELETE', /^\/api\/rounds\/([\w-]+)$/, (req, res, id) => (rounds.remove(id, requireUser(req)), {})],
    ['GET', /^\/api\/rounds\/([\w-]+)\/invite$/, async (req, res, id) => {
      const url = `${baseUrl(req)}/r/${rounds.get(id, requireUser(req)).code}`;
      return { url, qr: await QRCode.toDataURL(url, { margin: 1, width: 480, color: { dark: '#10292e', light: '#ffffff' } }) };
    }],

    ['GET', /^\/api\/join\/([^/]+)$/, (req, res, code) => {
      const round = findRound(req, code);
      return { code: round.code, title: round.title, status: round.status, joined: Boolean(rounds.playerByToken(round, playerCookie(req, round))) };
    }],
    ['POST', /^\/api\/join\/([^/]+)$/, async (req, res, code) => {
      const round = findRound(req, code);
      const { name } = await body(req);
      if (!rounds.playerByToken(round, playerCookie(req, round))) {
        setCookie(req, res, `p_${round.id}`, rounds.join(round, name), config.loginDays);
      }
      return { code: round.code };
    }],
  ];

  function json(res, status, data) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
  }

  function serveFile(res, pathname) {
    const page = PAGES.find(([re]) => re.test(pathname))?.[1];
    const file = path.join(config.publicDir, page ?? path.normalize(pathname));
    const inside = file.startsWith(config.publicDir + path.sep);
    const type = TYPES[path.extname(file)];
    if (!inside || !type || !fs.existsSync(file)) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fs.readFileSync(path.join(config.publicDir, '404.html')));
      return;
    }
    res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-cache' });
    res.end(fs.readFileSync(file));
  }

  async function handle(req, res) {
    for (const [k, v] of Object.entries(HEADERS)) res.setHeader(k, v);
    try {
      let pathname;
      try {
        pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      } catch {
        throw new UserError('Ungültige Adresse.');
      }
      if (!pathname.startsWith('/api/')) {
        if (req.method !== 'GET' && req.method !== 'HEAD') throw new UserError('Nicht erlaubt.', 405);
        return serveFile(res, pathname);
      }
      if (req.method !== 'GET' && !sameOrigin(req)) throw new UserError('Nicht erlaubt.', 403);
      for (const [method, re, fn] of routes) {
        const match = method === req.method && re.exec(pathname);
        if (match) return json(res, 200, await fn(req, res, ...match.slice(1)));
      }
      throw new UserError('Nicht gefunden.', 404);
    } catch (err) {
      if (!(err instanceof UserError)) console.error(err);
      if (res.headersSent) return res.end();
      json(res, err instanceof UserError ? err.status : 500, {
        error: err instanceof UserError ? err.message : 'Da ist etwas schiefgelaufen.',
      });
    }
  }

  // ---------- WebSocket
  const server = http.createServer(handle);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {});
    const deny = (status) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
    try {
      const url = new URL(req.url, 'http://x');
      if (url.pathname !== '/ws' || !sameOrigin(req)) return deny('403 Forbidden');
      const round = findRound(req, url.searchParams.get('code'));
      let viewer;
      if (url.searchParams.get('as') === 'gm') {
        if (currentUser(req) !== round.owner) return deny('403 Forbidden');
        viewer = { role: 'gm', playerId: null };
      } else {
        const player = rounds.playerByToken(round, playerCookie(req, round));
        if (!player) return deny('403 Forbidden');
        viewer = { role: 'player', playerId: player.id };
      }
      wss.handleUpgrade(req, socket, head, (ws) => attach(ws, round, viewer));
    } catch {
      deny('404 Not Found');
    }
  });

  function attach(ws, round, viewer) {
    const conn = {
      ...viewer,
      send: (msg) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(msg)),
      close: (reason) => {
        conn.send({ type: 'gone', reason });
        ws.close();
      },
    };
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', () => {});
    ws.on('close', () => rounds.disconnect(round, conn));
    ws.on('message', (data) => {
      try {
        let action;
        try {
          action = JSON.parse(data);
        } catch {
          throw new UserError('Ungültige Nachricht.');
        }
        rounds.act(round, conn, action);
      } catch (err) {
        if (!(err instanceof UserError)) console.error(err);
        conn.send({ type: 'error', message: err instanceof UserError ? err.message : 'Da ist etwas schiefgelaufen.' });
      }
    });
    rounds.connect(round, conn);
  }

  // Tote Verbindungen (Handy gesperrt, Funkloch) erkennen.
  const ping = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      ws.ping();
    }
  }, config.pingMs);

  return {
    server,
    users,
    close() {
      clearInterval(ping);
      rounds.stop();
      for (const ws of wss.clients) ws.terminate();
      return new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); });
    },
  };
}
