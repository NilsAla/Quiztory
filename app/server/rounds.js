// Runden: Lobby, Teilnehmer, Verbindungen, Speichern, Timer.
// Von Spielregeln weiß dieses Modul nichts, die liegen im Modus.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { UserError } from './errors.js';
import { modes } from './modes/index.js';
import { newCode, normalizeCode } from './codes.js';

const hash = (token) => createHash('sha256').update(token).digest('hex');

export function roundService({ store, quizzes, results, config }) {
  const rounds = new Map();      // id -> gespeicherter Zustand
  const connections = new Map(); // id -> Set<{ role, playerId, send, close }>
  const timers = new Map();

  for (const round of store.all()) {
    if (round.status === 'running') modes[round.mode].recover(round.game, round.content);
    rounds.set(round.id, round);
  }

  const peers = (round) => connections.get(round.id) ?? new Set();
  const gmOnline = (round) => [...peers(round)].some((c) => c.role === 'gm');
  const context = (round) => ({
    now: Date.now(),
    gmOnline: gmOnline(round),
    players: round.players.map((p) => ({
      id: p.id, name: p.name, online: [...peers(round)].some((c) => c.playerId === p.id),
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

  function view(round, viewer) {
    const mode = modes[round.mode];
    const ctx = context(round);
    const scores = round.game?.scores ?? {};
    return {
      role: viewer.role,
      me: viewer.playerId ?? null,
      id: viewer.role === 'gm' ? round.id : undefined,
      title: round.title,
      code: round.code,
      status: round.status,
      paused: round.status === 'running' && !gmOnline(round),
      maxPlayers: config.maxPlayers,
      players: ctx.players.map((p) => ({ ...p, score: scores[p.id] ?? 0 })),
      leaderboard: round.status === 'finished' ? leaderboard(ctx.players, scores) : null,
      game: round.status === 'running' ? mode.view(round.game, round.content, ctx, viewer) : null,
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
      changed(round);
    }, Math.max(0, at - Date.now())));
  }

  function changed(round) {
    round.updatedAt = Date.now();
    try {
      store.save(round);
    } catch (err) {
      console.error(`Runde ${round.code} konnte nicht gespeichert werden: ${err.message}`);
    }
    schedule(round);
    broadcast(round);
  }

  /** Kommt oder geht der Quizmaster, hält das Spiel an oder läuft weiter. */
  function presence(round, conn) {
    if (conn.role === 'gm' && round.status === 'running') {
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
    disconnectPlayer(round, playerId);
    changed(round);
  }

  function platformAction(round, conn, action) {
    if (conn.role === 'gm' && action.type === 'start') {
      if (round.status !== 'lobby') throw new UserError('Die Runde läuft schon.');
      if (!round.players.length) throw new UserError('Es ist noch niemand beigetreten.');
      round.game = modes[round.mode].start(round.content, context(round));
      round.status = 'running';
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
      [...rounds.values()].filter((r) => r.owner === owner)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((r) => ({
          id: r.id, code: r.code, title: r.title, status: r.status, updatedAt: r.updatedAt,
          players: r.players.map((p) => p.name), question: r.game ? r.game.index + 1 : 0, total: r.content.questions.length,
        })),

    create(owner, quizId) {
      const quiz = quizzes.playable(quizId, owner);
      if (!quiz) throw new UserError('Dieses Quiz gibt es nicht.', 404);
      const round = {
        schema: 1, id: randomUUID(), code: newCode((c) => [...rounds.values()].some((r) => r.code === c)),
        owner, quizId, title: quiz.title, mode: quiz.mode, content: quiz.content,
        status: 'lobby', players: [], game: null, createdAt: Date.now(), updatedAt: Date.now(),
      };
      store.save(round);
      rounds.set(round.id, round);
      return round;
    },

    /** Zurück in die Lobby mit denselben Spielern und dem aktuellen Stand des Quiz. */
    restart(id, owner) {
      const round = own(id, owner);
      // Gelöscht oder wieder privat: Dann bleibt der Stand, mit dem die Runde angelegt wurde.
      const quiz = quizzes.playable(round.quizId, owner);
      if (quiz) Object.assign(round, { title: quiz.title, mode: quiz.mode, content: quiz.content });
      round.status = 'lobby';
      round.game = null;
      changed(round);
    },

    /** Beim Löschen eines Accounts. Wer die Runde gerade leitet, fliegt raus. */
    transfer(from, to) {
      for (const round of rounds.values()) {
        if (round.owner !== from) continue;
        round.owner = to;
        store.save(round);
        for (const c of [...peers(round)]) if (c.role === 'gm') c.close('removed');
      }
    },

    remove(id, owner) {
      const round = own(id, owner);
      clearTimeout(timers.get(id));
      timers.delete(id);
      rounds.delete(id);
      store.remove(id);
      for (const c of [...peers(round)]) c.close('deleted');
      connections.delete(id);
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
      const name = String(rawName ?? '').replace(/[\p{C}]/gu, '').replace(/\s+/g, ' ').trim();
      if (!name) throw new UserError('Gib deinen Namen ein.');
      if (name.length > 20) throw new UserError('Der Name ist zu lang (höchstens 20 Zeichen).');
      const token = randomBytes(24).toString('base64url');

      const existing = round.players.find((p) => p.name.toLowerCase() === name.toLowerCase());
      if (existing) {
        if (context(round).players.find((p) => p.id === existing.id).online) {
          throw new UserError('Diesen Namen hat schon jemand.');
        }
        existing.tokenHash = hash(token);
        existing.device ??= device; // der Platz gehört weiter dem Browser, der ihn begonnen hat
      } else {
        if (round.status !== 'lobby') throw new UserError('Die Runde läuft schon. Warst du dabei? Dann nimm genau deinen Namen von vorhin.');
        if (round.players.length >= config.maxPlayers) throw new UserError('Die Runde ist voll.');
        round.players.push({ id: randomUUID(), name, tokenHash: hash(token), device });
      }
      changed(round);
      return { token, name: existing?.name ?? name };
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
      presence(round, conn);
    },

    disconnect(round, conn) {
      connections.get(round.id)?.delete(conn);
      if (rounds.has(round.id)) presence(round, conn);
    },

    act(round, conn, action) {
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
      mode.act(round.game, round.content, context(round), conn, action);
      if (round.game.over) {
        round.status = 'finished';
        try {
          results.record(round);
        } catch (err) {
          console.error(`Ergebnis von ${round.code} konnte nicht gespeichert werden: ${err.message}`);
        }
      }
      changed(round);
    },

    stop() {
      for (const t of timers.values()) clearTimeout(t);
    },
  };
}

/** Punktgleiche teilen sich den Platz: 1, 1, 3. */
export function leaderboard(players, scores) {
  const rows = players.map((p) => ({ id: p.id, name: p.name, score: scores[p.id] ?? 0 })).sort((a, b) => b.score - a.score);
  return rows.map((r) => ({ ...r, rank: 1 + rows.filter((o) => o.score > r.score).length }));
}
