// Testet den echten Server über HTTP und WebSocket mit einem Wegwerf-Ordner.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import WebSocket from 'ws';
import { config } from '../server/config.js';
import { createApp } from '../server/app.js';
import { cutMp3, parseMp3 } from '../server/mp3.js';
import { resultService } from '../server/results.js';
import { leaderboard } from '../server/rounds.js';
import { codeAt, matchStep, stepAt } from '../server/totp.js';

const secret = (n) => `test-${n}-passwort`;
const question = (input, extra = {}) => ({
  content: { kind: 'options', text: 'Frage?', options: ['A', 'B', 'C'], correct: 1 },
  settings: { input, points: 100, ...extra },
});

async function setup(t, extra = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quiztory-'));
  const ctx = { dataDir };
  ctx.boot = async () => {
    ctx.app = createApp({ ...config, ...extra, dataDir, publicUrl: '', trustProxy: false });
    await new Promise((r) => ctx.app.server.listen(0, '127.0.0.1', r));
    ctx.host = `127.0.0.1:${ctx.app.server.address().port}`;
  };
  await ctx.boot();
  await ctx.app.users.setPassword('nils', secret('nils'));
  await ctx.app.users.setPassword('eva', secret('eva'));
  t.after(async () => { await ctx.app.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  return ctx;
}

/** Richtet für einen angemeldeten Admin die Zwei-Faktor-Anmeldung ein. */
async function enroll(b, password, code) {
  const { secret } = (await b.req('POST', '/api/mfa/setup', { password, code })).body;
  const done = await b.req('POST', '/api/mfa', { code: codeAt(secret, stepAt()) });
  assert.equal(done.status, 200);
  return { secret, recovery: done.body.recovery };
}

function browser(ctx) {
  const jar = new Map();
  const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  return {
    async req(method, url, data, headers = {}) {
      const res = await fetch(`http://${ctx.host}${url}`, {
        method, headers: { cookie: cookie(), ...(data !== undefined && { 'content-type': Buffer.isBuffer(data) ? 'image/png' : 'application/json' }), ...headers },
        body: data === undefined || Buffer.isBuffer(data) ? data : JSON.stringify(data),
      });
      for (const c of res.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); jar.set(k, v); }
      const buffer = Buffer.from(await res.arrayBuffer());
      let body = null;
      try { body = JSON.parse(buffer); } catch { /* Bild oder HTML */ }
      return { status: res.status, body, buffer };
    },
    async socket(code, gm = false, headers = {}) {
      const ws = new WebSocket(`ws://${ctx.host}/ws?code=${code}${gm ? '&as=gm' : ''}`, { headers: { cookie: cookie(), ...headers } });
      const s = { state: null, errors: [], live: [], gone: null, raw: '' };
      const waiters = new Set();
      ws.on('message', (d) => {
        const m = JSON.parse(d);
        if (m.type === 'state') { s.state = m.state; s.raw = String(d); }
        if (m.type === 'error') s.errors.push(m.message);
        if (m.type === 'live') s.live.push(m);
        if (m.type === 'gone') s.gone = m.reason;
        for (const w of waiters) w();
      });
      s.send = (type, data = {}) => ws.send(JSON.stringify({ type, ...data }));
      s.close = () => ws.close();
      s.until = (fn, ms = 6000) => new Promise((resolve, reject) => {
        const timer = setTimeout(() => { waiters.delete(check); reject(new Error(`Zeitüberschreitung: ${fn}`)); }, ms);
        const check = () => { if (fn(s)) { clearTimeout(timer); waiters.delete(check); resolve(s); } };
        waiters.add(check); check();
      });
      await new Promise((resolve, reject) => { ws.on('open', resolve); ws.on('error', reject); });
      return s;
    },
  };
}

async function hostRound(ctx, questions) {
  const gm = browser(ctx);
  assert.equal((await gm.req('POST', '/api/login', { name: 'Nils', password: secret('nils') })).status, 200);
  const quiz = await gm.req('POST', '/api/quizzes', { title: 'Test', content: { questions } });
  assert.equal(quiz.status, 200);
  const { body } = await gm.req('POST', '/api/rounds', { quizId: quiz.body.id });
  return { gm, quiz: quiz.body, code: body.code };
}
async function joinAs(ctx, code, name) {
  const b = browser(ctx);
  const res = await b.req('POST', `/api/join/${code}`, { name });
  return { b, res, ws: res.status === 200 ? await b.socket(code) : null };
}

test('Ganzer Ablauf mit Buzzer, Timer, Reihum und Gleichstand', async (t) => {
  const ctx = await setup(t);
  const { gm, code } = await hostRound(ctx, [question('buzzer'), question('turns')]);
  const host = await gm.socket(code, true);
  const a = (await joinAs(ctx, code, 'Anna')).ws;
  const b = (await joinAs(ctx, code, 'Ben')).ws;
  await host.until((s) => s.state?.players.length === 2 && s.state.players.every((p) => p.online));
  host.send('start');
  await a.until((s) => s.state?.game?.phase === 'intro');
  assert.ok(!a.raw.includes('"options":['));
  host.send('open', { index: 0 });
  await a.until((s) => s.state.game.phase === 'question');
  assert.equal(a.state.game.solution, null);
  assert.ok(!a.raw.includes('tokenHash') && !a.raw.includes('"correct"'));

  a.send('buzz');
  await b.until((s) => s.state.game?.buzz);
  assert.ok(b.state.game.buzz.remainingMs > 2500);
  b.send('buzz');
  await b.until((s) => s.errors.length === 1);
  const started = Date.now();
  await b.until((s) => !s.state.game.buzz); // läuft wirklich ab
  assert.ok(Date.now() - started > 2500 && Date.now() - started < 4500);
  assert.equal(b.state.game.attempts[0].reason, 'timeout');
  b.send('buzz');
  await b.until((s) => s.state.game?.buzz);
  b.send('answer', { value: 1 });
  await host.until((s) => s.state.game.phase === 'reveal');
  host.send('next', { index: 0 });
  await a.until((s) => s.state.game?.turn);
  host.send('open', { index: 1 });
  await a.until((s) => s.state.game.phase === 'question');
  a.send('answer', { value: 1 });
  await host.until((s) => s.state.game.phase === 'reveal');
  host.send('next', { index: 1 });
  await a.until((s) => s.state.status === 'finished');
  assert.deepEqual(a.state.leaderboard.map((r) => [r.score, r.rank]), [[100, 1], [100, 1]]);
});

test('Gesamtrangliste: erkennt Browser wieder, zählt Runden zusammen, verrät keine Kennungen', async (t) => {
  const ctx = await setup(t);
  const { gm, quiz, code } = await hostRound(ctx, [question('all')]);
  const anna = browser(ctx); const ben = browser(ctx); const fremd = browser(ctx);
  const me = async (b) => (await b.req('GET', '/api/me')).body;
  const play = async (code, entries) => { // [Browser, Name, Antwort]
    const host = await gm.socket(code, true);
    const sockets = [];
    for (const [b, name] of entries) {
      assert.equal((await b.req('POST', `/api/join/${code}`, { name })).status, 200);
      sockets.push(await b.socket(code));
    }
    host.send('start'); await host.until((s) => s.state.status === 'running');
    host.send('open', { index: 0 }); await host.until((s) => s.state.game.phase === 'question');
    entries.forEach(([, , value], i) => sockets[i].send('answer', { value }));
    await host.until((s) => s.state.game.answers.length === entries.length);
    host.send('close'); await host.until((s) => s.state.game.phase === 'reveal');
    host.send('next', { index: 0 }); await host.until((s) => s.state.status === 'finished');
    for (const s of [host, ...sockets]) { assert.ok(!s.raw.includes('device')); s.close(); }
  };
  const again = async () => (await gm.req('POST', '/api/rounds', { quizId: quiz.id })).body.code;

  assert.deepEqual(await me(anna), { user: null, admin: false, mfa: false, player: '', ranking: false });
  await play(await again(), [[anna, 'Anna', 1]]); // allein zählt nicht
  assert.deepEqual((await gm.req('GET', '/api/ranking')).body, []);
  assert.equal((await anna.req('GET', '/api/ranking')).status, 403);

  await play(code, [[anna, 'Änna Größe', 1], [ben, 'Ben', 0]]);
  assert.deepEqual(await me(anna), { user: null, admin: false, mfa: false, player: 'Änna Größe', ranking: true });
  const next = await again();
  assert.equal((await anna.req('GET', `/api/join/${next}`)).body.name, 'Änna Größe');
  await play(next, [[anna, 'änna größe', 1], [ben, 'Ben', 1]]);
  await play(await again(), [[anna, 'Cem', 0], [fremd, 'Ben', 1]]); // geteiltes Handy, gleicher Name woanders

  const round = (await gm.req('GET', '/api/rounds')).body.find((r) => r.code === code);
  await gm.req('DELETE', `/api/rounds/${round.id}`); // Ergebnisse bleiben
  await ctx.app.close(); await ctx.boot();
  const res = await anna.req('GET', '/api/ranking');
  assert.deepEqual(res.body.map((r) => [r.rank, r.name, r.score, r.wins, r.rounds, r.me]), [
    [1, 'änna größe', 200, 2, 2, true], [2, 'Ben', 100, 1, 2, false], [2, 'Ben', 100, 1, 1, false], [4, 'Cem', 0, 0, 1, true],
  ]);
  assert.ok(!String(res.buffer).includes('device'));
  assert.equal((await browser(ctx).req('GET', '/api/ranking')).status, 403);
});

test('Verwaltung: nur Admins, Accounts anlegen, Rechte ändern, löschen', async (t) => {
  const ctx = await setup(t);
  const { gm: nils } = await hostRound(ctx, [question('all')]);
  const eva = browser(ctx); const tom = browser(ctx);
  const login = async (b, name, password) => (await b.req('POST', '/api/login', { name, password })).status;
  await login(eva, 'eva', secret('eva'));
  assert.equal((await nils.req('GET', '/api/me')).body.admin, true); // der erste Account
  assert.match((await nils.req('GET', '/api/admin')).body.error, /Zwei-Faktor/); // erst einrichten
  await enroll(nils, secret('nils'));
  assert.equal((await eva.req('GET', '/api/me')).body.admin, false);
  const all = [['GET', ''], ['POST', '/users', { name: 'x1' }], ['PUT', '/users/nils', {}], ['POST', '/users/nils/password', {}], ['DELETE', '/users/nils'],
    ['POST', '/players/abc/merge', {}], ['POST', '/players/abc/split', {}], ['DELETE', '/players/abc'],
    ['GET', '/feedback/abc'], ['PUT', '/feedback/abc', {}], ['DELETE', '/feedback/abc']];
  for (const [method, url, data] of all) {
    assert.equal((await eva.req(method, `/api/admin${url}`, data)).status, 403, `${method} ${url}`);
    assert.equal((await browser(ctx).req(method, `/api/admin${url}`, data)).status, 401, `${method} ${url}`);
  }

  for (const name of ['', 'a', 'Mit Leer', '../x']) assert.equal((await nils.req('POST', '/api/admin/users', { name })).status, 400);
  assert.equal((await nils.req('POST', '/api/admin/users', { name: 'EVA' })).status, 400);
  const made = (await nils.req('POST', '/api/admin/users', { name: 'Tom', admin: true })).body;
  assert.equal(await login(tom, 'tom', made.password), 200);
  assert.equal((await tom.req('GET', '/api/me')).body.admin, true);
  const list = await nils.req('GET', '/api/admin');
  assert.deepEqual(list.body.users.map((u) => [u.name, u.admin, u.me, u.quizzes]), [['nils', true, true, 1], ['eva', false, false, 0], ['tom', true, false, 0]]);
  assert.ok(!String(list.buffer).includes('password'));

  for (const [method, url] of [['DELETE', ''], ['PUT', ''], ['POST', '/password']]) {
    assert.equal((await nils.req(method, `/api/admin/users/nils${url}`, method === 'DELETE' ? undefined : {})).status, 400);
  }
  await nils.req('PUT', '/api/admin/users/tom', { admin: false });
  assert.equal((await tom.req('GET', '/api/admin')).status, 403);

  // Eigenes Passwort: altes nötig, man bleibt angemeldet, andere Geräte nicht
  const other = browser(ctx); await login(other, 'tom', made.password);
  assert.equal((await tom.req('PUT', '/api/password', { current: 'falsch', next: secret('tom') })).status, 400);
  assert.equal((await tom.req('PUT', '/api/password', { current: made.password, next: 'kurz' })).status, 400);
  assert.equal((await tom.req('PUT', '/api/password', { current: made.password, next: secret('tom') })).status, 200);
  assert.equal((await tom.req('GET', '/api/me')).body.user, 'tom');
  assert.equal((await other.req('GET', '/api/me')).body.user, null);
  const reset = (await nils.req('POST', '/api/admin/users/tom/password', {})).body;
  assert.equal((await tom.req('GET', '/api/me')).body.user, null);
  assert.equal(await login(tom, 'tom', reset.password), 200);

  // Löschen: Quizze und Runden gehen an den Admin, die Leitung fliegt raus
  const quiz = (await tom.req('POST', '/api/quizzes', { title: 'Von Tom', content: { questions: [question('all')] } })).body;
  const { code } = (await tom.req('POST', '/api/rounds', { quizId: quiz.id })).body;
  const host = await tom.socket(code, true);
  assert.equal((await nils.req('DELETE', '/api/admin/users/tom')).status, 200);
  await host.until((s) => s.gone === 'removed');
  assert.equal((await tom.req('GET', '/api/me')).body.user, null);
  assert.equal(await login(tom, 'tom', reset.password), 401);
  assert.equal((await nils.req('GET', `/api/quizzes/${quiz.id}`)).body.mine, true);
  assert.ok((await nils.req('GET', '/api/rounds')).body.some((r) => r.code === code));
});

test('Zwei-Faktor: einrichten, anmelden, Codes gelten einmal, Ersatzcodes, neu einrichten', async (t) => {
  // Prüfwerte aus RFC 6238 (dort achtstellig, hier die letzten sechs Ziffern)
  const rfc = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  for (const [time, code] of [[59, '287082'], [1111111109, '081804'], [1234567890, '005924'], [20000000000, '353130']]) assert.equal(codeAt(rfc, stepAt(time * 1000)), code);
  assert.equal(matchStep(rfc, '287082', 0, 59_000), 1);
  assert.equal(matchStep(rfc, '287082', 0, 89_000), 1); // eine halbe Minute zu spät geht noch
  assert.equal(matchStep(rfc, '287082', 0, 120_000), null);
  assert.equal(matchStep(rfc, '287082', 1, 59_000), null); // schon benutzt

  const ctx = await setup(t);
  const nils = browser(ctx); const old = browser(ctx); const eva = browser(ctx); const fresh = browser(ctx);
  const login = (b, code, name = 'nils') => b.req('POST', '/api/login', { name, password: secret(name), code });
  const user = async (b) => (await b.req('GET', '/api/me')).body.user;
  await login(nils); await login(old); await login(eva, undefined, 'eva');
  assert.equal((await eva.req('POST', '/api/mfa/setup', { password: secret('eva') })).status, 403);
  assert.equal((await browser(ctx).req('POST', '/api/mfa/setup', {})).status, 401);
  assert.equal((await nils.req('POST', '/api/mfa', { code: '123456' })).status, 400); // nichts angefangen
  assert.equal((await nils.req('POST', '/api/mfa/setup', { password: 'falsch' })).status, 400);

  // Ohne richtigen Code wird nichts eingeschaltet
  const begun = (await nils.req('POST', '/api/mfa/setup', { password: secret('nils') })).body;
  assert.match(begun.url, /^otpauth:\/\/totp\/Quiztory:nils\?secret=[A-Z2-7]{32}&/); assert.match(begun.qr, /^data:image\/png/);
  const wrong = ['000000', '111111', '222222', '333333'].find((c) => matchStep(begun.secret, c) === null);
  assert.equal((await nils.req('POST', '/api/mfa', { code: wrong })).status, 400);
  assert.equal((await nils.req('GET', '/api/me')).body.mfa, false);

  const { secret: key, recovery } = await enroll(nils, secret('nils'));
  assert.equal(recovery.length, 8);
  assert.equal((await nils.req('GET', '/api/admin')).body.users.find((u) => u.me).mfa, true);
  assert.equal(await user(old), null); // andere Geräte sind abgemeldet
  assert.equal(await user(eva), 'eva');
  const file = fs.readFileSync(path.join(ctx.dataDir, 'users.json'), 'utf8');
  for (const s of [key, ...recovery]) assert.ok(!file.includes(s));

  // Passwort allein reicht nicht, ein benutzter Code auch nicht
  const half = await login(fresh);
  assert.deepEqual([half.status, half.body], [200, { mfa: true }]);
  assert.equal(await user(fresh), null);
  assert.equal((await login(fresh, codeAt(key, stepAt() - 1))).status, 401);
  assert.equal((await fresh.req('POST', '/api/login', { name: 'nils', password: 'falsch', code: recovery[0] })).status, 401);
  assert.equal((await login(fresh, codeAt(key, stepAt() + 1))).status, 200);
  assert.equal(await user(fresh), 'nils');
  assert.equal((await login(browser(ctx), codeAt(key, stepAt() + 1))).status, 401);
  assert.equal((await login(browser(ctx), ` ${recovery[0].toUpperCase()} `)).status, 200);
  assert.equal((await login(browser(ctx), recovery[0])).status, 401);

  // Neues Handy: braucht Passwort und Code, danach gilt nur noch das neue
  assert.equal((await nils.req('POST', '/api/mfa/setup', { password: secret('nils') })).status, 400);
  const next = await enroll(nils, secret('nils'), recovery[1]);
  assert.equal((await login(browser(ctx), recovery[2])).status, 401);
  assert.equal((await login(browser(ctx), next.recovery[0])).status, 200);
  await ctx.app.close(); await ctx.boot();
  assert.equal(await user(nils), 'nils');

  // Notausgang auf dem Server
  assert.equal(ctx.app.users.disableMfa('nils'), true);
  assert.equal((await login(fresh)).body.user, 'nils');
  assert.equal((await fresh.req('GET', '/api/admin')).status, 403);
});

test('Zwei-Faktor: Codes raten wird je Account gebremst', async (t) => {
  const ctx = await setup(t);
  const nils = browser(ctx);
  await nils.req('POST', '/api/login', { name: 'nils', password: secret('nils') });
  const { recovery } = await enroll(nils, secret('nils'));
  const guess = (code) => browser(ctx).req('POST', '/api/login', { name: 'nils', password: secret('nils'), code });
  for (let i = 0; i < 10; i++) assert.equal((await guess('falsch')).status, 401);
  assert.equal((await guess(recovery[0])).status, 429);
  assert.equal((await nils.req('GET', '/api/admin')).status, 200); // wer angemeldet ist, bleibt es
});

test('Verwaltung: ohne Rollen von früher wird der erste Account Admin', async (t) => {
  const ctx = await setup(t);
  const file = path.join(ctx.dataDir, 'users.json');
  const old = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const u of Object.values(old)) delete u.admin;
  fs.writeFileSync(file, JSON.stringify(old));
  await ctx.app.close(); await ctx.boot();
  assert.deepEqual([ctx.app.users.isAdmin('nils'), ctx.app.users.isAdmin('eva')], [true, false]);
});

