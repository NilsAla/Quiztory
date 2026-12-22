import test from 'node:test';
import assert from 'node:assert/strict';
import { quizMode as mode } from '../server/modes/quiz/index.js';

const gm = { role: 'gm' };
const P = (id) => ({ role: 'player', playerId: id });
const ctx = (ids = ['a', 'b', 'c'], now = 1000, offline = []) => ({
  now, players: ids.map((id) => ({ id, name: id, online: !offline.includes(id) })),
});
const options = (settings) => ({
  content: { kind: 'options', text: 'Hauptstadt?', options: ['Rom', 'Paris', 'Oslo', 'Bern'], correct: 1 },
  settings: { points: 100, ...settings },
});
const open = (settings) => ({
  content: { kind: 'open', text: 'Wer?', solution: 'Ada' }, settings: { points: 50, ...settings },
});
const quiz = (...questions) => mode.validate({ questions });
const act = (g, c, x, who, type, extra = {}) => mode.act(g, c, x, who, { type, ...extra });

test('Verdeckt: Spieler sehen weder Lösung noch fremde Antworten vor der Auflösung', () => {
  const c = quiz(options({ input: 'all' })); const x = ctx(); const g = mode.start(c, x);
  act(g, c, x, P('a'), 'answer', { value: 1 });
  act(g, c, x, P('b'), 'answer', { value: 0 });
  const v = mode.view(g, c, x, P('b'));
  assert.equal(v.solution, null);
  assert.deepEqual(v.answers, [{ playerId: 'b', value: 0, correct: null }]);
  assert.ok(!JSON.stringify(v).includes('"correct":1'));
  assert.equal(mode.view(g, c, x, gm).solution, 1);
  assert.equal(mode.view(g, c, x, gm).allAnswered, false);
  act(g, c, x, gm, 'close');
  assert.deepEqual(g.scores, { a: 100, b: 0, c: 0 });
  assert.equal(mode.view(g, c, x, P('b')).answers.length, 2);
});

test('Verdeckt: Ändern nur, wenn erlaubt', () => {
  const c = quiz(options({ input: 'all' }), options({ input: 'all', editable: true })); const x = ctx(); const g = mode.start(c, x);
  act(g, c, x, P('a'), 'answer', { value: 0 });
  assert.throws(() => act(g, c, x, P('a'), 'answer', { value: 1 }), /schon abgegeben/);
  act(g, c, x, gm, 'close'); act(g, c, x, gm, 'next', { index: 0 });
  act(g, c, x, P('a'), 'answer', { value: 0 }); act(g, c, x, P('a'), 'answer', { value: 1 });
  act(g, c, x, gm, 'close');
  assert.equal(g.scores.a, 100);
});

test('Verdeckt offen: Quizmaster muss alle bewerten', () => {
  const c = quiz(open({ input: 'all' })); const x = ctx(); const g = mode.start(c, x);
  act(g, c, x, P('a'), 'answer', { value: 'ada' }); act(g, c, x, P('b'), 'answer', { value: 'Bob' });
  act(g, c, x, gm, 'close');
  assert.equal(g.phase, 'judging');
  assert.throws(() => act(g, c, x, gm, 'close'), /zuerst alle/);
  assert.throws(() => act(g, c, x, gm, 'judge', { playerId: '__proto__', correct: true }), /nichts zu bewerten/);
  act(g, c, x, gm, 'judge', { playerId: 'a', correct: true });
  assert.equal(mode.view(g, c, x, P('a')).answers[0].correct, null);
  act(g, c, x, gm, 'judge', { playerId: 'b', correct: false });
  act(g, c, x, gm, 'close');
  assert.deepEqual(g.scores, { a: 50, b: 0, c: 0 });
});

test('Buzzer: Erster sperrt, 3 Sekunden, falsche Antwort gibt frei', () => {
  const c = quiz(options({ input: 'buzzer', penalty: true })); const x = ctx(); const g = mode.start(c, x);
  assert.throws(() => act(g, c, x, P('a'), 'answer', { value: 1 }), /nicht dran/);
  act(g, c, x, P('a'), 'buzz');
  assert.throws(() => act(g, c, x, P('b'), 'buzz'), /schneller/);
  assert.throws(() => act(g, c, x, P('b'), 'answer', { value: 1 }), /nicht dran/);
  assert.equal(mode.view(g, c, x, P('c')).buzz.remainingMs, 3000);
  act(g, c, x, P('a'), 'answer', { value: 0 });
  assert.equal(g.scores.a, -100);
  assert.equal(g.phase, 'question');
  assert.throws(() => act(g, c, x, P('a'), 'buzz'), /schon deinen Versuch/);
  act(g, c, x, P('b'), 'buzz');
  act(g, c, x, P('b'), 'answer', { value: 1 });
  assert.equal(g.scores.b, 100);
  assert.equal(g.phase, 'reveal');
});

