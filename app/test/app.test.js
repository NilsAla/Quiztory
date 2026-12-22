// Testet den echten Server über HTTP und WebSocket mit einem Wegwerf-Ordner.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import WebSocket from 'ws';
import { config } from '../server/config.js';
import { createApp } from '../server/app.js';
import { leaderboard } from '../server/rounds.js';

const secret = (n) => `test-${n}-passwort`;
const question = (input, extra = {}) => ({
  content: { kind: 'options', text: 'Frage?', options: ['A', 'B', 'C'], correct: 1 },
  settings: { input, points: 100, ...extra },
});

async function setup(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quiztory-'));
  const ctx = { dataDir };
  ctx.boot = async () => {
    ctx.app = createApp({ ...config, dataDir, publicUrl: '', trustProxy: false });
    await new Promise((r) => ctx.app.server.listen(0, '127.0.0.1', r));
    ctx.host = `127.0.0.1:${ctx.app.server.address().port}`;
  };
  await ctx.boot();
  await ctx.app.users.setPassword('nils', secret('nils'));
  await ctx.app.users.setPassword('eva', secret('eva'));
  t.after(async () => { await ctx.app.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  return ctx;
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
      const s = { state: null, errors: [], gone: null, raw: '' };
      const waiters = new Set();
      ws.on('message', (d) => {
        const m = JSON.parse(d);
        if (m.type === 'state') { s.state = m.state; s.raw = String(d); }
        if (m.type === 'error') s.errors.push(m.message);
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