test('Verwaltung: Spieler umbenennen, zusammenlegen, trennen und löschen', () => {
  const saved = new Map(); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quiztory-'));
  const store = { all: () => [...saved.values()], save: (r) => saved.set(r.id, r), remove: (id) => saved.delete(id) };
  const service = resultService(store, path.join(dir, 'players.json'));
  const play = (...players) => service.record({ title: 'Q', owner: 'nils', players: players.map(([id, name]) => ({ id, name, device: id })), game: { scores: Object.fromEntries(players.map(([id, , score]) => [id, score])) } });
  const list = () => service.list().map((p) => [p.name, p.score, p.wins, p.rounds, p.entries]);
  const id = (name) => service.list().find((p) => p.name === name).id;
  play(['alt', 'Anna', 100], ['ben', 'Ben', 50]);
  play(['neu', 'Anni', 30], ['ben', 'Ben', 50]);

  assert.throws(() => service.merge(id('Anna'), id('Anna')), /verschiedene/);
  assert.throws(() => service.merge(id('Anna'), 'gibtsnicht'), /nicht mehr/);
  service.merge(id('Anni'), id('Anna'));
  assert.deepEqual(list(), [['Anna', 130, 1, 2, 2], ['Ben', 100, 1, 2, 1]]);
  play(['neu', 'Anni', 20], ['ben', 'Ben', 0]); // zählt auch künftig dazu
  assert.deepEqual(list()[0], ['Anna', 150, 2, 3, 2]);
  assert.deepEqual(service.ranking('neu').map((r) => [r.name, r.me]), [['Anna', true], ['Ben', false]]);
  assert.ok(!JSON.stringify(service.ranking('neu')).includes('ben"')); // keine Kennungen

  assert.throws(() => service.rename(id('Anna'), ' '), /Zeichen/);
  service.rename(id('Anna'), 'Anna K.');
  assert.equal(list()[0][0], 'Anna K.');
  service.split(id('Anna K.'));
  assert.deepEqual(list().map((r) => r.slice(0, 2)), [['Anna K.', 100], ['Ben', 100], ['Anni', 50]]);

  service.merge(id('Anni'), id('Anna K.'));
  service.forget(id('Anna K.'));
  assert.deepEqual(list(), [['Ben', 100, 1, 3, 1]]);
  assert.ok(!/ann/i.test(JSON.stringify([...saved.values()]) + fs.readFileSync(path.join(dir, 'players.json'), 'utf8')));
  play(['neu', 'Anni', 5], ['ben', 'Ben', 0]);
  assert.equal(service.list().length, 2); // fängt wieder bei null an
  fs.rmSync(dir, { recursive: true });
});