test('Buzzer: Zeit abgelaufen gibt frei, alle verbraucht beendet die Frage', () => {
  const c = quiz(options({ input: 'buzzer' })); const x = ctx(['a', 'b']); const g = mode.start(c, x);
  act(g, c, x, P('a'), 'buzz');
  assert.throws(() => act(g, c, ctx(['a', 'b'], 9000), P('a'), 'answer', { value: 1 }), /Zeit ist um/);
  assert.equal(mode.deadline(g, c), 1000 + 3000 + 400);
  mode.expire(g, c, x);
  assert.equal(g.phase, 'question'); assert.equal(g.buzz, null); assert.equal(g.scores.a, 0);
  act(g, c, x, P('b'), 'buzz'); act(g, c, x, P('b'), 'answer', { value: 3 });
  assert.equal(g.phase, 'reveal');
});

test('Buzzer offen: Timer stoppt nach der Antwort, Quizmaster bewertet', () => {
  const c = quiz(open({ input: 'buzzer' })); const x = ctx(); const g = mode.start(c, x);
  act(g, c, x, P('a'), 'buzz');
  assert.throws(() => act(g, c, x, gm, 'close'), /Warte/);
  act(g, c, x, P('a'), 'answer', { value: 'Ada' });
  assert.equal(mode.deadline(g, c), null);
  act(g, c, x, gm, 'judge', { correct: true });
  assert.equal(g.scores.a, 50);
});

test('Buzzer: Neustart nimmt den laufenden Versuch zurück', () => {
  const c = quiz(options({ input: 'buzzer', penalty: true })); const x = ctx(); const g = mode.start(c, x);
  act(g, c, x, P('a'), 'buzz'); mode.recover(g, c);
  assert.equal(g.buzz, null); assert.equal(g.scores.a, 0);
  act(g, c, x, P('a'), 'buzz');
});

test('Reihum: Falsch geht weiter, Reihenfolge läuft über Fragen', () => {
  const c = quiz(options({ input: 'turns' }), options({ input: 'turns' })); const x = ctx(); const g = mode.start(c, x);
  assert.equal(g.turn.playerId, 'a');
  assert.throws(() => act(g, c, x, P('b'), 'answer', { value: 1 }), /nicht dran/);
  act(g, c, x, P('a'), 'answer', { value: 0 });
  act(g, c, x, P('b'), 'answer', { value: 1 });
  assert.equal(g.phase, 'reveal'); assert.equal(g.scores.b, 100);
  act(g, c, x, gm, 'next', { index: 0 });
  assert.equal(g.turn.playerId, 'c');
});

test('Reihum: Getrennte auslassen, überspringen ohne Abzug, danach Ende', () => {
  const c = quiz(options({ input: 'turns', penalty: true })); const x = ctx(['a', 'b', 'c'], 1000, ['b']); const g = mode.start(c, x);
  act(g, c, x, P('a'), 'answer', { value: 0 });
  assert.equal(g.turn.playerId, 'c');
  act(g, c, x, gm, 'skip');
  assert.equal(g.turn.playerId, 'b');
  act(g, c, x, gm, 'skip');
  assert.equal(g.phase, 'reveal');
  assert.deepEqual(g.scores, { a: -100, b: 0, c: 0 });
});

test('Weiter: Doppelklick überspringt nichts, letzte Frage beendet', () => {
  const c = quiz(options({ input: 'all' }), options({ input: 'all' })); const x = ctx(); const g = mode.start(c, x);
  act(g, c, x, gm, 'close'); act(g, c, x, gm, 'next', { index: 0 });
  assert.throws(() => act(g, c, x, gm, 'next', { index: 0 }));
  act(g, c, x, gm, 'close'); act(g, c, x, gm, 'next', { index: 1 });
  assert.equal(g.over, true);
});

test('Spieler können keine Quizmaster-Aktionen auslösen', () => {
  for (const input of ['all', 'buzzer', 'turns']) {
    const c = quiz(options({ input })); const x = ctx(); const g = mode.start(c, x);
    for (const type of ['close', 'judge', 'next', 'skip']) assert.throws(() => act(g, c, x, P('a'), type));
  }
});

test('Prüfung lehnt kaputte Quizze ab', () => {
  assert.throws(() => mode.validate({ questions: [] }), /mindestens eine/);
  assert.throws(() => mode.validate(null), /mindestens eine/);
  assert.throws(() => quiz({ ...options({ input: 'all' }), content: { kind: 'options', text: 'x', options: ['a', 'A'], correct: 0 } }), /doppelt/);
  assert.throws(() => quiz(options({ input: 'hack' })), /Antwortart/);
  assert.throws(() => quiz(options({ input: 'all', points: -5 })), /Punkte/);
});
