// Runden: Lobby, Teilnehmer, Verbindungen, Speichern, Timer.
// Von Spielregeln weiß dieses Modul nichts, die liegen im Modus.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { UserError } from './errors.js';
import { modes } from './modes/index.js';
import { newCode, normalizeCode } from './codes.js';
import { cleanName, sameName } from './names.js';

const LOG_SIZE = 200; // so viele Schritte merkt sich eine Runde für Rückmeldungen
const TRIAL_IDLE_MS = 10 * 60_000; // so lange bleibt ein verlassener Probelauf liegen

const hash = (token) => createHash('sha256').update(token).digest('hex');

/** Schreibt mit, wer was gemacht hat. Spieler bekommen davon nichts zu sehen, siehe view(). */
function note(round, who, what, { data, error } = {}) {
  round.log ??= [];
  const entry = { at: Date.now(), who, what, ...(data && { data }), ...(error && { error }), ...(round.game && { q: round.game.index + 1, phase: round.game.phase }) };
  const same = ({ at, times, ...rest }) => JSON.stringify(rest);
  const last = round.log.at(-1);
  if (last && same(last) === same(entry)) { // z. B. beim Aufdecken eines Bildes zwei Dutzend Mal dasselbe
    last.times = (last.times ?? 1) + 1;
    last.at = entry.at;
    return;
  }
  round.log.push(entry);
  if (round.log.length > LOG_SIZE) round.log.shift();
}

const whoIs = (round, conn) => (conn.role === 'gm' ? 'Quizmaster' : round.players.find((p) => p.id === conn.playerId)?.name ?? '?');

/** Eine Aktion fürs Protokoll. Kommt vom Browser, deshalb gekürzt. */
function details(action, round) {
  const { type, as, playerId, ...rest } = action;
  const target = round.players.find((p) => p.id === playerId)?.name;
  const data = { ...(target && { spieler: target }), ...rest };
  if (!Object.keys(data).length) return undefined;
  const text = JSON.stringify(data);
  return text.length > 300 ? { gekürzt: text.slice(0, 300) } : data;
}