test('Spieler umbenennen: eigener Name, durch Quizmaster, Punkte bleiben', async (t) => {
  const ctx = await setup(t);
  const { gm, quiz, code } = await hostRound(ctx, [question('all')]);
  const again = async () => (await gm.req('POST', '/api/rounds', { quizId: quiz.id })).body.code;
  const b = { anna: browser(ctx), ben: browser(ctx) };
  const put = (who, url, data) => who.req('PUT', url, data);
  const board = async () => (await gm.req('GET', '/api/players')).body.map((p) => [p.name, p.score, p.rounds]);
  const play = async (round, names, midway = async () => {}) => {
    const host = await gm.socket(round, true); const sockets = [];
    for (const [who, name] of Object.entries(names)) { await b[who].req('POST', `/api/join/${round}`, { name }); sockets.push(await b[who].socket(round)); }
    host.send('start'); host.send('open', { index: 0 }); await host.until((s) => s.state.game?.phase === 'question');
    sockets.forEach((s, i) => s.send('answer', { value: i === 0 ? 1 : 0 })); await host.until((s) => s.state.game.allAnswered);
    await midway(host);
    host.send('close'); host.send('next', { index: 0 }); await host.until((s) => s.state.status === 'finished');
    for (const s of [host, ...sockets]) s.close();
  };

  assert.equal((await put(browser(ctx), '/api/player', { name: 'Neu' })).status, 403); // nie mitgespielt
  await play(code, { anna: 'Anna', ben: 'Ben' }, async (host) => {
    assert.match((await put(b.anna, '/api/player', { name: 'BEN', code })).body.error, /schon jemand/);
    assert.equal((await put(b.anna, '/api/player', { name: ' ', code })).status, 400);
    assert.equal((await put(browser(ctx), '/api/player', { name: 'X', code })).status, 403);
    assert.equal((await put(b.anna, '/api/player', { name: 'Anni', code })).status, 200); // mitten in der Runde
    await host.until((s) => s.state.players[0].name === 'Anni');
    assert.equal(host.state.game.answers.length, 2);
  });
  assert.deepEqual(await board(), [['Anni', 100, 1], ['Ben', 0, 1]]);

  // Außerhalb einer Runde: Punkte bleiben, und die nächste Runde zählt zur selben Person
  assert.equal((await put(b.anna, '/api/player', { name: 'Anna K.' })).status, 200);
  assert.equal((await b.anna.req('GET', '/api/me')).body.player, 'Anna K.');
  await play(await again(), { anna: 'Anna K.', ben: 'Ben' });
  assert.deepEqual(await board(), [['Anna K.', 200, 2], ['Ben', 0, 2]]);
  await put(b.anna, '/api/player', { name: 'Anni' }); // zurück zum alten Namen
  await play(await again(), { anna: 'Anni', ben: 'Ben' });
  assert.deepEqual(await board(), [['Anni', 300, 3], ['Ben', 0, 3]]);

  // Quizmaster ändert den Namen, der Spieler bekommt ihn beim nächsten Mal vorgeschlagen
  const [first, ben] = (await gm.req('GET', '/api/players')).body;
  assert.equal((await put(gm, `/api/players/${ben.id}`, { name: 'Benjamin' })).status, 200);
  assert.equal((await b.ben.req('GET', `/api/join/${await again()}`)).body.name, 'Benjamin');
  await play(await again(), { anna: 'Anni', ben: 'Benjamin' });
  assert.deepEqual(await board(), [['Anni', 400, 4], ['Benjamin', 0, 4]]);

  // Spieler dürfen nur sich selbst umbenennen und bekommen fremde Kennungen nicht zu sehen
  const rows = (await b.ben.req('GET', '/api/ranking')).body;
  assert.deepEqual(rows.map((r) => Boolean(r.id)), [false, true]);
  assert.equal((await put(b.ben, `/api/players/${first.id}`, { name: 'Haha' })).status, 403);
  assert.equal((await put(b.ben, `/api/players/${rows[1].id}`, { name: 'Benno' })).status, 200);
  assert.equal((await b.ben.req('GET', '/api/players')).status, 401);

  // Ein Handy, zwei Leute: Namen dürfen nicht ineinander laufen
  await play(await again(), { anna: 'Cem', ben: 'Benno' });
  assert.match((await put(b.anna, '/api/player', { name: 'Anni' })).body.error, /selben Browser/);
  assert.deepEqual((await board()).map((r) => r[0]).sort(), ['Anni', 'Benno', 'Cem']);
});

test('Runde überlebt einen Serverneustart, Spieler kehren zurück', async (t) => {
  const ctx = await setup(t);
  const { gm, code } = await hostRound(ctx, [question('all'), question('all')]);
  let host = await gm.socket(code, true);
  const anna = await joinAs(ctx, code, 'Anna');
  host.send('start');
  host.send('open', { index: 0 });
  await anna.ws.until((s) => s.state?.game?.phase === 'question');
  anna.ws.send('answer', { value: 1 });
  await host.until((s) => s.state.game?.allAnswered);
  host.send('close');
  await host.until((s) => s.state.game.phase === 'reveal');
  await ctx.app.close();
  await ctx.boot();

  assert.equal((await gm.req('GET', '/api/rounds')).body[0].status, 'running');
  const again = await anna.b.socket(code);
  await again.until((s) => s.state);
  assert.equal(again.state.paused, true);
  assert.equal(again.state.players[0].score, 100);
  host = await gm.socket(code, true);
  await again.until((s) => !s.state.paused);

  // Anderes Gerät: Name ist erst frei, wenn Anna offline ist.
  assert.equal((await joinAs(ctx, code, 'anna')).res.status, 400);
  again.close();
  await host.until((s) => !s.state.players[0].online);
  const phone = await joinAs(ctx, code, 'anna');
  await phone.ws.until((s) => s.state);
  assert.equal(phone.ws.state.players.length, 1);
  assert.equal(phone.ws.state.players[0].score, 100);
  await assert.rejects(anna.b.socket(code)); // altes Token gilt nicht mehr
  assert.equal((await joinAs(ctx, code, 'Neu')).res.status, 400);
});

test('Pause ohne Quizmaster, Neustart und Löschen', async (t) => {
  const ctx = await setup(t);
  const { gm, code } = await hostRound(ctx, [question('all')]);
  let host = await gm.socket(code, true);
  const { ws: a } = await joinAs(ctx, code, 'Anna');
  host.send('start');
  host.send('open', { index: 0 });
  await a.until((s) => s.state?.game?.phase === 'question');
  host.close();
  await a.until((s) => s.state.paused);
  a.send('answer', { value: 1 });
  await a.until((s) => /Pause/.test(s.errors[0]));

  const { id } = (await gm.req('GET', '/api/rounds')).body[0];
  assert.equal((await gm.req('POST', `/api/rounds/${id}/restart`)).status, 200);
  await a.until((s) => s.state.status === 'lobby');
  assert.equal(a.state.players.length, 1);
  assert.equal((await gm.req('DELETE', `/api/rounds/${id}`)).status, 200);
  await a.until((s) => s.gone === 'deleted');
  assert.deepEqual(fs.readdirSync(path.join(ctx.dataDir, 'rounds')), []);
});

test('Lobby: höchstens 4 Spieler, keine doppelten Namen, entfernen', async (t) => {
  const ctx = await setup(t);
  const { gm, code } = await hostRound(ctx, [question('all')]);
  const host = await gm.socket(code, true);
  for (const n of ['A', 'B', 'C', 'D']) assert.equal((await joinAs(ctx, code, n)).res.status, 200);
  assert.match((await joinAs(ctx, code, 'E')).res.body.error, /voll/);
  assert.match((await joinAs(ctx, code, 'a')).res.body.error, /schon jemand/);
  await host.until((s) => s.state.players.length === 4);
  host.send('kick', { playerId: host.state.players[0].id });
  await host.until((s) => s.state.players.length === 3);
  assert.equal((await joinAs(ctx, code.replace('-', ' ').toUpperCase().replace(' ', '%20'), 'E')).res.status, 200);
});

test('Zugriff: ohne Login, fremder Account, fremde Seite', async (t) => {
  const ctx = await setup(t);
  const { gm, quiz, code } = await hostRound(ctx, [question('all')]);
  const eva = browser(ctx); const guest = browser(ctx);
  await eva.req('POST', '/api/login', { name: 'eva', password: secret('eva') });
  const { id } = (await gm.req('GET', '/api/rounds')).body[0];
  for (const [m, u] of [['GET', `/api/quizzes/${quiz.id}`], ['DELETE', `/api/quizzes/${quiz.id}`], ['DELETE', `/api/rounds/${id}`], ['GET', `/api/rounds/${id}/invite`], ['POST', `/api/rounds/${id}/restart`]]) {
    assert.equal((await eva.req(m, u)).status, 404, `${m} ${u}`);
    assert.equal((await guest.req(m, u)).status, 401, `${m} ${u}`);
  }
  assert.equal((await eva.req('POST', '/api/rounds', { quizId: quiz.id })).status, 404);
  await assert.rejects(eva.socket(code, true));
  await assert.rejects(guest.socket(code));
  await assert.rejects(gm.socket(code, true, { origin: 'https://boese.example' }));
  assert.equal((await gm.req('DELETE', `/api/quizzes/${quiz.id}`, undefined, { origin: 'https://boese.example' })).status, 403);
  assert.equal((await gm.req('GET', '/api/quizzes/..%2f..%2fusers')).status, 404);
});

test('Dateien außerhalb von public bleiben geheim', async (t) => {
  const ctx = await setup(t);
  const { default: http } = await import('node:http');
  for (const p of ['/../data/users.json', '/..%2fpackage.json', '/%2e%2e/server/app.js', '/data/users.json', '/js/%00.js']) {
    const status = await new Promise((resolve) => http.get({ host: '127.0.0.1', port: ctx.app.server.address().port, path: p }, (r) => { r.resume(); resolve(r.statusCode); }));
    assert.notEqual(status, 200, p);
  }
});

test('Codes und Passwörter lassen sich nicht durchprobieren', async (t) => {
  const ctx = await setup(t);
  const x = browser(ctx);
  let last;
  for (let i = 0; i < 21; i++) last = await x.req('GET', '/api/join/falsch-falsch');
  assert.equal(last.status, 429);
  for (let i = 0; i < 11; i++) last = await x.req('POST', '/api/login', { name: 'nils', password: 'falsch' });
  assert.equal(last.status, 429);
});

test('Neues Passwort meldet alte Logins ab', async (t) => {
  const ctx = await setup(t);
  const { gm } = await hostRound(ctx, [question('all')]);
  await ctx.app.users.setPassword('nils', secret('neu'));
  assert.equal((await gm.req('GET', '/api/me')).body.user, null);
});

