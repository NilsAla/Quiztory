// HTTP-Routen, statische Dateien und WebSocket. Startet selbst nichts.
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import QRCode from 'qrcode';
import { WebSocketServer } from 'ws';
import { generatorService } from './ai/generator.js';
import { UserError } from './errors.js';
import { feedbackService } from './feedback.js';
import { limiter } from './limiter.js';
import { mediaStore } from './media.js';
import { quizService } from './quizzes.js';
import { cleanName } from './names.js';
import { resultService } from './results.js';
import { roundService } from './rounds.js';
import { songStore } from './songs.js';
import { collection } from './storage.js';
import { matchStep, newSecret, otpauth } from './totp.js';
import { MIN_PASSWORD, randomPassword, USERNAME, userStore } from './users.js';

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const PAGES = [
  [/^\/$/, 'index.html'],
  [/^\/quizze$/, 'dashboard.html'],
  [/^\/quiz\/[\w-]+$/, 'editor.html'],
  [/^\/ki$/, 'ai.html'],
  [/^\/einstellungen$/, 'settings.html'],
  [/^\/verwaltung$/, 'admin.html'],
  [/^\/rangliste$/, 'ranking.html'],
  [/^\/leiten\/[\w-]+$/, 'host.html'],
  [/^\/r\/[^/]+$/, 'play.html'],
  [/^\/probelauf\/[^/]+$/, 'play.html'],
];
const HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data:; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
};