export function roundService({ store, quizzes, results, config }) {
  const rounds = new Map();      // id -> gespeicherter Zustand
  const connections = new Map(); // id -> Set<{ role, playerId, send, close }>
  const timers = new Map();

  for (const round of store.all()) {
    if (round.status === 'running') modes[round.mode].recover(round.game, round.content);
    rounds.set(round.id, round);
  }

  const peers = (round) => connections.get(round.id) ?? new Set();
  // Im Probelauf leitet und spielt dieselbe Person über eine Verbindung.
  // Spielt der Quizmaster mit, gehört ihm der Platz hostId, und er leitet als Spieler.
  const hosts = (round, conn) => conn.owner === true && Boolean(round.hostId) && conn.playerId === round.hostId;
  const leads = (round, conn) => conn.role === 'gm' || Boolean(round.trial) || hosts(round, conn);
  const gmOnline = (round) => [...peers(round)].some((c) => leads(round, c));
  const context = (round) => ({
    now: Date.now(),
    gmOnline: gmOnline(round),
    selfJudge: Boolean(round.hostId),
    players: round.players.map((p) => ({
      id: p.id, name: p.name, online: Boolean(round.trial) || [...peers(round)].some((c) => c.playerId === p.id) || (p.id === round.hostId && gmOnline(round)),
    })),
  });

  function byCode(raw) {
    const code = normalizeCode(raw);
    const round = [...rounds.values()].find((r) => r.code === code);
    if (!round) throw new UserError('Zu diesem Code gibt es keine Runde.', 404);
    return round;
  }

  function own(id, owner) {
    const round = rounds.get(id);
    if (!round || round.owner !== owner) throw new UserError('Diese Runde gibt es nicht.', 404);
    return round;
  }

  const playerByToken = (round, token) =>
    (token && round.players.find((p) => p.tokenHash === hash(token))) || null;

  const limitOf = (round) => round.maxPlayers ?? config.maxPlayers[0]; // ältere Runden haben noch keine Wahl

  /** Was reicht nicht für so viele Spieler? Ein inzwischen nachgebessertes Quiz zählt mit. */
  function shortage(round, players) {
    const missing = modes[round.mode].shortages(round.content, players);
    if (!missing.length) return missing;
    const quiz = quizzes.playable(round.quizId, round.owner);
    return quiz ? modes[quiz.mode].shortages(quiz.content, players) : missing;
  }

  function view(round, conn) {
    const viewer = hosts(round, conn) ? { ...conn, leads: true } : conn;
    const mode = modes[round.mode];
    const ctx = context(round);
    const scores = round.game?.scores ?? {};
    return {
      role: viewer.role,
      me: viewer.playerId ?? null,
      host: round.hostId ?? null,
      leads: viewer.leads === true,
      id: viewer.role === 'gm' ? round.id : undefined,
      title: round.title,
      code: round.code,
      status: round.status,
      paused: round.status === 'running' && !gmOnline(round),
      maxPlayers: limitOf(round),
      ...(viewer.role === 'gm' && round.status === 'lobby' && { sizes: config.maxPlayers, quizId: round.quizId, shortages: shortage(round, limitOf(round)) }),
      players: ctx.players.map((p) => ({ ...p, score: scores[p.id] ?? 0 })),
      leaderboard: round.status === 'finished' ? leaderboard(ctx.players, scores) : null,
      game: round.status === 'running' ? mode.view(round.game, round.content, ctx, viewer) : null,
      // Zum Bewerten der eigenen Antwort braucht man im Probelauf auch die Lösung.
      ...(round.trial && { trial: { quizId: round.quizId, solution: round.status === 'running' ? mode.view(round.game, round.content, ctx, { role: 'gm', playerId: null }).solution : null } }),
    };
  }

  function broadcast(round) {
    for (const c of peers(round)) c.send({ type: 'state', state: view(round, c) });
  }

  function schedule(round) {
    clearTimeout(timers.get(round.id));
    timers.delete(round.id);
    if (round.status !== 'running') return;
    const mode = modes[round.mode];
    const at = mode.deadline(round.game, round.content);
    if (at === null) return;
    timers.set(round.id, setTimeout(() => {
      if (Date.now() < at) return schedule(round); // Timer dürfen minimal zu früh kommen
      mode.expire(round.game, round.content, context(round));
      note(round, 'Timer', 'abgelaufen');
      changed(round);
    }, Math.max(0, at - Date.now())));
  }

  /** Probeläufe liegen nur im Speicher und verschwinden von selbst. */
  function save(round) {
    if (!round.trial) store.save(round);
  }

  function drop(round, reason = 'deleted') {
    clearTimeout(timers.get(round.id));
    timers.delete(round.id);
    rounds.delete(round.id);
    if (!round.trial) store.remove(round.id);
    for (const c of [...peers(round)]) c.close(reason);
    connections.delete(round.id);
  }

  function changed(round) {
    round.updatedAt = Date.now();
    try {
      save(round);
    } catch (err) {
      console.error(`Runde ${round.code} konnte nicht gespeichert werden: ${err.message}`);
    }
    schedule(round);
    broadcast(round);
  }

  /** Kommt oder geht der Quizmaster, hält das Spiel an oder läuft weiter. */
  function presence(round, conn) {
    if (leads(round, conn) && round.status === 'running') {
      modes[round.mode].sync(round.game, round.content, context(round));
      changed(round);
    } else {
      broadcast(round);
    }
  }

  function disconnectPlayer(round, playerId) {
    for (const c of [...peers(round)]) if (c.playerId === playerId) c.close('removed');
  }

  function removePlayer(round, playerId) {
    if (round.status !== 'lobby') throw new UserError('Das geht nur in der Lobby.');
    round.players = round.players.filter((p) => p.id !== playerId);
    if (round.hostId === playerId) round.hostId = null;
    disconnectPlayer(round, playerId);
    changed(round);
  }

  function build(owner, quizId) {
    const quiz = quizzes.playable(quizId, owner);
    if (!quiz) throw new UserError('Dieses Quiz gibt es nicht.', 404);
    return {
      schema: 1, id: randomUUID(), code: newCode((c) => [...rounds.values()].some((r) => r.code === c)),
      owner, quizId, title: quiz.title, mode: quiz.mode, content: quiz.content,
      status: 'lobby', players: [], game: null, createdAt: Date.now(), updatedAt: Date.now(),
    };
  }

  /** Neuester Stand des Quiz. Gelöscht oder wieder privat: Dann bleibt der, mit dem die Runde angelegt wurde. */
  function refresh(round) {
    const quiz = quizzes.playable(round.quizId, round.owner);
    if (quiz) Object.assign(round, { title: quiz.title, mode: quiz.mode, content: quiz.content });
  }

  function begin(round) {
    round.game = modes[round.mode].start(round.content, context(round));
    round.status = 'running';
  }

  function platformAction(round, conn, action) {
    if (conn.role === 'gm' && action.type === 'start') {
      if (round.status !== 'lobby') throw new UserError('Die Runde läuft schon.');
      if (!round.players.length) throw new UserError('Es ist noch niemand beigetreten.');
      const players = round.players.length;
      const missing = shortage(round, players);
      if (missing.length) throw new UserError(`${missing[0]} Ihr seid ${players}. Ergänze das Quiz und starte dann noch mal.`);
      if (modes[round.mode].shortages(round.content, players).length) refresh(round); // wurde gerade ergänzt
      begin(round);
      changed(round);
      return true;
    }
    if (conn.role === 'gm' && action.type === 'size') {
      if (round.status !== 'lobby') throw new UserError('Das geht nur in der Lobby.');
      if (!config.maxPlayers.includes(action.max)) throw new UserError('Diese Größe gibt es nicht.');
      if (round.players.length > action.max) throw new UserError(`Es sind schon ${round.players.length} Spieler da.`);
      round.maxPlayers = action.max;
      changed(round);
      return true;
    }
    if (conn.role === 'gm' && action.type === 'kick') return removePlayer(round, action.playerId), true;
    if (conn.role === 'player' && action.type === 'leave') return removePlayer(round, conn.playerId), true;
    return false;
  }

  return {
    byCode,
    get: own,
    list: (owner) =>
      [...rounds.values()].filter((r) => r.owner === owner && !r.trial)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((r) => ({
          id: r.id, code: r.code, title: r.title, status: r.status, updatedAt: r.updatedAt,
          players: r.players.map((p) => p.name), question: r.game ? r.game.index + 1 : 0, total: r.content.questions.length,
        })),

    /** Runden der anderen, in denen gerade jemand verbunden ist. Liegengebliebene zählen nicht. */
    active: (user) =>
      [...rounds.values()]
        .filter((r) => r.owner !== user && !r.trial && r.status !== 'finished' && peers(r).size > 0)
        .sort((a, b) => (a.status === 'running') - (b.status === 'running') || b.createdAt - a.createdAt)
        .map((round) => ({
          round,
          info: {
            title: round.title, owner: round.owner, status: round.status, players: round.players.length, maxPlayers: limitOf(round),
            question: round.game ? round.game.index + 1 : 0, total: round.content.questions.length,
          },
        })),

    create(owner, quizId) {
      const round = build(owner, quizId);
      store.save(round);
      rounds.set(round.id, round);
      return round;
    },

    /** Probelauf: ein Testspieler, keine Lobby, wird nie gespeichert. Pro Account gibt es höchstens einen. */
    tryOut(owner, quizId) {
      const round = { ...build(owner, quizId), trial: true, players: [{ id: randomUUID(), name: 'Du' }] };
      for (const old of [...rounds.values()]) if (old.trial && old.owner === owner) drop(old);
      begin(round);
      rounds.set(round.id, round);
      return round;
    },

    /** Zurück in die Lobby mit denselben Spielern und dem aktuellen Stand des Quiz. */
    restart(id, owner) {
      const round = own(id, owner);
      refresh(round);
      round.status = 'lobby';
      round.game = null;
      note(round, 'Quizmaster', 'neu gestartet');
      changed(round);
    },

    /** Beim Löschen eines Accounts. Wer die Runde gerade leitet, fliegt raus. */
    transfer(from, to) {
      for (const round of rounds.values()) {
        if (round.owner !== from) continue;
        if (round.trial) { drop(round, 'removed'); continue; }
        for (const c of [...peers(round)]) if (leads(round, c)) c.close('removed');
        round.hostId = null; // der Platz bleibt, leiten darf er nicht mehr
        round.owner = to;
        store.save(round);
      }
    },

    remove(id, owner) {
      drop(own(id, owner));
    },

    playerByToken,

    image(round, viewer, index, stage) {
      return round.status === 'running' ? modes[round.mode].image(round.game, round.content, viewer, index, stage) : null;
    },

    song(round, viewer, index, count) {
      return round.status === 'running' ? modes[round.mode].song?.(round.game, round.content, viewer, index, count) ?? null : null;
    },

    /** Beitreten oder mit demselben Namen zurückkehren. Gibt das neue Token und den Namen zurück. */
    join(round, rawName, device) {
      const name = cleanName(rawName);
      const token = randomBytes(24).toString('base64url');

      const existing = round.players.find((p) => sameName(p.name, name));
      if (existing) {
        if (context(round).players.find((p) => p.id === existing.id).online) {
          throw new UserError('Diesen Namen hat schon jemand.');
        }
        existing.tokenHash = hash(token);
        existing.device ??= device; // der Platz gehört weiter dem Browser, der ihn begonnen hat
      } else {
        if (round.status !== 'lobby') throw new UserError('Die Runde läuft schon. Warst du dabei? Dann nimm genau deinen Namen von vorhin.');
        if (round.players.length >= limitOf(round)) throw new UserError('Die Runde ist voll.');
        round.players.push({ id: randomUUID(), name, tokenHash: hash(token), device });
      }
      changed(round);
      return { token, name: existing?.name ?? name };
    },

    /** Der Quizmaster nimmt selbst einen Platz ein. Seinen Namen bekommt er notfalls mit Nummer. */
    freeName(round, wanted) {
      const taken = (name) => round.players.some((p) => sameName(p.name, name));
      for (let n = 1; ; n++) {
        const name = n === 1 ? wanted : `${wanted.slice(0, 17)} ${n}`;
        if (!taken(name)) return name;
      }
    },
    seat(round, playerId) {
      if (round.status !== 'lobby') throw new UserError('Das geht nur in der Lobby.');
      round.hostId = playerId;
      changed(round);
    },
    unseat(round) {
      if (round.hostId) removePlayer(round, round.hostId);
    },

    /** Neuer Name mitten in der Runde. Punkte hängen an der id und bleiben. */
    checkName(round, player, name) {
      if (round.trial) throw new UserError('Im Probelauf hast du keinen Namen.');
      if (round.players.some((p) => p.id !== player.id && sameName(p.name, name))) throw new UserError('Diesen Namen hat schon jemand.');
    },
    rename(round, player, name) {
      note(round, player.name, 'heißt jetzt', { data: { name } });
      player.name = name;
      changed(round);
    },

    /** Für Runden, die schon liefen, bevor es die Gesamtrangliste gab. */
    remember(round, player, device) {
      if (player.device) return;
      player.device = device;
      changed(round);
    },

    connect(round, conn) {
      if (!connections.has(round.id)) connections.set(round.id, new Set());
      connections.get(round.id).add(conn);
      note(round, whoIs(round, conn), 'verbunden');
      presence(round, conn);
    },

    disconnect(round, conn) {
      connections.get(round.id)?.delete(conn);
      if (!rounds.has(round.id)) return;
      note(round, whoIs(round, conn), 'getrennt');
      presence(round, conn);
      if (round.trial) setTimeout(() => { if (rounds.has(round.id) && !peers(round).size) drop(round); }, TRIAL_IDLE_MS).unref();
    },

    act(round, conn, action) {
      const live = round.status === 'running' ? modes[round.mode].live?.(round.game, round.content, conn.playerId, action) : undefined;
      if (live !== undefined) { // zu viel und zu schnell für Protokoll und Speichern
        if (live) for (const c of peers(round)) if (c !== conn) c.send({ type: 'live', ...live });
        return;
      }
      const who = whoIs(round, conn);
      const known = action && typeof action === 'object';
      const what = known ? String(action.type).slice(0, 30) : 'unbekannt';
      const data = known ? details(action, round) : undefined;
      try {
        perform(round, conn, action);
        note(round, who, what, { data });
      } catch (err) {
        note(round, who, what, { data, error: err instanceof UserError ? err.message : `Programmfehler: ${String(err?.stack).split('\n').slice(0, 4).join(' ')}` });
        throw err;
      }
    },

    /** Stand der Runde für eine Rückmeldung, ohne Zugangsdaten der Spieler. */
    snapshot(round) {
      const scores = round.game?.scores ?? {};
      return {
        round: {
          code: round.code, title: round.title, quizId: round.quizId, owner: round.owner, status: round.status, trial: round.trial === true,
          paused: round.status === 'running' && !gmOnline(round),
          question: round.game ? round.game.index + 1 : null, total: round.content.questions.length,
          players: context(round).players.map((p) => ({ ...p, score: scores[p.id] ?? 0 })),
        },
        question: round.game ? round.content.questions[round.game.index] : null,
        game: round.game,
        log: round.log ?? [],
      };
    },

    stop() {
      for (const t of timers.values()) clearTimeout(t);
    },
  };

  function perform(round, conn, action) {
    if (!action || typeof action !== 'object' || typeof action.type !== 'string') throw new UserError('Unbekannte Aktion.');
    if (!rounds.has(round.id)) throw new UserError('Diese Runde gibt es nicht mehr.');
    if (platformAction(round, conn, action)) return;
    if (round.status !== 'running') throw new UserError('Die Runde läuft gerade nicht.');
    const mode = modes[round.mode];
    if (conn.role === 'player' && !gmOnline(round)) {
      // Wer schon gebuzzert hat, darf seine Zeit noch nutzen.
      const midAnswer = action.type === 'answer' && mode.finishing(round.game, round.content, conn.playerId);
      if (!midAnswer) throw new UserError('Pause: Der Quizmaster ist gerade weg.');
    }
    const actor = (round.trial || hosts(round, conn)) && action.as === 'gm' ? { role: 'gm', playerId: null } : conn;
    mode.act(round.game, round.content, context(round), actor, action);
    if (round.game.over) {
      round.status = 'finished';
      try {
        if (!round.trial) results.record(round);
      } catch (err) {
        console.error(`Ergebnis von ${round.code} konnte nicht gespeichert werden: ${err.message}`);
      }
    }
    changed(round);
  }
}

/** Punktgleiche teilen sich den Platz: 1, 1, 3. */
export function leaderboard(players, scores) {
  const rows = players.map((p) => ({ id: p.id, name: p.name, score: scores[p.id] ?? 0 })).sort((a, b) => b.score - a.score);
  return rows.map((r) => ({ ...r, rank: 1 + rows.filter((o) => o.score > r.score).length }));
}