test('Leaderboard: Punktgleiche teilen sich den Platz', () => {
  const p = ['a', 'b', 'c'].map((id) => ({ id, name: id }));
  assert.deepEqual(leaderboard(p, { a: 5, b: 9, c: 9 }).map((r) => r.rank), [1, 1, 3]);
});

test('Bilder: Upload, Streifen von jeder Seite, Unschärfe, kein Vorab-Zugriff', async (t) => {
  const ctx = await setup(t);
  const nils = browser(ctx); const eva = browser(ctx);
  await nils.req('POST', '/api/login', { name: 'nils', password: secret('nils') });
  await eva.req('POST', '/api/login', { name: 'eva', password: secret('eva') });
  // Links oben rot, rechts oben grün, links unten blau, rechts unten weiß
  const half = (color, left, top) => ({ input: { create: { width: 240, height: 240, channels: 3, background: color } }, left, top });
  const png = await sharp({ create: { width: 480, height: 480, channels: 3, background: '#ffffff' } })
    .composite([half('#ff0000', 0, 0), half('#00ff00', 240, 0), half('#0000ff', 0, 240)]).png().toBuffer();
  assert.equal((await browser(ctx).req('POST', '/api/images', png)).status, 401);
  assert.equal((await nils.req('POST', '/api/images', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).status, 400);
  const { body: image } = await nils.req('POST', '/api/images', png);
  assert.deepEqual([image.width, image.height], [480, 480]);
  assert.equal((await eva.req('GET', `/api/images/${image.id}`)).status, 404);

  const q = (type) => ({ content: { kind: 'spoken', text: 'Was?', solution: 'X', image: { id: image.id } }, settings: { input: 'buzzer', points: 10, effect: { type, seconds: 60 } } });
  assert.match((await eva.req('POST', '/api/quizzes', { title: 'Klau', content: { questions: [q('top')] } })).body.error, /Bild/);

  const expected = { top: [480, 20], bottom: [480, 20], left: [20, 480], right: [20, 480], blur: null };
  for (const [type, size] of Object.entries(expected)) {
    const quiz = await nils.req('POST', '/api/quizzes', { title: type, content: { questions: [q(type)] } });
    const { code } = (await nils.req('POST', '/api/rounds', { quizId: quiz.body.id })).body;
    const host = await nils.socket(code, true);
    const anna = await joinAs(ctx, code, 'Anna');
    host.send('start');
    await anna.ws.until((s) => s.state?.game);
    const url = `/api/play/${code}/image/0`;
    assert.equal((await anna.b.req('GET', `${url}/0`)).status, 404, type); // erst angekündigt
    host.send('open', { index: 0 });
    await anna.ws.until((s) => s.state.game.phase === 'question');
    assert.ok(!anna.ws.raw.includes(image.id) && !anna.ws.raw.includes('"X"'), type);
    const first = await anna.b.req('GET', `${url}/0`);
    assert.equal(first.status, 200, type);
    const { width, height } = await sharp(first.buffer).metadata();
    if (size) assert.deepEqual([width, height], size, type);
    else {
      // Kurz links der Farbkante: scharf wäre reines Rot, unscharf mischt sich Grün hinein.
      const [r, g] = await sharp(first.buffer).resize(480, 480).extract({ left: 230, top: 100, width: 1, height: 1 }).raw().toBuffer();
      assert.ok(r < 200 && g > 60, `zu scharf: ${r}, ${g}`);
    }
    if (type === 'bottom') assert.ok((await sharp(first.buffer).extract({ left: 40, top: 5, width: 50, height: 5 }).stats()).channels[2].mean > 200);
    assert.equal((await anna.b.req('GET', `${url}/23`)).status, 404, type);
    assert.equal((await anna.b.req('GET', `${url}/23?gm`)).status, 404, type);
    assert.equal((await browser(ctx).req('GET', `${url}/0`)).status, 404, type);
    assert.equal((await nils.req('GET', `${url}/23?gm`)).status, 200, type);
    host.close(); anna.ws.close();
  }
});

test('Bilder: Unbenutzte werden erst nach einem Tag gelöscht', async (t) => {
  const ctx = await setup(t);
  const { gm } = await hostRound(ctx, [question('all')]);
  const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: 'red' } }).png().toBuffer();
  const [fresh, old, used] = await Promise.all([1, 2, 3].map(async () => (await gm.req('POST', '/api/images', png)).body.id));
  const q = question('all', { effect: { type: 'blur', seconds: 10 } }); q.content.image = { id: used };
  assert.equal((await gm.req('POST', '/api/quizzes', { title: 'Bild', content: { questions: [q] } })).status, 200);
  const past = new Date(Date.now() - 48 * 3_600_000);
  for (const id of [old, used]) fs.utimesSync(path.join(ctx.dataDir, 'images', id), past, past);
  await ctx.app.close(); await ctx.boot();
  assert.deepEqual(fs.readdirSync(path.join(ctx.dataDir, 'images')).sort(), [fresh, used].sort());
});

// Stille MP3-Rahmen: MPEG 1, 128 kbit/s, 44,1 kHz, je 417 Bytes und rund 26 ms.
const frame = (n) => { const f = Buffer.alloc(417); f.set([0xff, 0xfb, 0x90, 0x00]); f.writeUInt32BE(n, 200); return f; };
const FRAME_MS = (1152 / 44100) * 1000;
const mp3 = (seconds) => Buffer.concat(Array.from({ length: Math.ceil((seconds * 1000) / FRAME_MS) }, (_, i) => frame(i)));
const tag = (text) => { const b = Buffer.alloc(300); b.write('ID3\x03', 'latin1'); b.writeUInt8(2, 8); b.writeUInt8(34, 9); b.write(text, 30); return b; };

test('MP3: Titel fällt weg, Länge und Ausschnitte stimmen, anderes wird abgelehnt', () => {
  const info = frame(0); info.write('Xing', 36);
  const song = parseMp3(Buffer.concat([tag('Geheimer Titel'), info, mp3(10), Buffer.from('TAGGeheimer Titel'.padEnd(128))]));
  assert.ok(Math.abs(song.durationMs - 10_000) < 30);
  assert.ok(!song.audio.includes('Geheim') && !song.audio.includes('Xing'));
  const cut = cutMp3(song.audio, 4000, 6000);
  assert.ok(Math.abs((cut.length / 417) * FRAME_MS - 2000) < 60);
  assert.equal(cut.readUInt32BE(200), Math.floor(4000 / FRAME_MS));
  assert.equal(cutMp3(song.audio, 0, 99_000).length, song.audio.length);
  for (const bad of [Buffer.alloc(0), Buffer.alloc(50_000), Buffer.alloc(50_000, 0xff), Buffer.from('x'.repeat(9000)), tag('nur Titel')]) assert.equal(parseMp3(bad), null);
});

test('Songs: Hochladen in Teilen, nur für den Besitzer, Spieler hören nur den laufenden Ausschnitt', async (t) => {
  const ctx = await setup(t);
  const nils = browser(ctx); const eva = browser(ctx);
  await nils.req('POST', '/api/login', { name: 'nils', password: secret('nils') });
  await eva.req('POST', '/api/login', { name: 'eva', password: secret('eva') });
  const bin = { 'content-type': 'application/octet-stream' };
  const file = Buffer.concat([tag('Geheimer Titel'), mp3(20)]);
  const half = file.length >> 1;
  assert.equal((await browser(ctx).req('POST', '/api/songs/up/0', file, bin)).status, 401);
  assert.equal((await nils.req('POST', '/api/songs/up/1', file, bin)).status, 400); // Anfang fehlt
  await nils.req('POST', '/api/songs/up/0', file.subarray(0, half), bin);
  await nils.req('POST', '/api/songs/up/1', file.subarray(half), bin);
  assert.equal((await eva.req('POST', '/api/songs/up', { name: 'x' })).status, 400);
  const { body: song } = await nils.req('POST', '/api/songs/up', { name: 'Mein Lied' });
  assert.equal(song.name, 'Mein Lied'); assert.ok(Math.abs(song.durationMs - 20_000) < 30);
  await nils.req('POST', '/api/songs/kaputt/0', Buffer.from('kein mp3'.repeat(500)), bin);
  assert.match((await nils.req('POST', '/api/songs/kaputt', {})).body.error, /keine MP3/);

  assert.equal((await eva.req('GET', `/api/songs/${song.id}`)).status, 404);
  assert.equal((await nils.req('GET', `/api/songs/${song.id}`)).status, 200);
  const range = await nils.req('GET', `/api/songs/${song.id}`, undefined, { range: 'bytes=0-1' });
  assert.deepEqual([range.status, range.buffer.length], [206, 2]);

  const content = { questions: [{ content: { kind: 'spoken', text: 'Song?', solution: 'X', audio: { id: song.id } }, settings: { input: 'buzzer', points: 100, snippetSeconds: 1, answerSeconds: 5 } }] };
  assert.match((await eva.req('POST', '/api/quizzes', { title: 'Klau', content })).body.error, /Song/);
  const quiz = (await nils.req('POST', '/api/quizzes', { title: 'Songs', content })).body;
  const { code } = (await nils.req('POST', '/api/rounds', { quizId: quiz.id })).body;
  const host = await nils.socket(code, true);
  const anna = await joinAs(ctx, code, 'Anna');
  const url = `/api/play/${code}/song/0/1`;
  host.send('start'); host.send('open', { index: 0 });
  await anna.ws.until((s) => s.state?.game?.phase === 'question');
  assert.equal((await nils.req('GET', `${url}?gm`)).status, 404); // läuft noch nicht
  host.send('play');
  await anna.ws.until((s) => s.state.game.song.playing);
  assert.equal((await nils.req('GET', `${url}?gm`)).status, 200);
  assert.equal((await anna.b.req('GET', url)).status, 404);
  assert.equal((await anna.b.req('GET', `${url}?gm`)).status, 404);
  host.send('speaker', { everywhere: true });
  await anna.ws.until((s) => s.state.game.song.everywhere);
  const cut = await anna.b.req('GET', url);
  assert.equal(cut.status, 200);
  assert.ok(Math.abs((cut.buffer.length / 417) * FRAME_MS - 1000) < 60);
  assert.equal((await browser(ctx).req('GET', url)).status, 404);
  await anna.ws.until((s) => !s.state.game.song.playing); // endet von selbst
  assert.equal(anna.ws.state.game.song.position, 1000);
  assert.equal((await anna.b.req('GET', url)).status, 404);
  assert.ok(!anna.ws.raw.includes(song.id) && !anna.ws.raw.includes('Mein Lied'));

  // Benutzte Songs überleben das Aufräumen.
  const past = new Date(Date.now() - 48 * 3_600_000);
  const dir = path.join(ctx.dataDir, 'songs');
  fs.utimesSync(path.join(dir, song.id), past, past);
  await nils.req('POST', '/api/songs/alt/0', mp3(2), bin);
  const old = (await nils.req('POST', '/api/songs/alt', {})).body.id;
  fs.utimesSync(path.join(dir, old), past, past);
  await ctx.app.close(); await ctx.boot();
  assert.deepEqual(fs.readdirSync(dir), [song.id]);
});