export function createApp(config) {
  const users = userStore(config.dataDir);
  users.ensureAdmin();
  const media = mediaStore(config.dataDir);
  const songs = songStore(config.dataDir, { maxBytes: config.songLimit });
  const folders = ['quizzes', 'rounds'].map((f) => path.join(config.dataDir, f));
  const quizzes = quizService(collection(folders[0]), { media, songs });
  const results = resultService(collection(path.join(config.dataDir, 'results')), path.join(config.dataDir, 'players.json'));
  const rounds = roundService({ store: collection(folders[1]), quizzes, results, config });
  const feedback = feedbackService(collection(path.join(config.dataDir, 'feedback')));
  const generator = generatorService({ config: config.ai, users, quizzes, media });
  const cleanup = () => {
    for (const store of [media, songs]) {
      try { store.cleanup(folders); } catch (err) { console.error(`Aufräumen der Medien: ${err.message}`); }
    }
  };
  cleanup();
  const daily = setInterval(cleanup, 86_400_000);
  daily.unref();
  const loginLimit = limiter(10, 10 * 60_000);
  const codeLimit = limiter(20, 10 * 60_000);
  const feedbackLimit = limiter(10, 10 * 60_000);
  const mfaLimit = limiter(10, 10 * 60_000); // je Account, nicht je IP: Sechs Ziffern wären sonst zu erraten
  const mfaSetups = new Map(); // Account -> { secret, until }, solange die Einrichtung läuft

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
    res.appendHeader('Set-Cookie', `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${days * 86_400}${secure}`);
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

  function requireAdmin(req) {
    const user = requireUser(req);
    if (!users.isAdmin(user)) throw new UserError('Das dürfen nur Admins.', 403);
    if (!users.hasMfa(user)) throw new UserError('Richte erst die Zwei-Faktor-Anmeldung ein.', 403);
    return user;
  }
  async function checkPassword(req, user, password, message, status = 400) {
    const ip = clientIp(req);
    loginLimit.check(ip);
    if (await users.verify(user, String(password ?? '').slice(0, 200))) return;
    loginLimit.fail(ip);
    throw new UserError(message, status);
  }
  function checkCode(user, ok, status = 400) {
    mfaLimit.check(user);
    if (ok()) return;
    mfaLimit.fail(user);
    throw new UserError('Der Code stimmt nicht oder wurde schon benutzt. Nimm den nächsten aus der App.', status);
  }
  /** Den eigenen Account kann niemand löschen oder herabstufen. So bleibt immer ein Admin übrig. */
  function otherAccount(req, name) {
    const admin = requireAdmin(req);
    if (!users.has(name)) throw new UserError('Diesen Account gibt es nicht.', 404);
    if (name === admin) throw new UserError('Das geht nicht mit deinem eigenen Account.');
    return admin;
  }

  function findRound(req, code) {
    const ip = clientIp(req);
    codeLimit.check(ip);
    try {
      const round = rounds.byCode(code);
      if (round.trial && currentUser(req) !== round.owner) throw new UserError('Zu diesem Code gibt es keine Runde.', 404);
      return round;
    } catch (err) {
      codeLimit.fail(ip);
      throw err;
    }
  }
  /** Im Probelauf ist der Quizmaster selbst der einzige Spieler. Spielt er mit, erkennt ihn auch sein Login. */
  const playerOf = (req, round) => {
    if (round.trial) return round.players[0];
    return rounds.playerByToken(round, cookies(req).get(`p_${round.id}`))
      ?? (round.hostId && currentUser(req) === round.owner ? round.players.find((p) => p.id === round.hostId) : null) ?? null;
  };

  // Wiedererkennen von Spielern: eine zufällige Kennung und der letzte Name, sonst nichts.
  // Auf dem Server liegt nur der Hash der Kennung. Rechte gibt sie keine.
  const device = (token) => ({ token, id: createHash('sha256').update(token).digest('hex') });
  const newDevice = () => device(randomBytes(24).toString('base64url'));
  function deviceOf(req) {
    const token = cookies(req).get('player');
    return /^[\w-]{32}$/.test(token ?? '') ? device(token) : null;
  }
  function rememberPlayer(req, res, name, { token }) {
    setCookie(req, res, 'player', token, config.playerDays);
    setCookie(req, res, 'player_name', encodeURIComponent(name), config.playerDays);
  }
  function lastName(req) {
    try {
      return results.nameOf(deviceOf(req)?.id, decodeURIComponent(cookies(req).get('player_name') ?? '').slice(0, 20));
    } catch {
      return '';
    }
  }

  /** Wer lädt hier Medien einer Runde? Quizmaster mit ?gm, sonst Mitspieler. */
  function viewerOf(req, round) {
    if (new URL(req.url, 'http://x').searchParams.has('gm') && currentUser(req) === round.owner) return { role: 'gm' };
    const player = playerOf(req, round);
    return player && { role: 'player', playerId: player.id };
  }

  async function read(req, type, limit) {
    if (!String(req.headers['content-type']).startsWith(type)) throw new UserError('Falsches Format.', 415);
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > limit) throw new UserError('Das ist zu groß.', 413);
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }

  async function body(req) {
    const data = await read(req, 'application/json', config.bodyLimit);
    try {
      return JSON.parse(data.toString('utf8')) ?? {};
    } catch {
      throw new UserError('Ungültige Anfrage.');
    }
  }

  // ---------- API: [Methode, Pfad, Funktion]. Der Rückgabewert wird als JSON gesendet.
  const routes = [
    ['GET', /^\/api\/me$/, (req) => {
      const user = currentUser(req);
      const admin = Boolean(user) && users.isAdmin(user);
      const mfa = Boolean(user) && users.hasMfa(user);
      return { user, admin, mfa, ...(admin && mfa && { feedback: feedback.open() }), player: lastName(req), ranking: Boolean(user) || results.knows(deviceOf(req)?.id) };
    }],
    ['PUT', /^\/api\/password$/, async (req, res) => {
      const { current, next } = await body(req);
      const user = requireUser(req);
      await checkPassword(req, user, current, 'Dein jetziges Passwort stimmt nicht.');
      if (typeof next !== 'string' || next.length < MIN_PASSWORD || next.length > 200) throw new UserError(`Das neue Passwort braucht mindestens ${MIN_PASSWORD} Zeichen.`);
      await users.setPassword(user, next);
      setCookie(req, res, 'login', users.issue(user, config.loginDays), config.loginDays);
      return {};
    }],

    // Zwei-Faktor einrichten: erst der Schlüssel für die App, dann beweist ein Code, dass sie funktioniert.
    ['POST', /^\/api\/mfa\/setup$/, async (req) => {
      const { password, code } = await body(req);
      const user = requireUser(req);
      if (!users.isAdmin(user) && !users.hasMfa(user)) throw new UserError('Das ist nur für Admins.', 403);
      await checkPassword(req, user, password, 'Dein Passwort stimmt nicht.');
      if (users.hasMfa(user)) checkCode(user, () => users.useCode(user, code));
      const secret = newSecret();
      mfaSetups.set(user, { secret, until: Date.now() + 15 * 60_000 });
      const url = otpauth(user, secret);
      return { secret, url, qr: await QRCode.toDataURL(url, { margin: 1, width: 480, color: { dark: '#10292e', light: '#ffffff' } }) };
    }],
    ['POST', /^\/api\/mfa$/, async (req, res) => {
      const code = String((await body(req)).code ?? '').replace(/\s/g, '');
      const user = requireUser(req);
      const setup = mfaSetups.get(user);
      if (!setup || setup.until < Date.now()) throw new UserError('Das hat zu lange gedauert. Fang noch mal von vorne an.');
      let step;
      checkCode(user, () => { step = matchStep(setup.secret, code); return step !== null; });
      mfaSetups.delete(user);
      const recovery = users.enableMfa(user, setup.secret, step);
      setCookie(req, res, 'login', users.issue(user, config.loginDays), config.loginDays);
      return { recovery };
    }],

    ['GET', /^\/api\/admin$/, (req) => {
      const admin = requireAdmin(req);
      return {
        users: users.list().map((name) => ({ name, admin: users.isAdmin(name), mfa: users.hasMfa(name), me: name === admin, quizzes: quizzes.count(name) })),
        players: results.list(),
        feedback: feedback.list(),
      };
    }],
    ['GET', /^\/api\/admin\/feedback\/([\w-]+)$/, (req, res, id) => (requireAdmin(req), feedback.get(id))],
    ['PUT', /^\/api\/admin\/feedback\/([\w-]+)$/, async (req, res, id) => {
      const { done } = await body(req);
      requireAdmin(req);
      feedback.setDone(id, done === true);
      return {};
    }],
    ['DELETE', /^\/api\/admin\/feedback\/([\w-]+)$/, (req, res, id) => (requireAdmin(req), feedback.remove(id), {})],
    ['POST', /^\/api\/admin\/users$/, async (req) => {
      const raw = await body(req);
      requireAdmin(req);
      const name = String(raw.name ?? '').trim().toLowerCase();
      if (!USERNAME.test(name)) throw new UserError('Der Name braucht 2 bis 30 Zeichen: a bis z, Ziffern, - und _.');
      const password = randomPassword();
      if (!(await users.create(name, password, raw.admin === true))) throw new UserError('Diesen Namen gibt es schon.');
      return { name, password };
    }],
    ['PUT', /^\/api\/admin\/users\/([\w-]+)$/, async (req, res, name) => {
      const { admin } = await body(req);
      otherAccount(req, name);
      users.setAdmin(name, admin === true);
      return {};
    }],
    ['POST', /^\/api\/admin\/users\/([\w-]+)\/password$/, async (req, res, name) => {
      otherAccount(req, name);
      const password = randomPassword();
      await users.setPassword(name, password);
      return { name, password };
    }],
    ['DELETE', /^\/api\/admin\/users\/([\w-]+)$/, (req, res, name) => {
      const admin = otherAccount(req, name);
      users.remove(name);
      mfaSetups.delete(name);
      quizzes.transfer(name, admin);
      rounds.transfer(name, admin);
      return {};
    }],
    ['POST', /^\/api\/admin\/players\/(\w+)\/merge$/, async (req, res, id) => {
      const { into } = await body(req);
      requireAdmin(req);
      results.merge(id, into);
      return {};
    }],
    ['POST', /^\/api\/admin\/players\/(\w+)\/split$/, (req, res, id) => (requireAdmin(req), results.split(id), {})],
    ['DELETE', /^\/api\/admin\/players\/(\w+)$/, (req, res, id) => (requireAdmin(req), results.forget(id), {})],

    // Namen darf jeder Quizmaster ändern, Spieler nur ihren eigenen. Zusammenlegen und Löschen bleibt bei Admins.
    ['GET', /^\/api\/players$/, (req) => (requireUser(req), results.list())],
    ['PUT', /^\/api\/players\/(\w+)$/, async (req, res, id) => {
      const { name } = await body(req);
      if (!currentUser(req) && !results.owns(deviceOf(req)?.id, id)) throw new UserError('Du kannst nur deinen eigenen Namen ändern.', 403);
      results.rename(id, name);
      return {};
    }],
    /** Der eigene Name, mit code auch in der laufenden Runde. */
    ['PUT', /^\/api\/player$/, async (req, res) => {
      const raw = await body(req);
      const name = cleanName(raw.name);
      const round = raw.code ? findRound(req, raw.code) : null;
      const player = round && playerOf(req, round);
      if (round && !player) throw new UserError('Du bist nicht in dieser Runde.', 403);
      if (player) rounds.checkName(round, player, name);
      const id = player ? player.device : deviceOf(req)?.id;
      if (!player && (!id || !lastName(req))) throw new UserError('Spiel erst mal eine Runde mit.', 403);
      if (id) results.renameOwn(id, player ? player.name : lastName(req), name);
      if (player) rounds.rename(round, player, name);
      setCookie(req, res, 'player_name', encodeURIComponent(name), config.playerDays);
      return { name };
    }],

    ['GET', /^\/api\/ranking$/, (req) => {
      const me = deviceOf(req)?.id;
      if (!currentUser(req) && !results.knows(me)) throw new UserError('Die siehst du, sobald du eine Runde zu Ende gespielt hast.', 403);
      return results.ranking(me);
    }],
    ['POST', /^\/api\/login$/, async (req, res) => {
      const { name, password, code } = await body(req);
      const user = String(name ?? '').trim().toLowerCase();
      await checkPassword(req, user, password, 'Name oder Passwort stimmt nicht.', 401);
      if (users.hasMfa(user)) {
        if (!code) return { mfa: true }; // Passwort stimmt, angemeldet ist man damit noch nicht
        checkCode(user, () => users.useCode(user, code), 401);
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

    ['GET', /^\/api\/ai$/, (req) => generator.settings(requireUser(req))],
    ['PUT', /^\/api\/ai$/, async (req) => generator.configure(requireUser(req), await body(req))],
    ['DELETE', /^\/api\/ai$/, (req) => (generator.forget(requireUser(req)), {})],
    ['POST', /^\/api\/ai\/jobs$/, async (req) => generator.start(requireUser(req), await body(req))],
    ['POST', /^\/api\/ai\/images$/, async (req) => generator.paint(requireUser(req), await body(req))],
    ['GET', /^\/api\/ai\/jobs\/([\w-]+)$/, (req, res, id) => generator.status(id, requireUser(req))],

    ['POST', /^\/api\/images$/, async (req) => {
      const user = requireUser(req);
      const { id, width, height } = await media.add(user, await read(req, 'image/', config.imageLimit));
      return { id, width, height };
    }],
    ['GET', /^\/api\/images\/([\w-]+)$/, async (req, res, id) => {
      const user = requireUser(req);
      const image = media.info(id);
      if (!image || (image.owner !== user && !quizzes.shares(user, id))) throw new UserError('Dieses Bild gibt es nicht.', 404);
      return webp(res, await media.render(image, 'none', 0, 1));
    }],
    ['POST', /^\/api\/songs\/([\w-]{1,40})\/(\d{1,3})$/, async (req, res, upload, part) => {
      const user = requireUser(req);
      songs.addPart(user, upload, Number(part), await read(req, 'application/octet-stream', config.partLimit));
      return {};
    }],
    ['POST', /^\/api\/songs\/([\w-]{1,40})$/, async (req, res, upload) => {
      const user = requireUser(req);
      const { id, name, durationMs } = songs.finish(user, upload, (await body(req)).name);
      return { id, name, durationMs };
    }],
    ['GET', /^\/api\/songs\/([\w-]+)$/, async (req, res, id) => {
      const user = requireUser(req);
      const song = songs.info(id);
      if (!song || (song.owner !== user && !quizzes.shares(user, id))) throw new UserError('Diesen Song gibt es nicht.', 404);
      return mp3(req, res, await songs.read(id));
    }],
    ['GET', /^\/api\/play\/([^/]+)\/song\/(\d+)\/(\d+)$/, async (req, res, code, index, count) => {
      const round = findRound(req, code);
      const viewer = viewerOf(req, round);
      const found = viewer && rounds.song(round, viewer, Number(index), Number(count));
      if (!found) throw new UserError('Dieser Ausschnitt läuft gerade nicht.', 404);
      return mp3(req, res, await songs.cut(found.id, found.from, found.to));
    }],
    ['GET', /^\/api\/play\/([^/]+)\/image\/(\d+)\/(\d+)$/, async (req, res, code, index, stage) => {
      const round = findRound(req, code);
      const viewer = viewerOf(req, round);
      const found = viewer && rounds.image(round, viewer, Number(index), Number(stage));
      if (!found) throw new UserError('Dieses Bild gibt es nicht.', 404);
      return webp(res, await media.render(found.image, found.effect, found.stage, found.stages));
    }],

    ['GET', /^\/api\/rounds$/, (req) => rounds.list(requireUser(req))],
    ['GET', /^\/api\/rounds\/active$/, (req) => rounds.active(requireUser(req)).map(({ round, info }) => {
      const joined = Boolean(playerOf(req, round));
      // Den Code gibt es nur, wenn man damit auch etwas anfangen kann.
      const open = joined || (round.status === 'lobby' && info.players < info.maxPlayers);
      return { ...info, joined, ...(open && { code: round.code }) };
    })],
    ['POST', /^\/api\/rounds$/, async (req) => {
      const user = requireUser(req);
      return { code: rounds.create(user, (await body(req)).quizId).code };
    }],
    ['POST', /^\/api\/trials$/, async (req) => {
      const user = requireUser(req);
      return { code: rounds.tryOut(user, (await body(req)).quizId).code };
    }],
    ['POST', /^\/api\/rounds\/([\w-]+)\/restart$/, (req, res, id) => (rounds.restart(id, requireUser(req)), {})],
    ['DELETE', /^\/api\/rounds\/([\w-]+)$/, (req, res, id) => (rounds.remove(id, requireUser(req)), {})],
    // Der Quizmaster spielt in seiner eigenen Runde mit, oder doch nicht.
    ['POST', /^\/api\/rounds\/([\w-]+)\/seat$/, (req, res, id) => {
      const user = requireUser(req);
      const round = rounds.get(id, user);
      if (round.hostId) return {};
      let player = playerOf(req, round);
      if (!player) {
        const known = deviceOf(req) ?? newDevice();
        const joined = rounds.join(round, rounds.freeName(round, lastName(req) || user.slice(0, 20)), known.id);
        setCookie(req, res, `p_${round.id}`, joined.token, config.loginDays);
        rememberPlayer(req, res, joined.name, known);
        player = rounds.playerByToken(round, joined.token);
      }
      rounds.seat(round, player.id);
      return {};
    }],
    ['DELETE', /^\/api\/rounds\/([\w-]+)\/seat$/, (req, res, id) => (rounds.unseat(rounds.get(id, requireUser(req))), {})],
    ['GET', /^\/api\/rounds\/([\w-]+)\/invite$/, async (req, res, id) => {
      const url = `${baseUrl(req)}/r/${rounds.get(id, requireUser(req)).code}`;
      return { url, qr: await QRCode.toDataURL(url, { margin: 1, width: 480, color: { dark: '#10292e', light: '#ffffff' } }) };
    }],

    // Hilfe-Knopf im Spiel. Schreiben darf nur, wer in der Runde ist oder sie leitet.
    ['POST', /^\/api\/feedback$/, async (req) => {
      const raw = await body(req);
      const round = findRound(req, raw.code);
      const gm = raw.gm === true && currentUser(req) === round.owner;
      const player = !gm && playerOf(req, round);
      if (!gm && !player) throw new UserError('Du bist nicht in dieser Runde.', 403);
      const ip = clientIp(req);
      feedbackLimit.check(ip);
      feedback.add(raw, {
        from: gm || round.trial ? { role: 'Quizmaster', name: round.owner } : { role: 'Spieler', name: player.name },
        agent: req.headers['user-agent'], snapshot: rounds.snapshot(round),
      });
      feedbackLimit.fail(ip); // zählt hier jede Rückmeldung, nicht nur Fehlversuche
      return {};
    }],

    ['GET', /^\/api\/join\/([^/]+)$/, (req, res, code) => {
      const round = findRound(req, code);
      const player = playerOf(req, round);
      if (player && !player.device && !round.trial) {
        const known = deviceOf(req) ?? newDevice();
        rounds.remember(round, player, known.id);
        rememberPlayer(req, res, player.name, known);
      }
      return { code: round.code, title: round.title, status: round.status, joined: Boolean(player), name: lastName(req) || (currentUser(req) ?? '').slice(0, 20) };
    }],
    ['POST', /^\/api\/join\/([^/]+)$/, async (req, res, code) => {
      const round = findRound(req, code);
      const { name } = await body(req);
      if (!playerOf(req, round)) {
        const known = deviceOf(req) ?? newDevice();
        const joined = rounds.join(round, name, known.id);
        setCookie(req, res, `p_${round.id}`, joined.token, config.loginDays);
        rememberPlayer(req, res, joined.name, known);
      }
      return { code: round.code };
    }],
  ];

  function webp(res, data) {
    res.writeHead(200, { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=3600' });
    res.end(data);
  }

  /** Safari spielt Ton nur ab, wenn der Server auch Teilstücke (Range) liefert. */
  function mp3(req, res, data) {
    const head = { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'private, no-store', 'Accept-Ranges': 'bytes' };
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
    const start = range ? Number(range[1]) : 0;
    if (!range || start >= data.length) {
      res.writeHead(200, { ...head, 'Content-Length': data.length });
      return void res.end(data);
    }
    const end = Math.min(data.length - 1, range[2] ? Number(range[2]) : Infinity);
    const part = data.subarray(start, end + 1);
    res.writeHead(206, { ...head, 'Content-Length': part.length, 'Content-Range': `bytes ${start}-${end}/${data.length}` });
    res.end(part);
  }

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
    res.writeHead(200, { 'Content-Type': type.startsWith('text/') ? `${type}; charset=utf-8` : type, 'Cache-Control': type.startsWith('font/') ? 'public, max-age=2592000' : 'no-cache' });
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
        if (!match) continue;
        const result = await fn(req, res, ...match.slice(1));
        if (!res.writableEnded) json(res, 200, result);
        return;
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
        const player = playerOf(req, round);
        if (!player) return deny('403 Forbidden');
        viewer = { role: 'player', playerId: player.id, owner: currentUser(req) === round.owner };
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
    async close() {
      clearInterval(ping);
      clearInterval(daily);
      generator.stop();
      rounds.stop();
      for (const ws of wss.clients) ws.terminate();
      await new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); });
      await media.stop();
    },
  };
}
