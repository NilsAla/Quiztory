import test from 'node:test';
import assert from 'node:assert/strict';
import { quizMode } from '../server/modes/quiz/index.js';

const gm = { role: 'gm' };
// Die meisten Tests interessieren sich nicht für die Ankündigung und geben die Frage sofort frei.
const release = (g, c, x) => { if (!g.over && g.phase === 'intro') quizMode.act(g, c, x, gm, { type: 'open', index: g.index }); };
const mode = {
  ...quizMode,
  start(c, x) { const g = quizMode.start(c, x); release(g, c, x); return g; },
  act(g, c, x, who, action) { quizMode.act(g, c, x, who, action); release(g, c, x); },
};
const P = (id) => ({ role: 'player', playerId: id });
const ctx = (ids = ['a', 'b', 'c'], now = 1000, offline = []) => ({
  now, gmOnline: true, players: ids.map((id) => ({ id, name: id, online: !offline.includes(id) })),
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
  mode.expire(g, c, ctx(['a', 'b'], 4400));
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

const IMG = { id: '11111111-1111-4111-8111-111111111111', width: 800, height: 600 };
const pictureQuiz = (type = 'top', extra = {}) => mode.validate({ questions: [{
  content: { kind: 'spoken', text: 'Was ist das?', solution: 'Turm', image: { id: IMG.id } },
  settings: { input: 'buzzer', points: 100, effect: { type, seconds: 23 }, ...extra },
}] }, { findImage: (id) => (id === IMG.id ? IMG : null) });
const at = (now, gmOnline = true) => ({ ...ctx(['a', 'b'], now), gmOnline });

test('Bild: deckt Schritt für Schritt auf, hält beim Buzzern an und läuft danach weiter', () => {
  const c = pictureQuiz(); const g = mode.start(c, at(0)); // 23 s, 24 Stufen: jede Sekunde eine
  assert.equal(mode.view(g, c, at(0), P('a')).image.stage, 0);
  assert.equal(mode.deadline(g, c), 1000);
  mode.expire(g, c, at(1000));
  mode.expire(g, c, at(2000));
  assert.equal(mode.view(g, c, at(2000), P('a')).image.stage, 2);
  act(g, c, at(2500), P('a'), 'buzz');
  assert.equal(mode.deadline(g, c), null); // mündlich: kein Timer, Bild steht
  act(g, c, at(60_000), gm, 'judge', { correct: false });
  assert.equal(mode.view(g, c, at(60_000), P('a')).image.stage, 2);
  assert.equal(mode.deadline(g, c), 60_500);
  act(g, c, at(60_100), P('b'), 'buzz');
  act(g, c, at(61_000), gm, 'judge', { correct: true });
  assert.equal(g.scores.b, 100);
  assert.equal(mode.view(g, c, at(61_000), P('a')).image.stage, 23); // aufgelöst: ganzes Bild
});

test('Bild: Spieler bekommen nur schon erlaubte Stufen', () => {
  const c = pictureQuiz('blur'); const g = mode.start(c, at(0));
  assert.equal(mode.image(g, c, P('a'), 0, 0).stage, 0);
  assert.equal(mode.image(g, c, P('a'), 0, 1), null);
  assert.equal(mode.image(g, c, P('a'), 1, 0), null);
  assert.equal(mode.image(g, c, gm, 0, 23).stage, 23);
});

test('Bild: ohne Quizmaster und nach Neustart steht das Aufdecken still', () => {
  const c = pictureQuiz('left'); const g = mode.start(c, at(0));
  mode.sync(g, c, at(3000, false));
  assert.equal(mode.deadline(g, c), null);
  mode.recover(g, c);
  mode.sync(g, c, at(99_000));
  assert.equal(mode.view(g, c, at(99_000), P('a')).image.stage, 3);
});

test('Mündlich: Spieler können nichts eintippen, geht nicht mit "alle gleichzeitig"', () => {
  const c = pictureQuiz(); const g = mode.start(c, at(0));
  act(g, c, at(1), P('a'), 'buzz');
  assert.throws(() => act(g, c, at(2), P('a'), 'answer', { value: 'Turm' }));
  assert.throws(() => pictureQuiz('top', { input: 'all' }), /Mündlich/);
  assert.throws(() => pictureQuiz('hack'), /Bildeffekt/);
  assert.throws(() => pictureQuiz('top', { effect: { type: 'top', seconds: 1 } }), /Sekunden/);
  assert.equal(pictureQuiz('none').questions[0].settings.effect.type, 'none');
});

test('Mündlich reihum: Quizmaster bewertet die Person, die dran ist', () => {
  const c = pictureQuiz('top', { input: 'turns' }); const g = mode.start(c, at(0));
  act(g, c, at(1), gm, 'judge', { correct: false });
  assert.equal(g.turn.playerId, 'b');
  act(g, c, at(2), gm, 'judge', { correct: true });
  assert.equal(g.scores.b, 100);
});

test('Buzzer: Antwortzeit ist pro Frage einstellbar', () => {
  const c = quiz(options({ input: 'buzzer', answerSeconds: 8 })); const x = ctx(); const g = mode.start(c, x);
  act(g, c, x, P('a'), 'buzz');
  assert.equal(mode.deadline(g, c), 1000 + 8000 + 400);
  assert.equal(mode.view(g, c, x, P('b')).buzz.totalMs, 8000);
  const seconds = (q) => quiz(q).questions[0].settings.answerSeconds;
  assert.equal(seconds(options({ input: 'buzzer' })), 3);
  assert.equal(seconds(open({ input: 'buzzer' })), 15);
  assert.equal(seconds(options({ input: 'all', answerSeconds: 9 })), undefined);
  for (const bad of [0, 1, 61, 2.5, '5']) {
    assert.throws(() => quiz(options({ input: 'buzzer', answerSeconds: bad })), /Sekunden möglich/);
  }
});

test('Buzzer: Runden von vor dem Regler laufen mit 3 Sekunden weiter', () => {
  const c = quiz(options({ input: 'buzzer' })); delete c.questions[0].settings.answerSeconds;
  const x = ctx(); const g = mode.start(c, x);
  act(g, c, x, P('a'), 'buzz');
  assert.equal(mode.deadline(g, c), 4400);
});

test('Mündlich mit Zeit: Timer ist sichtbar, wirft aber niemanden raus', () => {
  const c = pictureQuiz('none', { answerSeconds: 5 }); const g = mode.start(c, at(0));
  act(g, c, at(0), P('a'), 'buzz');
  assert.equal(mode.view(g, c, at(1000), P('b')).buzz.remainingMs, 4000);
  assert.equal(mode.deadline(g, c), null);
  act(g, c, at(9000), gm, 'judge', { correct: true });
  assert.equal(g.scores.a, 100);
});

test('Ankündigung: Spieler sehen nur die Art der Frage und können noch nichts tun', () => {
  const c = pictureQuiz('blur'); const g = quizMode.start(c, at(0));
  assert.equal(g.phase, 'intro');
  const v = quizMode.view(g, c, at(0), P('a'));
  assert.equal(v.question.input, 'buzzer'); assert.equal(v.question.kind, 'spoken'); assert.equal(v.hasImage, true);
  assert.ok(!JSON.stringify(v).includes('Was ist das')); assert.ok(!JSON.stringify(v).includes('Turm'));
  assert.equal(v.image, null);
  assert.equal(quizMode.image(g, c, P('a'), 0, 0), null);
  assert.equal(quizMode.view(g, c, at(0), gm).question.text, 'Was ist das?');
  assert.throws(() => quizMode.act(g, c, at(1), P('a'), { type: 'buzz' }), /kommt gleich/);
  assert.throws(() => quizMode.act(g, c, at(1), P('a'), { type: 'open', index: 0 }), /kommt gleich/);
  for (const type of ['close', 'judge', 'skip', 'next']) {
    assert.throws(() => quizMode.act(g, c, at(1), gm, { type, index: 0, correct: true }), /Zeig zuerst/);
  }
});

test('Ankündigung: Antwortoptionen bleiben verborgen, Bild läuft erst ab der Freigabe', () => {
  const o = quiz(options({ input: 'all' })); const og = quizMode.start(o, ctx());
  assert.ok(!JSON.stringify(quizMode.view(og, o, ctx(), P('a'))).includes('Paris'));

  const c = pictureQuiz(); const g = quizMode.start(c, at(0));
  assert.equal(quizMode.deadline(g, c), null);
  quizMode.act(g, c, at(30_000), gm, { type: 'open', index: 0 });
  assert.equal(quizMode.view(g, c, at(30_000), P('a')).image.stage, 0);
  assert.equal(quizMode.deadline(g, c), 31_000);
  assert.throws(() => quizMode.act(g, c, at(30_100), gm, { type: 'open', index: 0 }), /schon offen/);
});

test('Ankündigung: kommt vor jeder Frage, bei Reihum steht schon fest, wer anfängt', () => {
  const c = quiz(options({ input: 'turns' }), options({ input: 'turns' })); const x = ctx(); const g = quizMode.start(c, x);
  assert.equal(quizMode.view(g, c, x, P('b')).turn.playerId, 'a');
  quizMode.act(g, c, x, gm, { type: 'open', index: 0 });
  assert.equal(g.turn.playerId, 'a');
  quizMode.act(g, c, x, P('a'), { type: 'answer', value: 1 });
  quizMode.act(g, c, x, gm, { type: 'next', index: 0 });
  assert.equal(g.phase, 'intro'); assert.equal(g.turn.playerId, 'b');
});

const SONG = { id: '22222222-2222-4222-8222-222222222222', name: 'Geheimer Titel', durationMs: 12_000 };
const songQuiz = (extra = {}, kind = 'spoken') => mode.validate({ questions: [{
  content: { kind, text: 'Welcher Song?', solution: 'Lösungslied', options: ['a', 'b'], correct: 0, audio: { id: SONG.id } },
  settings: { input: 'buzzer', points: 100, snippetSeconds: 5, answerSeconds: 10, ...extra },
}] }, { findSong: (id) => (id === SONG.id ? SONG : null) });
const LEAD = 800;

test('Song: spielt pro Klick ein Stück, hält beim Buzzern an und macht dort weiter', () => {
  const c = songQuiz(); const g = mode.start(c, at(0));
  assert.throws(() => act(g, c, at(0), P('a'), 'buzz'), /bis der Song läuft/);
  assert.throws(() => act(g, c, at(0), P('a'), 'play'));
  act(g, c, at(0), gm, 'play');
  assert.equal(mode.deadline(g, c), LEAD + 5000);
  assert.throws(() => act(g, c, at(100), gm, 'play'), /läuft schon/);
  mode.expire(g, c, at(LEAD + 5000));
  assert.equal(g.song.startsAt, null); assert.equal(g.song.position, 5000);

  act(g, c, at(10_000), gm, 'play');
  act(g, c, at(10_000 + LEAD + 2000), P('a'), 'buzz');
  assert.equal(g.song.startsAt, null); assert.equal(g.song.position, 7000);
  assert.throws(() => act(g, c, at(13_000), gm, 'play'), /antwortet/);
  act(g, c, at(14_000), gm, 'judge', { correct: false });
  assert.equal(g.phase, 'question'); assert.equal(g.scores.a, 0);
  assert.throws(() => act(g, c, at(14_000), P('a'), 'buzz'), /schon deinen Versuch/);

  act(g, c, at(15_000), gm, 'play');
  assert.deepEqual([g.song.from, g.song.to], [7000, 12_000]); // Ende des Songs
  mode.expire(g, c, at(15_000 + LEAD + 5000));
  act(g, c, at(30_000), gm, 'play');
  assert.equal(g.song.from, 0); // wieder von vorn
  act(g, c, at(31_000), P('b'), 'buzz');
  assert.equal(g.scores.b, 0); // Punkte erst nach der Bewertung
  act(g, c, at(32_000), gm, 'judge', { correct: true });
  assert.equal(g.scores.b, 100); assert.equal(g.phase, 'reveal');
});

test('Song: immer von vorne, jedes Mal ein Stück länger', () => {
  const c = songQuiz({ fromStart: true }); const g = mode.start(c, at(0));
  const clip = () => [g.song.from, g.song.to];
  const nextOf = (t) => mode.view(g, c, at(t), gm).song.next;
  act(g, c, at(0), gm, 'play'); assert.deepEqual(clip(), [0, 5000]);
  mode.expire(g, c, at(LEAD + 5000));
  assert.deepEqual(nextOf(6000), { from: 0, lengthMs: 10_000 });

  act(g, c, at(10_000), gm, 'play'); assert.deepEqual(clip(), [0, 10_000]);
  act(g, c, at(10_000 + LEAD + 2000), P('a'), 'buzz'); // unterbrochen, noch keine 10 Sekunden gehört
  assert.equal(g.song.position, 5000);
  act(g, c, at(14_000), gm, 'judge', { correct: false });
  act(g, c, at(20_000), gm, 'play'); assert.deepEqual(clip(), [0, 10_000]);
  mode.expire(g, c, at(20_000 + LEAD + 10_000));

  for (const t of [40_000, 60_000]) { // der Song ist nur 12 Sekunden lang
    act(g, c, at(t), gm, 'play'); assert.deepEqual(clip(), [0, 12_000]);
    mode.expire(g, c, at(t + LEAD + 12_000));
  }
  assert.equal(songQuiz().questions[0].settings.fromStart, false);
});

test('Song: Minuspunkte nur, wenn eingestellt', () => {
  const c = songQuiz({ penalty: true }); const g = mode.start(c, at(0));
  act(g, c, at(0), gm, 'play'); act(g, c, at(1000), P('a'), 'buzz');
  act(g, c, at(2000), gm, 'judge', { correct: false });
  assert.equal(g.scores.a, -100);
});

test('Song: Ausschnitt gibt es nur, während er läuft, und für Spieler nur bei "allen Geräten"', () => {
  const c = songQuiz(); const g = mode.start(c, at(0));
  assert.equal(mode.song(g, c, gm, 0, 0), null);
  act(g, c, at(0), gm, 'play');
  assert.deepEqual(mode.song(g, c, gm, 0, 1), { id: SONG.id, from: 0, to: 5000 });
  assert.equal(mode.song(g, c, P('a'), 0, 1), null);
  act(g, c, at(1), gm, 'speaker', { everywhere: true });
  assert.equal(mode.song(g, c, P('a'), 0, 1).to, 5000);
  assert.equal(mode.song(g, c, P('a'), 0, 2), null);
  assert.throws(() => act(g, c, at(1), P('a'), 'speaker', { everywhere: false }));
  const seen = JSON.stringify(mode.view(g, c, at(1), P('a')));
  for (const secret of [SONG.id, SONG.name, 'Lösungslied']) assert.ok(!seen.includes(secret));
  act(g, c, at(2000), P('a'), 'buzz');
  assert.equal(mode.song(g, c, P('b'), 0, 1), null);
});

test('Song: ohne Quizmaster und nach Neustart ist Ruhe, Auflösen stoppt', () => {
  const c = songQuiz(); const g = mode.start(c, at(0));
  act(g, c, at(0), gm, 'play');
  mode.sync(g, c, at(LEAD + 1000, false));
  assert.equal(g.song.startsAt, null); assert.equal(g.song.position, 1000);
  act(g, c, at(5000), gm, 'play'); mode.recover(g, c);
  assert.equal(g.song.startsAt, null); assert.equal(g.song.position, 1000);
  act(g, c, at(9000), gm, 'play'); act(g, c, at(9500), gm, 'close');
  assert.equal(mode.deadline(g, c), null); assert.equal(g.phase, 'reveal');
});

test('Song: Prüfung', () => {
  assert.throws(() => songQuiz({ input: 'turns' }), /nur mit Buzzer/);
  assert.throws(() => songQuiz({}, 'options'), /nur mit Buzzer/);
  for (const bad of [0, 31, 1.5, undefined]) assert.throws(() => songQuiz({ snippetSeconds: bad }), /Pro Klick/);
  assert.throws(() => mode.validate({ questions: [{ content: { kind: 'spoken', text: 'x', solution: 'y', audio: { id: 'weg' } }, settings: { input: 'buzzer', points: 1 } }] }), /Song gibt es nicht/);
});

const estimate = (solution, extra = {}) => ({
  content: { kind: 'estimate', text: 'Wie hoch ist der Eiffelturm in Metern?', solution }, settings: { input: 'all', points: 100, ...extra },
});

test('Schätzen: wer am nächsten dran ist, bekommt die Punkte', () => {
  const c = quiz(estimate(330)); const x = ctx(); const g = mode.start(c, x);
  act(g, c, x, P('a'), 'answer', { value: '300' });
  act(g, c, x, P('b'), 'answer', { value: '350' });
  assert.equal(mode.view(g, c, x, P('b')).solution, null);
  assert.equal(mode.view(g, c, x, P('b')).answers.length, 1);
  act(g, c, x, gm, 'close');
  assert.equal(g.phase, 'reveal'); // ohne Bewerten
  assert.deepEqual(g.scores, { a: 0, b: 100, c: 0 });
});

test('Schätzen: gleicher Abstand gewinnt gemeinsam, auch bei Kommazahlen; ohne Tipps passiert nichts', () => {
  const c = quiz(estimate('0,3'), estimate(10)); const x = ctx(); const g = mode.start(c, x);
  act(g, c, x, P('a'), 'answer', { value: '0,1' }); act(g, c, x, P('b'), 'answer', { value: '0,5' });
  act(g, c, x, P('c'), 'answer', { value: '-9' });
  act(g, c, x, gm, 'close');
  assert.deepEqual(g.scores, { a: 100, b: 100, c: 0 });
  act(g, c, x, gm, 'next', { index: 0 }); act(g, c, x, gm, 'close');
  assert.equal(g.phase, 'reveal'); assert.deepEqual(g.scores, { a: 100, b: 100, c: 0 });
});

test('Schätzen: versteht deutsche Zahlen und lehnt anderes ab', () => {
  const read = { '1500': 1500, '1.500': 1500, '1.234.567': 1234567, '1.500,5': 1500.5, '2,5': 2.5, '2.5': 2.5, ' 12 000 ': 12000, '-3': -3, '−3': -3, 1989: 1989 };
  for (const [text, n] of Object.entries(read)) assert.equal(quiz(estimate(text)).questions[0].content.solution, n, text);
  const c = quiz(estimate(1)); const x = ctx(); const g = mode.start(c, x);
  for (const bad of ['', 'viel', '12 km', '1,2,3', '1e5', 'Infinity', NaN, null, {}, '9'.repeat(20)]) {
    assert.throws(() => act(g, c, x, P('a'), 'answer', { value: bad }), /nur eine Zahl/, String(bad));
  }
  assert.throws(() => quiz(estimate('hoch')), /muss eine Zahl/);
  assert.throws(() => quiz(estimate(1, { input: 'buzzer' })), /immer alle/);
});

// ---------- Hinweise, Sortieren, Früher oder später
const hintQuestion = (settings) => ({
  content: { kind: 'spoken', text: 'Wer wird gesucht?', solution: 'Elvis', hints: ['Musiker', 'Aus Tupelo', 'The King'] },
  settings: { input: 'buzzer', points: 100, ...settings },
});

test('Hinweise: jeder Tipp kostet 20 %, wer falsch liegt, ist raus', () => {
  const c = quiz(hintQuestion({ penalty: true })); const x = ctx(); const g = mode.start(c, x);
  const v = (who) => mode.view(g, c, x, who).hints;
  assert.deepEqual(v(P('a')), { total: 3, worth: 100, nextWorth: 80, shown: ['Musiker'] });
  assert.deepEqual(v(gm).rest, ['Aus Tupelo', 'The King']);
  assert.throws(() => act(g, c, x, P('a'), 'hint'), /geht gerade nicht/);
  act(g, c, x, P('a'), 'buzz');
  assert.throws(() => act(g, c, x, gm, 'hint'), /antwortet jemand/);
  act(g, c, x, gm, 'judge', { correct: false });
  assert.equal(g.scores.a, -100);
  act(g, c, x, gm, 'hint'); act(g, c, x, gm, 'hint');
  assert.throws(() => act(g, c, x, gm, 'hint'), /letzte Tipp/);
  assert.throws(() => act(g, c, x, P('a'), 'buzz'), /schon deinen Versuch/);
  act(g, c, x, P('b'), 'buzz'); act(g, c, x, gm, 'judge', { correct: true });
  assert.deepEqual(g.scores, { a: -100, b: 60, c: 0 });
  assert.equal(g.phase, 'reveal');
});

test('Hinweise: in der Ankündigung und nach dem Auflösen', () => {
  const c = quiz(hintQuestion()); const x = ctx(); const g = quizMode.start(c, x);
  const v = (who) => quizMode.view(g, c, x, who);
  assert.deepEqual(v(P('a')).hints.shown, []);
  assert.ok(!JSON.stringify(v(P('a'))).includes('Tupelo'));
  quizMode.act(g, c, x, gm, { type: 'open', index: 0 }); quizMode.act(g, c, x, gm, { type: 'close' });
  assert.equal(v(P('a')).hints.shown.length, 3);
  assert.throws(() => quiz(hintQuestion({ input: 'turns' })), /nur mit Buzzer/);
  assert.throws(() => quiz({ ...hintQuestion(), content: { ...hintQuestion().content, hints: ['a', 'b'] } }), /3 bis 5 Tipps/);
});

const orderQuestion = (settings) => ({ content: { kind: 'order', text: 'Älteste zuerst', items: ['Rom', 'Köln', 'Berlin', 'Brasília'] }, settings: { input: 'all', points: 100, ...settings } });

test('Sortieren: alle sehen dieselbe gemischte Liste, Punkte anteilig', () => {
  const c = quiz(orderQuestion()); const x = ctx(); const g = mode.start(c, x);
  const items = mode.view(g, c, x, P('a')).order.items;
  assert.deepEqual([...items].sort(), [...c.questions[0].content.items].sort());
  assert.notDeepEqual(items, c.questions[0].content.items);
  assert.deepEqual(mode.view(g, c, x, P('b')).order.items, items);
  assert.equal(mode.view(g, c, x, P('a')).solution, null);
  const place = (...names) => names.map((n) => items.indexOf(n));
  for (const value of [[0, 1, 2], [0, 0, 1, 2], [0, 1, 2, 4], 'x', null]) assert.throws(() => act(g, c, x, P('a'), 'answer', { value }), /Reihenfolge/);
  act(g, c, x, P('a'), 'answer', { value: place('Rom', 'Köln', 'Berlin', 'Brasília') });
  act(g, c, x, P('b'), 'answer', { value: place('Rom', 'Berlin', 'Köln', 'Brasília') });
  assert.equal(mode.view(g, c, x, P('b')).answers[0].right, undefined);
  act(g, c, x, gm, 'close');
  assert.deepEqual(g.scores, { a: 100, b: 50, c: 0 });
  assert.deepEqual(mode.view(g, c, x, P('c')).answers.map((a) => [a.playerId, a.right, a.correct, a.points]), [['a', 4, true, 100], ['b', 2, false, 50]]);
  assert.deepEqual(mode.view(g, c, x, P('c')).solution, ['Rom', 'Köln', 'Berlin', 'Brasília']);
});

test('Sortieren: Prüfung', () => {
  const bad = (content, settings) => () => quiz({ content: { ...orderQuestion().content, ...content }, settings: { ...orderQuestion().settings, ...settings } });
  assert.throws(bad({ items: ['a', 'b'] }), /3 bis 6/);
  assert.throws(bad({ items: ['a', 'A', 'b'] }), /doppelt/);
  assert.throws(bad({ items: ['a', ' ', 'b'] }), /Eintrag 2 fehlt/);
  assert.throws(bad({}, { input: 'buzzer' }), /immer alle/);
});

const chainQuestion = (n = 7, settings = {}) => ({
  content: { kind: 'chain', text: 'Gestorben?', words: 'time', entries: [['Elvis', 1977], ['Freddie', 1991], ['Lennon', 1980], ['Bowie', 2016], ['Prince', '2016'], ['Hendrix', 1970], ['Cobain', 1994], ['Amy', 2011]].slice(0, n + 1).map(([label, number]) => ({ label, number })) },
  settings: { points: 50, ...settings },
});

test('Früher oder später: reihum, nur volle Durchgänge, vergleicht mit dem davor', () => {
  const c = quiz(chainQuestion(7, { penalty: true })); const x = ctx(); const g = mode.start(c, x);
  const v = (who = P('a')) => mode.view(g, c, x, who);
  const tick = () => { assert.equal(mode.deadline(g, c), x.now + 2600); x.now += 2600; mode.expire(g, c, x); };
  assert.equal(v().chain.steps, 6); // 7 Einträge, 3 Spieler
  assert.deepEqual([v().chain.anchor.label, v().chain.item, v(gm).chain.item.number], ['Elvis', { label: 'Freddie', number: null }, 1991]);
  assert.ok(!JSON.stringify(v()).includes('1991'));
  assert.throws(() => act(g, c, x, P('b'), 'answer', { value: 1 }), /nicht dran/);
  assert.throws(() => act(g, c, x, P('a'), 'answer', { value: 2 }), /gibt es nicht/);
  act(g, c, x, P('a'), 'answer', { value: 1 });
  assert.deepEqual([v().chain.item.number, v().chain.last], [1991, { playerId: 'a', guess: 1, correct: true }]);
  assert.throws(() => act(g, c, x, P('b'), 'answer', { value: 0 }), /nicht dran/); // erst nach der Pause
  tick();
  act(g, c, x, P('b'), 'answer', { value: 1 }); tick(); // Lennon ist früher als Freddie
  act(g, c, x, P('c'), 'answer', { value: 1 }); tick();
  act(g, c, x, P('a'), 'answer', { value: 0 }); tick(); // Bowie und Prince: gleiches Jahr, beides stimmt
  act(g, c, x, gm, 'skip'); tick();
  assert.equal(g.phase, 'question');
  act(g, c, x, P('c'), 'answer', { value: 1 }); tick();
  assert.equal(g.phase, 'reveal');
  assert.deepEqual(g.scores, { a: 100, b: -50, c: 100 });
  assert.equal(v().chain.line.length, 7);
  assert.equal(v().chain.log[4].guess, null);
  assert.equal(mode.deadline(g, c), null);
});

test('Früher oder später: Ankündigung, vorzeitig auflösen, wenige Einträge, Prüfung', () => {
  const c = quiz(chainQuestion(4)); const x = ctx(); const g = quizMode.start(c, x);
  assert.deepEqual(quizMode.view(g, c, x, P('b')).chain, { words: 'time', step: 0, steps: 3 });
  assert.equal(quizMode.view(g, c, x, P('b')).turn.playerId, 'a');
  quizMode.act(g, c, x, gm, { type: 'open', index: 0 });
  quizMode.act(g, c, x, P('a'), { type: 'answer', value: 0 });
  assert.deepEqual(g.scores, { a: 0, b: 0, c: 0 }); // ohne Minuspunkte
  quizMode.act(g, c, x, gm, { type: 'close' });
  assert.equal(g.phase, 'reveal');
  assert.equal(quizMode.deadline(g, c), null);
  assert.equal(c.questions[0].settings.input, 'chain');
  const bad = (content) => () => quiz({ content: { ...chainQuestion().content, ...content }, settings: { points: 50 } });
  assert.throws(bad({ words: 'x' }), /Vergleich/);
  assert.throws(bad({ entries: chainQuestion(3).content.entries }), /5 bis 21/);
  assert.throws(bad({ entries: [{ label: 'A', number: 'viele' }, ...chainQuestion().content.entries] }), /Startpunkt braucht eine Zahl/);
  assert.throws(() => quiz(options({ input: 'chain' })), /Antwortart/);
});

// ---------- Quick Fire
const quick = (n = 5, settings) => ({ content: { kind: 'quickfire', text: 'Schnell!', prompts: Array.from({ length: n }, (_, i) => `Frage ${i + 1}?`) }, settings: { points: 100, ...settings } });

test('Quick Fire: jeder bekommt eine eigene Frage, die meisten Stimmen verlieren', () => {
  const c = quiz(quick()); const x = ctx(); const g = mode.start(c, x);
  const v = (who = P('a')) => mode.view(g, c, x, who).quick;
  assert.deepEqual([v().steps, v().prompt, mode.view(g, c, x, P('a')).turn.playerId], [3, 'Frage 1?', 'a']);
  assert.ok(!JSON.stringify(v()).includes('Frage 2')); // die nächste kennt noch keiner
  assert.throws(() => act(g, c, x, P('a'), 'vote', { playerId: 'b' }), /alle dran/);
  assert.throws(() => act(g, c, x, P('a'), 'step', { step: 0 }), /geht gerade nicht/);
  act(g, c, x, gm, 'step', { step: 0 });
  assert.throws(() => act(g, c, x, gm, 'step', { step: 0 }), /schon dran/); // Doppelklick
  act(g, c, x, gm, 'step', { step: 1 }); act(g, c, x, gm, 'step', { step: 2 });
  assert.equal(v().stage, 'vote');
  assert.throws(() => act(g, c, x, P('a'), 'vote', { playerId: 'a' }), /Dich selbst/);
  assert.throws(() => act(g, c, x, P('a'), 'vote', { playerId: '__proto__' }), /gibt es nicht/);
  act(g, c, x, P('a'), 'vote', { playerId: 'c' }); act(g, c, x, P('a'), 'vote', { playerId: 'b' }); // umentschieden
  act(g, c, x, P('c'), 'vote', { playerId: 'b' });
  assert.deepEqual([v(P('b')).voted, v(P('b')).mine, v(P('b')).result], [['a', 'c'], null, null]); // geheim bis zum Auflösen
  assert.equal(v(P('a')).mine, 'b');
  act(g, c, x, P('b'), 'vote', { playerId: 'a' });
  act(g, c, x, gm, 'close');
  assert.deepEqual(g.scores, { a: 0, b: -100, c: 0 });
  assert.deepEqual(v().result[0], { playerId: 'b', voters: ['a', 'c'], lost: true });
});

test('Quick Fire: Gleichstand trifft alle, ohne Stimmen keinen, allein ohne Abstimmung', () => {
  const e = quiz(quick(4)); const y = ctx(); const early = mode.start(e, y);
  act(early, e, y, gm, 'close'); // früher zur Abstimmung: Nur wer dran war, ist wählbar
  assert.equal(early.phase, 'question');
  assert.throws(() => act(early, e, y, P('a'), 'vote', { playerId: 'c' }), /gibt es nicht/);
  act(early, e, y, gm, 'close');
  assert.deepEqual(early.scores, { a: 0, b: 0, c: 0 });

  const c = quiz(quick(4)); const x = ctx(['a', 'b']); const g = mode.start(c, x);
  for (let step = 0; step < 4; step++) act(g, c, x, gm, 'step', { step });
  act(g, c, x, P('a'), 'vote', { playerId: 'b' }); act(g, c, x, P('b'), 'vote', { playerId: 'a' });
  act(g, c, x, gm, 'close');
  assert.deepEqual(g.scores, { a: -100, b: -100 });

  const solo = ctx(['a']); const s = mode.start(quiz(quick(4)), solo);
  for (let step = 0; step < 4; step++) act(s, quiz(quick(4)), solo, gm, 'step', { step });
  assert.equal(s.phase, 'reveal');
  assert.throws(() => quiz(quick(3)), /4 bis 20 Fragen/);
  assert.equal(quiz(quick(4, { penalty: true, input: 'all' })).questions[0].settings.input, 'quickfire');
});

// ---------- Doodle
const doodle = (settings, words = ['Elefant', 'Vulkan', 'Regenschirm', 'Achterbahn', 'Pizza']) => ({ content: { kind: 'doodle', text: 'Was wird gezeichnet?', doodles: words }, settings: { points: 100, drawSeconds: 30, ...settings } });

test('Doodle: jeder zeichnet einmal, Rater und Zeichner bekommen Punkte', () => {
  const c = quiz(doodle()); const x = ctx(); const g = mode.start(c, x);
  const v = (who) => mode.view(g, c, x, who);
  const word = v(P('a')).solution;
  assert.ok(c.questions[0].content.doodles.includes(word));
  assert.equal(v(gm).solution, word);
  assert.equal(v(P('b')).solution, null);
  assert.ok(!JSON.stringify(v(P('b'))).includes(word));
  assert.throws(() => act(g, c, x, P('b'), 'ready'), /geht gerade nicht/);
  assert.throws(() => act(g, c, x, P('b'), 'buzz'), /nicht gezeichnet/);
  assert.equal(mode.deadline(g, c), null); // die Zeit läuft erst mit dem Zeichnen
  act(g, c, x, P('a'), 'ready');
  assert.equal(mode.deadline(g, c), x.now + 30_000);
  assert.throws(() => act(g, c, x, P('a'), 'buzz'), /Du zeichnest/);

  x.now += 10_000; act(g, c, x, P('b'), 'buzz');
  assert.equal(mode.deadline(g, c), null); // Zeit steht
  assert.throws(() => act(g, c, x, P('c'), 'buzz'), /schneller/);
  assert.throws(() => act(g, c, x, gm, 'close'), /Bewerte zuerst/);
  x.now += 60_000; act(g, c, x, gm, 'judge', { correct: false });
  assert.equal(v(gm).doodle.remainingMs, 20_000);
  assert.throws(() => act(g, c, x, P('b'), 'buzz'), /schon deinen Versuch/);
  act(g, c, x, P('c'), 'buzz'); act(g, c, x, gm, 'judge', { correct: true });
  assert.deepEqual(g.scores, { a: 100, b: 0, c: 100 });
  assert.equal(v(P('b')).solution, word); // jetzt sehen es alle

  assert.throws(() => act(g, c, x, gm, 'step', { step: 1 }), /schon dran/);
  act(g, c, x, gm, 'step', { step: 0 });
  assert.deepEqual([v(gm).turn.playerId, v(gm).doodle.stage, v(gm).attempts], ['b', 'ready', []]);
  act(g, c, x, P('b'), 'ready');
  x.now += 30_000; mode.expire(g, c, x); // Zeit um
  assert.deepEqual([v(gm).doodle.stage, v(gm).doodle.log[1].winner], ['done', null]);
  act(g, c, x, gm, 'step', { step: 1 });
  act(g, c, x, gm, 'step', { step: 2 }); // letzter Zeichner übersprungen
  assert.equal(g.phase, 'reveal');
  assert.deepEqual(v(P('a')).doodle.log.map((l) => [l.drawer, l.winner, l.skipped ?? false]), [['a', 'c', false], ['b', null, false], ['c', null, true]]);
  assert.equal(new Set(v(P('a')).doodle.log.map((l) => l.word)).size, 3);
});

test('Doodle: Striche nur vom Zeichner, geprüft und begrenzt', () => {
  const c = quiz(doodle()); const x = ctx(); const g = mode.start(c, x);
  const draw = (who, data) => mode.live(g, c, who, { type: 'draw', ...data });
  assert.equal(mode.live(g, c, 'a', { type: 'buzz' }), undefined);
  assert.equal(draw('a', { op: 'start', c: 0, w: 1, p: [1, 2] }), null); // noch nicht losgelegt
  act(g, c, x, P('a'), 'ready');
  assert.equal(draw('a', { op: 'move', p: [1, 2] }), null); // ohne Anfang
  assert.equal(draw('b', { op: 'start', c: 0, w: 1, p: [1, 2] }), null);
  for (const bad of [{ c: 6 }, { w: 3 }, { c: '1' }, { p: [1] }, { p: [1, 1001] }, { p: [1.5, 2] }, { p: 'x' }, { p: Array(402).fill(1) }]) assert.equal(draw('a', { op: 'start', c: 0, w: 0, p: [1, 2], ...bad }), null, JSON.stringify(bad));
  assert.deepEqual(draw('a', { op: 'start', c: 2, w: 1, p: [1, 2] }), { op: 'start', step: 0, c: 2, w: 1, p: [1, 2] });
  assert.deepEqual(draw('a', { op: 'move', p: [3, 4, 5, 6] }), { op: 'move', step: 0, p: [3, 4, 5, 6] });
  assert.deepEqual(mode.view(g, c, x, P('b')).doodle.strokes, [{ c: 2, w: 1, p: '1,2,3,4,5,6' }]);
  let sent = 0; while (draw('a', { op: 'move', p: Array(400).fill(7) })) sent++;
  assert.ok(sent > 20 && sent < 100);
  assert.deepEqual(draw('a', { op: 'clear' }), { op: 'clear', step: 0 });
  assert.deepEqual(mode.view(g, c, x, P('b')).doodle.strokes, []);
});

test('Doodle: ohne Quizmaster steht die Zeit, Prüfung', () => {
  const c = quiz(doodle({ drawSeconds: 60, penalty: true })); const x = ctx(); const g = mode.start(c, x);
  act(g, c, x, P('a'), 'ready');
  x.now += 5000; mode.sync(g, c, { ...x, gmOnline: false });
  assert.equal(mode.deadline(g, c), null);
  mode.recover(g, c); x.now += 99_000; mode.sync(g, c, x);
  assert.equal(mode.view(g, c, x, gm).doodle.remainingMs, 55_000);
  assert.equal(c.questions[0].settings.penalty, false);
  assert.throws(() => quiz(doodle({ drawSeconds: 45 })), /30 oder 60/);
  assert.throws(() => quiz(doodle({}, ['a', 'b', 'c'])), /4 bis 30 Wörter/);
});