test('Öffentliche Quizze: andere dürfen spielen, aber nicht bearbeiten; privat ist der Normalfall', async (t) => {
  const ctx = await setup(t);
  const nils = browser(ctx); const eva = browser(ctx);
  await nils.req('POST', '/api/login', { name: 'nils', password: secret('nils') });
  await eva.req('POST', '/api/login', { name: 'eva', password: secret('eva') });
  const data = { title: 'Offen', content: { questions: [question('all')] } };
  const { id } = (await nils.req('POST', '/api/quizzes', data)).body;
  assert.deepEqual((await eva.req('GET', '/api/quizzes')).body, []);
  assert.equal((await eva.req('POST', '/api/rounds', { quizId: id })).status, 404);

  await nils.req('PUT', `/api/quizzes/${id}`, { ...data, public: true });
  const [seen] = (await eva.req('GET', '/api/quizzes')).body;
  assert.deepEqual([seen.id, seen.mine, seen.owner, seen.content], [id, false, 'nils', undefined]);
  assert.equal((await eva.req('GET', `/api/quizzes/${id}`)).status, 404);
  assert.equal((await eva.req('PUT', `/api/quizzes/${id}`, data)).status, 404);
  assert.equal((await eva.req('DELETE', `/api/quizzes/${id}`)).status, 404);
  assert.equal((await browser(ctx).req('GET', '/api/quizzes')).status, 401);
  assert.equal((await eva.req('POST', '/api/rounds', { quizId: id })).status, 200);
  const round = (await eva.req('GET', '/api/rounds')).body[0];
  assert.equal((await nils.req('POST', `/api/rounds/${round.id}/restart`)).status, 404);

  // Wieder privat und geändert: Evas Runde behält ihren Stand.
  await nils.req('PUT', `/api/quizzes/${id}`, { ...data, title: 'Neu' });
  assert.equal((await eva.req('POST', `/api/rounds/${round.id}/restart`)).status, 200);
  assert.equal((await eva.req('GET', '/api/rounds')).body[0].title, 'Offen');
  assert.deepEqual((await eva.req('GET', '/api/quizzes')).body, []);
});

test('Bearbeiten erlaubt: andere dürfen ändern, aber nicht löschen oder die Rechte ändern', async (t) => {
  const ctx = await setup(t);
  const nils = browser(ctx); const eva = browser(ctx);
  await nils.req('POST', '/api/login', { name: 'nils', password: secret('nils') });
  await eva.req('POST', '/api/login', { name: 'eva', password: secret('eva') });
  const png = (color) => sharp({ create: { width: 60, height: 40, channels: 3, background: color } }).png().toBuffer();
  const upload = async (who, color) => (await who.req('POST', '/api/images', await png(color))).body;
  const withImage = (image) => { const q = question('all'); q.content.image = image; return q; };
  const hers = await upload(eva, 'red'); const his = await upload(nils, 'blue'); const secretImage = await upload(nils, 'green');
  const data = { title: 'Unseres', content: { questions: [withImage(his)] } };

  const url = `/api/quizzes/${(await nils.req('POST', '/api/quizzes', { ...data, editable: true })).body.id}`;
  assert.equal((await eva.req('GET', url)).status, 404); // privat gewinnt
  assert.equal((await nils.req('PUT', url, { ...data, public: true })).body.editable, false);
  assert.equal((await eva.req('GET', url)).status, 404); // nur spielen
  assert.equal((await eva.req('GET', `/api/images/${his.id}`)).status, 404);
  await nils.req('PUT', url, { ...data, public: true, editable: true });

  const quiz = (await eva.req('GET', url)).body;
  assert.deepEqual([quiz.mine, quiz.owner], [false, 'nils']);
  assert.equal((await eva.req('GET', '/api/quizzes')).body[0].editable, true);
  assert.equal((await eva.req('GET', `/api/images/${his.id}`)).status, 200);
  assert.equal((await eva.req('GET', `/api/images/${secretImage.id}`)).status, 404);

  const change = { ...quiz, title: 'Von Eva', public: false, editable: false, owner: 'eva', content: { questions: [withImage(his), withImage(hers)] } };
  const saved = (await eva.req('PUT', url, change)).body;
  assert.deepEqual([saved.title, saved.owner, saved.public, saved.editable], ['Von Eva', 'nils', true, true]);
  assert.equal((await eva.req('PUT', url, { ...change, updatedAt: saved.updatedAt, content: { questions: [withImage(secretImage)] } })).status, 400);
  assert.equal((await eva.req('DELETE', url)).status, 404);

  // Nils hat noch den alten Stand offen: nicht still überschreiben.
  assert.equal((await nils.req('PUT', url, { ...data, public: true, updatedAt: quiz.updatedAt })).status, 409);
  const mine = (await nils.req('GET', url)).body;
  assert.equal(mine.content.questions.length, 2);
  assert.equal((await nils.req('GET', `/api/images/${hers.id}`)).status, 200);
  assert.equal((await nils.req('PUT', url, { ...mine, editable: false })).status, 200); // Evas Bild bleibt gültig
  assert.equal((await eva.req('PUT', url, change)).status, 404);
  assert.equal((await eva.req('GET', `/api/images/${his.id}`)).status, 404);
});

/** Nachbau von Gemini und Wikimedia, damit Tests ohne Netz und Schlüssel laufen. */
async function fakeWeb(t) {
  const jpg = await sharp({ create: { width: 300, height: 200, channels: 3, background: 'teal' } }).jpeg().toBuffer();
  const web = { asked: [], questions: [], fail: null };
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const c of req) body += c;
    const url = new URL(req.url, 'http://x');
    const json = (data, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
    if (url.pathname === '/models') {
      if (req.headers['x-goog-api-key']?.startsWith('falsch')) return json({ error: { details: [{ reason: 'API_KEY_INVALID' }] } }, 400);
      const m = (id, methods = ['generateContent']) => ({ name: `models/${id}`, displayName: id.toUpperCase(), supportedGenerationMethods: methods });
      return json({ models: [m('gemini-test-flash'), m('gemini-test-pro'), m('gemini-test-image'), m('gemini-omni-9'), m('gemini-nano-banana-9'), m('gemini-nano-banana-2.1'), m('gemini-embedding', ['embedContent']), m('andere-ki')] });
    }
    if (url.pathname.endsWith(':generateContent')) {
      web.asked.push({ path: url.pathname, search: url.search, key: req.headers['x-goog-api-key'], body: JSON.parse(body) });
      if (web.fail) return json(web.fail.data ?? {}, web.fail.status);
      return json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'grübel', thought: true }, { text: JSON.stringify({ title: 'Tiere', questions: web.questions }) }] } }] });
    }
    if (url.pathname === '/interactions') {
      web.asked.push({ path: url.pathname, key: req.headers['x-goog-api-key'], body: JSON.parse(body) });
      if (web.fail) return json(web.fail.data ?? {}, web.fail.status);
      const image = (data) => ({ type: 'image', mime_type: 'image/jpeg', data });
      return json({ status: 'completed', steps: [
        { type: 'thought', summary: [image('AAAA')] },
        { type: 'model_output', content: web.noImage ? [{ type: 'text', text: 'Nö' }] : [{ type: 'text', text: 'Bitte' }, image(jpg.toString('base64'))] },
      ] });
    }
    if (url.pathname === '/wikipedia') {
      web.titles = url.searchParams.get('titles');
      return json({ query: {
        normalized: [{ from: 'koala', to: 'Koala' }], redirects: [{ from: 'Beutelbär', to: 'Koala' }],
        pages: [{ title: 'Koala', pageimage: 'Koala_1.jpg' }, { title: 'Unfrei', pageimage: 'Unfrei.jpg' }, { title: 'Nichts', missing: true }],
      } });
    }
    if (url.pathname === '/commons') {
      const image = (extmetadata) => [{ thumburl: `https://bilder.test/koala.jpg`, descriptionurl: 'https://commons.test/Koala', extmetadata }];
      return json({ query: { pages: [
        { title: 'File:Koala 1.jpg', imageinfo: image({ Artist: { value: '<a href="x">Di&amp;Li</a>' }, LicenseShortName: { value: 'CC BY-SA 3.0' } }) },
        { title: 'File:Unfrei.jpg', imageinfo: image({}) },
      ] } });
    }
    res.end();
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  // Bilder kommen im Echtbetrieb per HTTPS von Wikimedia, hier abgefangen.
  const real = globalThis.fetch;
  globalThis.fetch = (url, options) => (String(url).startsWith('https://bilder.test/') ? Promise.resolve(new Response(jpg)) : real(url, options));
  t.after(() => { globalThis.fetch = real; });
  const base = `http://127.0.0.1:${server.address().port}`;
  web.ai = { ...config.ai, geminiUrl: base, wikipediaUrl: `${base}/wikipedia`, commonsUrl: `${base}/commons`, imageHost: 'bilder.test', perHour: 5, imagesPerHour: 5 };
  return web;
}
const aiQuestion = (type, extra) => ({ type, question: `Frage ${Math.random()}?`, answer: 'Richtig', wrong: ['F1', 'F2', 'F3'], number: 0, article: '', pictureIsQuestion: false, ...extra });

test('KI-Bild: malt nach Beschreibung, gehört nur dem Besteller, erklärt Fehler', async (t) => {
  const web = await fakeWeb(t);
  const ctx = await setup(t, { ai: web.ai });
  const nils = browser(ctx); const eva = browser(ctx);
  await nils.req('POST', '/api/login', { name: 'nils', password: secret('nils') });
  await eva.req('POST', '/api/login', { name: 'eva', password: secret('eva') });
  const ask = (prompt, b = nils) => b.req('POST', '/api/ai/images', { prompt });
  const paint = async (prompt) => {
    const { job } = (await ask(prompt)).body;
    for (;;) {
      const { body } = await nils.req('GET', `/api/ai/jobs/${job}`);
      if (body.status !== 'running') return { job, ...body };
      await new Promise((r) => setTimeout(r, 10));
    }
  };
  assert.equal((await ask('Gorilla', browser(ctx))).status, 401);
  assert.match((await ask('Gorilla')).body.error, /Schlüssel/);
  const key = `nur-ein-test-${'x'.repeat(20)}`;
  const info = await nils.req('PUT', '/api/ai', { key });
  assert.deepEqual(info.body.models.map((m) => m.id), ['gemini-test-flash', 'gemini-test-pro']); // Bildmodelle schreiben kein Quiz
  for (const prompt of ['  ', undefined, 7, 'x'.repeat(1001)]) assert.equal((await ask(prompt)).status, 400);

  const made = await paint(' Ein Gorilla mit Banane ');
  assert.equal(made.status, 'done'); assert.deepEqual([made.image.width, made.image.height], [300, 200]);
  const asked = web.asked.at(-1);
  assert.equal(asked.key, key);
  assert.deepEqual([asked.body.model, asked.body.input, asked.body.store, asked.body.response_format.type], ['gemini-nano-banana-2.1', 'Ein Gorilla mit Banane', false, 'image']);
  assert.equal((await nils.req('GET', `/api/images/${made.image.id}`)).status, 200);
  assert.equal((await eva.req('GET', `/api/images/${made.image.id}`)).status, 404);
  assert.equal((await eva.req('GET', `/api/ai/jobs/${made.job}`)).status, 404);
  const q = question('all'); q.content.image = made.image;
  assert.equal((await nils.req('POST', '/api/quizzes', { title: 'Mit Bild', content: { questions: [q] } })).status, 200);

  web.fail = { status: 400, data: { error: { code: 'safety', message: 'blocked' } } };
  assert.match((await paint('Verboten')).error, /malt Gemini nicht/);
  web.fail = { status: 429 };
  assert.match((await paint('Ohne Guthaben')).error, /Guthaben/);
  web.fail = null; web.noImage = true;
  assert.match((await paint('Nichts')).error, /kein Bild/);
  web.noImage = false;
  assert.equal((await paint('Noch eins')).status, 'done');
  assert.equal((await ask('Zu viele')).status, 429);
});

