// Ergebnisse beendeter Runden und die Gesamtrangliste daraus.
// Eine Person ist erst mal ein Browser plus Name: Teilen sich zwei ein Handy, hat jeder seinen
// eigenen Eintrag. Wer das Handy wechselt, bekommt einen neuen, den ein Admin mit dem alten
// zusammenlegen kann. Die Ergebnisse selbst bleiben dabei unverändert, deshalb geht es auch zurück.
import { createHash, randomUUID } from 'node:crypto';
import { UserError } from './errors.js';
import { cleanName } from './names.js';
import { leaderboard } from './rounds.js';
import { readJson, writeJson } from './storage.js';

const MIN_PLAYERS = 2; // allein durchgeklickte Testrunden zählen nicht

const keyOf = ({ device, name }) => `${device}/${name.toLowerCase()}`;
const idOf = (key) => createHash('sha256').update(key).digest('hex').slice(0, 24);

export function resultService(store, file) {
  // links: Eintrag -> Eintrag, zu dem er gehört. names: Anzeigename, den ein Admin vergeben hat.
  function admin() {
    const { links = {}, names = {} } = readJson(file, {});
    return { links: new Map(Object.entries(links)), names: new Map(Object.entries(names)) };
  }
  const saveAdmin = ({ links, names }) => writeJson(file, { links: Object.fromEntries(links), names: Object.fromEntries(names) });

  function rootOf(links, key) {
    while (links.has(key)) key = links.get(key);
    return key;
  }

  function people() {
    const { links, names } = admin();
    const found = new Map();
    for (const result of store.all().sort((a, b) => a.at - b.at)) {
      for (const p of result.players) {
        if (!p.device) continue; // Browser nimmt keine Cookies an
        const root = rootOf(links, keyOf(p));
        const one = found.get(root) ?? { root, id: idOf(root), score: 0, wins: 0, rounds: 0, devices: new Set(), keys: new Set() };
        one.name = names.get(root) ?? p.name;
        one.score += p.score;
        one.wins += p.rank === 1 ? 1 : 0;
        one.rounds += 1;
        one.lastAt = result.at;
        one.devices.add(p.device);
        one.keys.add(keyOf(p));
        found.set(root, one);
      }
    }
    return [...found.values()].sort((a, b) => b.score - a.score || b.wins - a.wins || a.name.localeCompare(b.name, 'de'));
  }

  function person(id) {
    const one = people().find((p) => p.id === id);
    if (!one) throw new UserError('Diesen Spieler gibt es nicht mehr.', 404);
    return one;
  }

  /** Punkte und Siege bleiben, und auch künftige Runden unter dem neuen Namen zählen weiter zur selben Person. */
  function give({ root, devices }, name) {
    const data = admin();
    const known = new Set(store.all().flatMap((r) => r.players.filter((p) => p.device).map(keyOf)));
    const keys = [...devices].map((device) => keyOf({ device, name })).filter((key) => rootOf(data.links, key) !== root);
    if (keys.some((key) => known.has(key) || data.links.has(key))) {
      throw new UserError('Im selben Browser hat schon jemand unter diesem Namen gespielt. Seid ihr dieselbe Person, kann ein Admin beide zusammenlegen.');
    }
    for (const key of keys) data.links.set(key, root);
    data.names.set(root, name);
    saveAdmin(data);
  }

  return {
    /** Genau einmal aufrufen, wenn eine Runde zu Ende ist. Das Ergebnis bleibt, auch wenn sie gelöscht wird. */
    record(round) {
      if (round.players.length < MIN_PLAYERS) return;
      const rows = leaderboard(round.players, round.game.scores);
      const players = rows.map(({ id, name, score, rank }) => ({ name, score, rank, device: round.players.find((p) => p.id === id).device ?? null }));
      store.save({ schema: 1, id: randomUUID(), title: round.title, owner: round.owner, at: Date.now(), players });
    },

    /** Hat dieser Browser schon mal mitgespielt? */
    knows: (device) => Boolean(device) && store.all().some((r) => r.players.some((p) => p.device === device)),

    ranking(device) {
      const rows = people();
      return rows.map(({ id, name, score, wins, rounds, devices }) => ({
        ...(devices.has(device) && { id }), name, score, wins, rounds, me: devices.has(device), rank: 1 + rows.filter((o) => o.score > score).length,
      }));
    },

    /** Heißt der Spieler inzwischen anders? Gilt nur, wenn er unter dem neuen Namen dieselbe Person bleibt. */
    nameOf(device, name) {
      if (!device || !name) return name;
      const { links, names } = admin();
      const root = rootOf(links, keyOf({ device, name }));
      const now = names.get(root) ?? name;
      return rootOf(links, keyOf({ device, name: now })) === root ? now : name;
    },

    owns: (device, id) => Boolean(device) && people().some((p) => p.id === id && p.devices.has(device)),

    /** Der Spieler selbst ändert seinen Namen. Ohne beendete Runde gibt es hier noch nichts zu tun. */
    renameOwn(device, from, to) {
      const root = rootOf(admin().links, keyOf({ device, name: from }));
      const one = people().find((p) => p.root === root);
      if (one) give(one, to);
    },

    rename: (id, rawName) => give(person(id), cleanName(rawName)),

    // ---------- Nur für Quizmaster und Admins
    list: () => people().map(({ id, name, score, wins, rounds, lastAt, keys }) => ({ id, name, score, wins, rounds, lastAt, entries: keys.size })),

    /** Alles von id zählt ab jetzt zu into, auch künftige Runden. */
    merge(id, into) {
      const from = person(id);
      const to = person(String(into));
      if (from.root === to.root) throw new UserError('Wähl zwei verschiedene Spieler.');
      const data = admin();
      data.names.set(to.root, to.name); // sonst könnte der Name durch die neue Reihenfolge wechseln
      data.links.set(from.root, to.root);
      saveAdmin(data);
    },

    split(id) {
      const { root } = person(id);
      const data = admin();
      for (const [key, target] of [...data.links]) if (target === root) data.links.delete(key);
      saveAdmin(data);
    },

    /** Entfernt Name und Kennung aus allen Ergebnissen. Die Punkte der anderen bleiben. */
    forget(id) {
      const { root } = person(id);
      const data = admin();
      const mine = (key) => rootOf(data.links, key) === root;
      for (const result of store.all()) {
        const players = result.players.filter((p) => !p.device || !mine(keyOf(p)));
        if (players.length === result.players.length) continue;
        if (players.length) store.save({ ...result, players });
        else store.remove(result.id);
      }
      const gone = [...data.links.keys(), root].filter(mine);
      for (const key of gone) { data.links.delete(key); data.names.delete(key); }
      saveAdmin(data);
    },
  };
}