test('KI-Quiz: Modelle, Fragearten, Bilder mit Quelle, Schlüssel bleibt geheim', async (t) => {
  const web = await fakeWeb(t);
  const ctx = await setup(t, { ai: web.ai });
  const nils = browser(ctx); const eva = browser(ctx);
  await nils.req('POST', '/api/login', { name: 'nils', password: secret('nils') });
  await eva.req('POST', '/api/login', { name: 'eva', password: secret('eva') });
  assert.equal((await browser(ctx).req('GET', '/api/ai')).status, 401);
  const key = 'geheimer-testschluessel-9876';
  assert.equal((await browser(ctx).req('PUT', '/api/ai', { key })).status, 401);
  const info = await nils.req('PUT', '/api/ai', { key });
  assert.deepEqual([info.body.ending, info.body.model], ['9876', 'gemini-test-flash']);
  assert.deepEqual(info.body.models.map((m) => m.id), ['gemini-test-flash', 'gemini-test-pro']);
  assert.ok(!info.buffer.includes('geheimer'));

  const wishes = { topic: 'Tiere', count: 5, kinds: ['options', 'estimate', 'buzzer'], level: 'normal', difficulty: 'medium', pictures: true, model: 'gemini-test-pro' };
  for (const bad of [{ topic: ' ' }, { count: 99 }, { kinds: [] }, { kinds: ['toString'] }, { level: 'x' }, { model: '../../boese' }]) {
    assert.equal((await nils.req('POST', '/api/ai/jobs', { ...wishes, ...bad })).status, 400, JSON.stringify(bad));
  }
  const generate = async (extra = {}) => {
    const { body } = await nils.req('POST', '/api/ai/jobs', { ...wishes, ...extra });
    if (!body.job) return body;
    for (;;) {
      const state = (await nils.req('GET', `/api/ai/jobs/${body.job}`)).body;
      if (state.status !== 'running') return { ...state, job: body.job };
      await new Promise((r) => setTimeout(r, 30));
    }
  };

  web.questions = [
    aiQuestion('options', { article: 'koala' }),
    aiQuestion('estimate', { number: 330, article: 'Unfrei' }),       // Bild ohne Lizenz: Frage ohne Bild
    aiQuestion('buzzer', { article: 'Beutelbär', pictureIsQuestion: true }),
    aiQuestion('buzzer', { article: 'Nichts', pictureIsQuestion: true }), // Bilderrätsel ohne Bild fällt weg
    aiQuestion('options', { wrong: ['Richtig', 'x', 'y'] }),           // doppelte Antwort fällt weg
    aiQuestion('unsinn', { answer: '' }), null,
  ];
  const made = await generate();
  assert.equal(made.status, 'done'); assert.equal(made.missing, 2);
  assert.equal((await eva.req('GET', `/api/ai/jobs/${made.job}`)).status, 404);
  const [asked] = web.asked;
  assert.equal(asked.path, '/models/gemini-test-pro:generateContent');
  assert.equal(asked.key, key); assert.equal(asked.search, '');
  const quiz = (await nils.req('GET', `/api/quizzes/${made.quizId}`)).body;
  assert.equal(quiz.public, false);
  const [a, b, c] = quiz.content.questions;
  assert.equal(quiz.content.questions.length, 3);
  assert.equal(a.content.options[a.content.correct], 'Richtig'); assert.equal(a.content.options.length, 4);
  assert.deepEqual(a.content.image.credit, { author: 'Di&Li', license: 'CC BY-SA 3.0', source: 'https://commons.test/Koala' });
  assert.equal(b.content.solution, 330); assert.equal(b.content.image, undefined);
  assert.deepEqual([c.content.kind, c.settings.input, c.settings.effect.type], ['spoken', 'buzzer', 'blur']);

  // Die Quelle könnte die Lösung verraten: Spieler sehen sie erst nach dem Auflösen.
  const { code } = (await nils.req('POST', '/api/rounds', { quizId: quiz.id })).body;
  const host = await nils.socket(code, true);
  const anna = await joinAs(ctx, code, 'Anna');
  host.send('start'); host.send('open', { index: 0 });
  await anna.ws.until((s) => s.state?.game?.phase === 'question');
  assert.ok(!anna.ws.raw.includes('Koala'));
  host.send('close');
  await anna.ws.until((s) => s.state.game.phase === 'reveal');
  assert.equal(anna.ws.state.game.credit.author, 'Di&Li');

  web.questions = [
    aiQuestion('hints', { answer: 'Elvis', hints: ['a', 'b', 'c', 'd', 'e'] }),
    aiQuestion('order', { sorted: ['Rom', 'Köln', 'Berlin', 'Bonn', 'Kiel'] }),
    aiQuestion('chain', { compare: 'time', entries: Array.from({ length: 13 }, (_, i) => ({ label: `Film ${i}`, number: 1950 + ((i * 5) % 13) })) }),
    aiQuestion('quickfire', { prompts: Array.from({ length: 12 }, (_, i) => `Nenn etwas ${i}`) }),
    aiQuestion('doodle', { question: 'Was wird gezeichnet?', doodles: Array.from({ length: 12 }, (_, i) => `Tier ${i}`) }),
    aiQuestion('chain', { compare: 'time', entries: [] }), aiQuestion('order'), aiQuestion('doodle', { question: 'Leer?' }), aiQuestion('hints', { hints: 'x' }), // unbrauchbar
  ];
  const more = await generate({ kinds: ['hints', 'order', 'chain', 'quickfire', 'doodle'], pictures: false });
  assert.deepEqual([more.status, more.missing], ['done', 0]);
  assert.match(JSON.stringify(web.asked.at(-1)), /Regenschirm.*Keine Eigennamen/); // Vorgaben fürs Zeichnen kommen an
  const { questions } = (await nils.req('GET', `/api/quizzes/${more.quizId}`)).body.content;
  assert.deepEqual(questions.map((q) => [q.content.kind, q.settings.input, q.settings.points]), [['spoken', 'buzzer', 100], ['order', 'all', 100], ['chain', 'chain', 50], ['quickfire', 'quickfire', 100], ['doodle', 'doodle', 100]]);
  assert.deepEqual([questions[3].content.prompts.length, questions[4].content.doodles.length, questions[4].settings.drawSeconds], [12, 12, 60]);
  assert.equal(questions[0].content.hints.length, 5);

  web.fail = { status: 429 };
  assert.match((await generate()).error, /Kontingent/);
  web.fail = { status: 400, data: { error: { details: [{ reason: 'API_KEY_INVALID' }] } } };
  assert.match((await generate()).error, /Schlüssel/);
  web.fail = null; web.questions = [];
  assert.match((await generate()).error, /keine brauchbare/);
  assert.match((await generate()).error, /Zu viele/); // Grenze pro Stunde
});

test('KI-Einstellungen: jeder Gamemaster hat eigenen Schlüssel und eigenes Modell', async (t) => {
  const web = await fakeWeb(t);
  const ctx = await setup(t, { ai: web.ai });
  const nils = browser(ctx); const eva = browser(ctx);
  await nils.req('POST', '/api/login', { name: 'nils', password: secret('nils') });
  await eva.req('POST', '/api/login', { name: 'eva', password: secret('eva') });
  const get = async (b) => (await b.req('GET', '/api/ai')).body;
  assert.deepEqual(await get(nils), { ready: false, models: [] });
  assert.match((await nils.req('POST', '/api/ai/jobs', {})).body.error, /Trag erst deinen Gemini-Schlüssel/);
  assert.match((await nils.req('PUT', '/api/ai', { model: 'gemini-test-pro' })).body.error, /Trag erst/);
  assert.match((await nils.req('PUT', '/api/ai', { key: 'kurz' })).body.error, /sieht nicht nach/);
  assert.match((await nils.req('PUT', '/api/ai', { key: 'falscher-schluessel-0000' })).body.error, /nimmt deinen Schlüssel nicht an/);
  assert.equal((await get(nils)).ready, false); // falscher Schlüssel wird nicht gespeichert

  const keys = { nils: 'schluessel-von-nils-1111', eva: 'schluessel-von-eva-2222' };
  await nils.req('PUT', '/api/ai', { key: keys.nils });
  assert.equal((await get(eva)).ready, false); // gilt nicht für andere
  await eva.req('PUT', '/api/ai', { key: keys.eva });
  assert.equal((await nils.req('PUT', '/api/ai', { model: 'gibt-es-nicht' })).status, 400);
  await nils.req('PUT', '/api/ai', { model: 'gemini-test-pro' });
  assert.deepEqual([(await get(nils)).model, (await get(eva)).model], ['gemini-test-pro', 'gemini-test-flash']);

  // Auf der Platte nur verschlüsselt, zum Browser nur das Ende. Übersteht Neustart und neues Passwort.
  const file = fs.readFileSync(path.join(ctx.dataDir, 'users.json'), 'utf8');
  const sent = (await nils.req('GET', '/api/ai')).buffer.toString();
  for (const k of Object.values(keys)) { assert.ok(!file.includes(k)); assert.ok(!sent.includes(k)); }
  await ctx.app.users.setPassword('eva', secret('eva-neu'));
  assert.equal(ctx.app.users.ai('eva').key, keys.eva);

  web.questions = [aiQuestion('options')];
  const { body } = await nils.req('POST', '/api/ai/jobs', { topic: 'Tiere', count: 3, kinds: ['options'], level: 'normal', difficulty: 'easy', pictures: false, model: 'gemini-test-flash' });
  while ((await nils.req('GET', `/api/ai/jobs/${body.job}`)).body.status === 'running') await new Promise((r) => setTimeout(r, 20));
  assert.equal(web.asked.at(-1).key, keys.nils);
  assert.equal((await get(nils)).model, 'gemini-test-flash'); // zuletzt benutztes Modell bleibt gewählt

  await nils.req('DELETE', '/api/ai');
  assert.equal((await get(nils)).ready, false);
});

test('Probelauf: allein durchspielen, nur für den eigenen Account, nichts bleibt übrig', async (t) => {
  const ctx = await setup(t);
  const nils = browser(ctx); const eva = browser(ctx);
  for (const [b, name] of [[nils, 'nils'], [eva, 'eva']]) await b.req('POST', '/api/login', { name, password: secret(name) });
  const spoken = { content: { kind: 'spoken', text: 'Hauptstadt?', solution: 'Paris' }, settings: { input: 'buzzer', points: 50 } };
  const open = { content: { kind: 'open', text: 'Farbe?', solution: 'Blau' }, settings: { input: 'all', points: 30 } };
  const made = await nils.req('POST', '/api/quizzes', { title: 'Probe', mode: 'quiz', content: { questions: [question('all'), question('turns'), spoken, open] } });
  assert.equal(made.status, 200);
  const quizId = made.body.id;
  assert.equal((await browser(ctx).req('POST', '/api/trials', { quizId })).status, 401);
  assert.equal((await eva.req('POST', '/api/trials', { quizId })).status, 404); // privates Quiz

  const { code } = (await nils.req('POST', '/api/trials', { quizId })).body;
  assert.deepEqual((await nils.req('GET', '/api/rounds')).body, []);
  assert.equal((await eva.req('GET', `/api/join/${code}`)).status, 404);
  assert.equal((await eva.req('POST', `/api/join/${code}`, { name: 'Du' })).status, 404);
  await assert.rejects(eva.socket(code));

  const s = await nils.socket(code);
  const lead = (type, data = {}) => s.send(type, { ...data, as: 'gm' });
  const phase = (index, name) => s.until(() => s.state?.game?.index === index && s.state.game.phase === name);
  await phase(0, 'intro');
  assert.equal(s.state.game.question.text, undefined); // dieselbe Ansicht wie für Spieler
  assert.equal(s.state.paused, false);
  lead('open', { index: 0 }); await phase(0, 'question');
  assert.equal(s.state.game.solution, null);
  s.send('answer', { value: 1 }); lead('close'); await phase(0, 'reveal');
  lead('next', { index: 0 }); await phase(1, 'intro');
  lead('open', { index: 1 }); s.send('answer', { value: 0 }); await phase(1, 'reveal'); // falsch, niemand sonst ist dran
  lead('next', { index: 1 }); lead('open', { index: 2 }); s.send('buzz');
  await s.until(() => s.state.game.buzz);
  assert.equal(s.state.trial.solution, 'Paris');
  lead('judge', { playerId: s.state.me, correct: true }); await phase(2, 'reveal');
  lead('next', { index: 2 }); lead('open', { index: 3 }); s.send('answer', { value: 'blau' });
  lead('close'); await phase(3, 'judging');
  lead('judge', { playerId: s.state.me, correct: true }); lead('close'); await phase(3, 'reveal');
  lead('next', { index: 3 });
  await s.until(() => s.state.status === 'finished');
  assert.equal(s.state.leaderboard[0].score, 180);
  assert.deepEqual(s.errors, []);

  // Nichts gespeichert, und ein neuer Probelauf ersetzt den alten
  const files = (dir) => (fs.existsSync(path.join(ctx.dataDir, dir)) ? fs.readdirSync(path.join(ctx.dataDir, dir)) : []);
  assert.deepEqual([files('rounds'), files('results')], [[], []]);
  const again = (await nils.req('POST', '/api/trials', { quizId })).body.code;
  await s.until(() => s.gone === 'deleted');
  assert.equal((await nils.req('GET', `/api/join/${code}`)).status, 404);
  assert.equal((await nils.req('GET', `/api/join/${again}`)).body.joined, true);

  // In echten Runden darf ein Spieler sich nicht zum Quizmaster machen
  const round = (await nils.req('POST', '/api/rounds', { quizId })).body.code;
  await eva.req('POST', `/api/join/${round}`, { name: 'Eva' });
  const gm = await nils.socket(round, true); const player = await eva.socket(round);
  gm.send('start'); await player.until(() => player.state?.status === 'running');
  assert.equal(player.state.trial, undefined);
  player.send('open', { index: 0, as: 'gm' });
  await player.until(() => player.errors.length === 1);
  assert.equal(player.state.game.phase, 'intro');
});

test('Rückmeldung: mit Frage und Verlauf, ohne Zugangsdaten, nur für Admins', async (t) => {
  const ctx = await setup(t);
  const { gm: nils, code } = await hostRound(ctx, [question('buzzer'), question('all')]);
  await enroll(nils, secret('nils'));
  const eva = browser(ctx); await eva.req('POST', '/api/login', { name: 'eva', password: secret('eva') });
  const host = await nils.socket(code, true);
  const anna = await joinAs(ctx, code, 'Anna');
  const send = (b, extra = {}) => b.req('POST', '/api/feedback', { code, kind: 'bug', text: 'Buzzer klemmt', device: { width: 375, height: 812, dark: true, errors: ['TypeError: x', 5] }, ...extra });

  host.send('start'); await host.until((s) => s.state?.game);
  host.send('open', { index: 0 }); await anna.ws.until((s) => s.state?.game?.phase === 'question');
  anna.ws.send('buzz'); await host.until((s) => s.state.game.buzz);
  anna.ws.send('buzz'); await anna.ws.until((s) => s.errors.length);

  assert.equal((await send(browser(ctx))).status, 403);
  assert.equal((await send(eva, { gm: true })).status, 403); // nicht ihre Runde
  assert.equal((await send(anna.b, { text: ' ' })).status, 400);
  assert.equal((await send(anna.b, { text: 'x'.repeat(2001) })).status, 400);
  assert.equal((await send(anna.b, { kind: 'toString' })).status, 400);
  assert.equal((await send(anna.b)).status, 200);
  assert.equal((await send(nils, { gm: true, kind: 'idea', text: 'Mehr Konfetti' })).status, 200);

  assert.equal((await nils.req('GET', '/api/me')).body.feedback, 2);
  assert.equal((await eva.req('GET', '/api/me')).body.feedback, undefined);
  const list = (await nils.req('GET', '/api/admin')).body.feedback;
  assert.deepEqual(list.map((f) => [f.kind, f.from, f.question]).sort(), [['bug', 'Anna', 1], ['idea', 'nils', 1]]);
  const { id } = list.find((f) => f.kind === 'bug');
  const res = await nils.req('GET', `/api/admin/feedback/${id}`);
  const one = res.body;
  assert.deepEqual([one.question.content.correct, one.game.phase, one.round.players[0].name, one.device.errors[0]], [1, 'question', 'Anna', 'TypeError: x']);
  assert.ok(!/tokenHash|"device":"/.test(String(res.buffer)));
  assert.ok(one.log.some((e) => e.who === 'Quizmaster' && e.what === 'start'));
  assert.match(one.log.at(-1).error, /./); // der abgelehnte zweite Druck auf den Buzzer
  assert.deepEqual([one.log.at(-1).who, one.log.at(-1).what, one.log.at(-1).q], ['Anna', 'buzz', 1]);
  assert.ok(!anna.ws.raw.includes('"log"') && !host.raw.includes('"log"')); // Protokoll bleibt auf dem Server

  await nils.req('PUT', `/api/admin/feedback/${id}`, { done: true });
  assert.equal((await nils.req('GET', '/api/me')).body.feedback, 1);
  assert.equal((await nils.req('DELETE', `/api/admin/feedback/${id}`)).status, 200);
  assert.equal((await nils.req('GET', `/api/admin/feedback/${id}`)).status, 404);
  for (let i = 0; i < 8; i++) assert.equal((await send(anna.b)).status, 200);
  assert.equal((await send(anna.b)).status, 429);
});

test('Doodle: Striche gehen live an die anderen, ohne Rundenzustand und Protokoll', async (t) => {
  const ctx = await setup(t);
  const words = ['Elefant', 'Vulkan', 'Pizza', 'Regenschirm'];
  const { gm, code } = await hostRound(ctx, [{ content: { kind: 'doodle', text: 'Was ist das?', doodles: words }, settings: { points: 100, drawSeconds: 60 } }]);
  const host = await gm.socket(code, true);
  const anna = await joinAs(ctx, code, 'Anna'); const ben = await joinAs(ctx, code, 'Ben');
  host.send('start'); host.send('open', { index: 0 });
  await anna.ws.until((s) => s.state?.game?.phase === 'question');
  const word = anna.ws.state.game.solution;
  assert.ok(words.includes(word));
  await ben.ws.until((s) => s.state?.game?.phase === 'question');
  assert.ok(!words.some((w) => ben.ws.raw.includes(w)));
  anna.ws.send('ready'); await ben.ws.until((s) => s.state.game.doodle.running);

  const before = ben.ws.raw;
  anna.ws.send('draw', { op: 'start', c: 1, w: 0, p: [10, 10] });
  ben.ws.send('draw', { op: 'start', c: 1, w: 0, p: [99, 99] }); // zählt nicht
  for (let i = 0; i < 20; i++) anna.ws.send('draw', { op: 'move', p: [20 + i, 30] });
  await ben.ws.until((s) => s.live.length === 21); await host.until((s) => s.live.length === 21);
  assert.equal(ben.ws.raw, before);
  assert.equal(anna.ws.live.length, 0);
  assert.deepEqual([anna.ws.errors, ben.ws.errors], [[], []]);

  const late = await ben.b.socket(code); // neu geladen: Zeichnung ist noch da
  await late.until((s) => s.state);
  assert.equal(late.state.game.doodle.strokes[0].p.split(',').length, 42);
  ben.ws.send('buzz'); await host.until((s) => s.state.game.buzz);
  host.send('judge', { correct: true }); await ben.ws.until((s) => s.state.game.doodle.stage === 'done');
  assert.deepEqual(ben.ws.state.players.map((p) => p.score), [100, 100]);
  assert.equal(ben.ws.state.game.solution, word);
});

test('Lobby: Wahl zwischen 4 und 8 Spielern, zu kurze Fragen fallen vor dem Start auf', async (t) => {
  const ctx = await setup(t);
  const doodle = (n) => ({ content: { kind: 'doodle', text: 'Was ist das?', doodles: Array.from({ length: n }, (_, i) => `Wort ${i}`) }, settings: { points: 100, drawSeconds: 30 } });
  const { gm, quiz, code } = await hostRound(ctx, [doodle(4)]);
  const host = await gm.socket(code, true);
  await host.until((s) => s.state);
  assert.deepEqual([host.state.maxPlayers, host.state.sizes, host.state.shortages], [4, [4, 8], []]);
  const players = [];
  for (const n of ['A', 'B', 'C', 'D']) players.push(await joinAs(ctx, code, n));
  assert.match((await joinAs(ctx, code, 'E')).res.body.error, /voll/);
  players[0].ws.send('size', { max: 8 }); // Spieler dürfen das nicht
  await players[0].ws.until((s) => s.errors.length);
  host.send('size', { max: 5 }); await host.until((s) => s.errors.length === 1);
  host.send('size', { max: 8 }); await host.until((s) => s.state.maxPlayers === 8);
  assert.match(host.state.shortages[0], /Frage 1 \(Doodle\) hat nur 4 Wörter/);
  for (const n of ['E', 'F', 'G', 'H']) players.push(await joinAs(ctx, code, n));
  assert.match((await joinAs(ctx, code, 'I')).res.body.error, /voll/);
  await host.until((s) => s.state.players.length === 8);
  assert.ok(!('shortages' in players[7].ws.state));
  host.send('size', { max: 4 }); await host.until((s) => s.errors.length === 2);
  host.send('start'); await host.until((s) => s.errors.length === 3);
  assert.match(host.errors[2], /Ihr seid 8/);
  assert.equal(host.state.status, 'lobby');

  assert.equal((await gm.req('PUT', `/api/quizzes/${quiz.id}`, { title: 'Test', content: { questions: [doodle(8)] } })).status, 200);
  host.send('start'); await host.until((s) => s.state.status === 'running'); // übernimmt das ergänzte Quiz
  host.send('open', { index: 0 }); await host.until((s) => s.state.game.phase === 'question');
  assert.equal(host.state.game.doodle.steps, 8);
  host.send('step', { step: 0 }); await host.until((s) => s.state.game.doodle.step === 1);
  assert.equal((await gm.req('POST', `/api/rounds/${host.state.id}/restart`)).status, 200);
  await host.until((s) => s.state.status === 'lobby');
  assert.equal(host.state.maxPlayers, 8); // bleibt beim Neustart
});

test('Aktive Runden: andere Gamemaster sehen sie und können aus der Lobby mitspielen', async (t) => {
  const ctx = await setup(t);
  const { gm, quiz, code } = await hostRound(ctx, [question('all')]);
  const eva = browser(ctx);
  assert.equal((await eva.req('GET', '/api/rounds/active')).status, 401);
  await eva.req('POST', '/api/login', { name: 'eva', password: secret('eva') });
  const active = async (who = eva) => (await who.req('GET', '/api/rounds/active')).body;
  assert.deepEqual(await active(), []); // niemand verbunden
  const host = await gm.socket(code, true); await host.until((s) => s.state);
  assert.deepEqual(await active(), [{ title: 'Test', owner: 'nils', status: 'lobby', players: 0, maxPlayers: 4, question: 0, total: 1, joined: false, code }]);
  assert.deepEqual(await active(gm), []); // eigene stehen schon woanders
  await gm.req('POST', '/api/trials', { quizId: quiz.id });
  assert.equal((await active()).length, 1); // Probeläufe bleiben privat

  assert.equal((await eva.req('GET', `/api/join/${code}`)).body.name, 'eva'); // Vorschlag aus dem Account
  assert.equal((await eva.req('POST', `/api/join/${code}`, { name: 'Eva' })).status, 200);
  const player = await eva.socket(code); await player.until((s) => s.state);
  assert.deepEqual([player.state.role, (await active())[0].joined], ['player', true]);
  await assert.rejects(eva.socket(code, true)); // mitspielen heißt nicht leiten

  await ctx.app.users.setPassword('kim', secret('kim'));
  const kim = browser(ctx); await kim.req('POST', '/api/login', { name: 'kim', password: secret('kim') });
  assert.equal((await active(kim))[0].code, code);
  for (const n of ['B', 'C', 'D']) await joinAs(ctx, code, n);
  assert.deepEqual([(await active(kim))[0].players, 'code' in (await active(kim))[0]], [4, false]); // voll
  host.send('start'); await host.until((s) => s.state.status === 'running');
  assert.deepEqual([(await active(kim))[0].status, 'code' in (await active(kim))[0]], ['running', false]);
  assert.equal((await active())[0].code, code); // Eva darf zurück
});

test('Quizmaster spielt mit: eigener Platz, keine Lösung vorab, jeder bewertet sich selbst', async (t) => {
  const ctx = await setup(t);
  const spoken = (input) => ({ content: { kind: 'spoken', text: 'Hauptstadt?', solution: 'Paris' }, settings: { input, points: 50 } });
  const open = (input) => ({ content: { kind: 'open', text: 'Farbe?', solution: 'Blau' }, settings: { input, points: 30 } });
  const doodle = { content: { kind: 'doodle', text: 'Zeichnen', doodles: ['Haus', 'Vulkan', 'Elefant', 'Regenschirm'] }, settings: { input: 'doodle', points: 20, drawSeconds: 30 } };
  const { gm, code } = await hostRound(ctx, [spoken('buzzer'), open('buzzer'), spoken('turns'), open('all'), doodle, question('all')]);
  const [{ id }] = (await gm.req('GET', '/api/rounds')).body;
  const eva = browser(ctx);
  await eva.req('POST', '/api/login', { name: 'eva', password: secret('eva') });
  assert.equal((await eva.req('POST', `/api/rounds/${id}/seat`)).status, 404); // nur in der eigenen Runde

  const lobby = await gm.socket(code, true); await lobby.until((s) => s.state);
  assert.equal((await gm.req('POST', `/api/rounds/${id}/seat`)).status, 200);
  await lobby.until((s) => s.state.host);
  assert.deepEqual([lobby.state.players.length, lobby.state.players[0].name, lobby.state.players[0].online], [1, 'nils', true]);
  await gm.req('DELETE', `/api/rounds/${id}/seat`);
  await lobby.until((s) => !s.state.host && !s.state.players.length);
  await gm.req('POST', `/api/rounds/${id}/seat`);
  await eva.req('POST', `/api/join/${code}`, { name: 'Eva' });
  const e = await eva.socket(code);
  lobby.send('start'); await lobby.until((s) => s.state.status === 'running');
  assert.equal((await gm.req('DELETE', `/api/rounds/${id}/seat`)).status, 400); // nur in der Lobby
  const n = await gm.socket(code); await n.until((x) => x.state); lobby.close();
  await e.until((s) => s.state?.status === 'running' && !s.state.paused);
  assert.deepEqual([n.state.role, n.state.leads, e.state.leads], ['player', true, false]);

  const lead = (type, data = {}) => n.send(type, { ...data, as: 'gm' });
  const phase = (index, name) => Promise.all([n, e].map((s) => s.until(() => s.state.game?.index === index && s.state.game.phase === name)));
  const next = async (index) => { if (index) lead('next', { index: index - 1 }); await phase(index, 'intro'); lead('open', { index }); await phase(index, 'question'); };
  const secretIn = (s, word) => s.raw.includes(word);

  // Mündlich mit Buzzer: Eva sagt ihre Antwort, sieht nach und bewertet sich. Nils kennt die Lösung weiter nicht.
  await phase(0, 'intro');
  assert.equal(n.state.game.question.text, undefined);
  await next(0);
  e.send('open', { index: 0, as: 'gm' }); await e.until((s) => s.errors.length === 1); // Eva leitet nicht
  e.send('buzz'); await e.until((s) => s.state.game.judge);
  e.send('judge', { correct: true }); await e.until((s) => s.errors.length === 2); // erst nachsehen
  assert.ok(!secretIn(e, 'Paris'));
  n.send('look'); await n.until((s) => s.errors.length === 1); // nicht seine Antwort
  e.send('look'); await e.until((s) => s.state.game.judge.solution === 'Paris'); await n.until((s) => s.state.game.judge.looked);
  assert.ok(!secretIn(n, 'Paris'));
  e.send('judge', { correct: false }); await n.until((s) => !s.state.game.buzz);
  assert.ok(!secretIn(n, 'Paris'));
  n.send('buzz'); await n.until((s) => s.state.game.judge); n.send('look'); n.send('judge', { correct: true });
  await phase(0, 'reveal');
  assert.equal(n.state.players[0].score, 50);

  // Getippt mit Buzzer: Die Lösung kommt mit der Antwort
  await next(1);
  n.send('buzz'); await n.until((s) => s.state.game.buzz); assert.ok(!secretIn(n, 'Blau'));
  n.send('answer', { value: 'blau' }); await n.until((s) => s.state.game.judge?.solution === 'Blau'); await e.until((s) => s.state.game.buzz?.answer);
  assert.ok(!secretIn(e, 'Blau'));
  n.send('judge', { correct: true }); await phase(1, 'reveal');

  // Reihum: hängt jemand, geht es trotzdem weiter
  await next(2);
  const first = n.state.game.turn.playerId;
  if (first === n.state.me) lead('skip'); else lead('judge', { correct: false });
  await n.until((s) => s.state.game.turn?.playerId !== first);
  lead('close'); await phase(2, 'reveal');

  // Alle gleichzeitig: Erst wenn alle abgegeben haben, sieht der Quizmaster Antworten und Lösung
  await next(3);
  n.send('answer', { value: 'rot' }); e.send('answer', { value: 'BLAU' }); await n.until((s) => s.state.game.allAnswered);
  assert.ok(!secretIn(n, 'BLAU') && !secretIn(n, 'Blau'));
  lead('close'); await phase(3, 'judging');
  assert.deepEqual([n.state.game.solution, n.state.game.answers.length, e.state.game.solution, e.state.game.answers.length], ['Blau', 2, null, 1]);
  lead('judge', { playerId: n.state.me, correct: false }); lead('judge', { playerId: e.state.me, correct: true }); lead('close'); await phase(3, 'reveal');

  // Doodle: Wer zeichnet, kennt das Wort und entscheidet
  await next(4);
  for (const step of [0, 1]) {
    const [draws, guesses] = n.state.game.turn.playerId === n.state.me ? [n, e] : [e, n];
    await draws.until((s) => s.state.game.solution);
    const word = draws.state.game.solution;
    assert.ok(!secretIn(guesses, word));
    draws.send('ready'); await guesses.until((s) => s.state.game.doodle.stage === 'draw'); guesses.send('buzz');
    await draws.until((s) => s.state.game.judge?.solution === word); await guesses.until((s) => s.state.game.judge);
    assert.ok(!secretIn(guesses, word));
    draws.send('judge', { correct: true });
    await Promise.all([n, e].map((s) => s.until(() => s.state.game.doodle.stage === 'done')));
    lead('step', { step });
    if (!step) await Promise.all([n, e].map((s) => s.until(() => s.state.game.doodle.step === 1)));
  }
  await phase(4, 'reveal');
  await next(5); n.send('answer', { value: 1 }); lead('close'); await phase(5, 'reveal');
  lead('next', { index: 5 }); await n.until((s) => s.state.status === 'finished');
  assert.deepEqual(n.state.players.map((p) => [p.name, p.score]), [['nils', 50 + 30 + 40 + 100], ['Eva', 30 + 40]]);
  assert.equal((await gm.req('GET', '/api/ranking')).status, 200);

  // Geht der mitspielende Quizmaster, ist Pause
  await gm.req('POST', `/api/rounds/${id}/restart`); await n.until((s) => s.state.status === 'lobby');
  const again = await gm.socket(code, true); again.send('start'); await n.until((s) => s.state.status === 'running');
  again.close(); n.close(); await e.until((s) => s.state.paused);
});
