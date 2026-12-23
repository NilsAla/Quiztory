// Ergebnisse beendeter Runden und die Gesamtrangliste daraus.
// Eine Person ist ein Browser plus Name: Teilen sich zwei ein Handy, hat jeder seinen eigenen
// Eintrag, und zwei verschiedene Annas auf zwei Handys werden nicht zusammengezählt.
import { randomUUID } from 'node:crypto';
import { leaderboard } from './rounds.js';

const MIN_PLAYERS = 2; // allein durchgeklickte Testrunden zählen nicht

export function resultService(store) {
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
      const people = new Map();
      for (const result of store.all().sort((a, b) => a.at - b.at)) {
        for (const p of result.players) {
          if (!p.device) continue; // Browser nimmt keine Cookies an
          const key = `${p.device}/${p.name.toLowerCase()}`;
          const sum = people.get(key) ?? { score: 0, wins: 0, rounds: 0, me: p.device === device };
          people.set(key, { ...sum, name: p.name, score: sum.score + p.score, wins: sum.wins + (p.rank === 1 ? 1 : 0), rounds: sum.rounds + 1 });
        }
      }
      const rows = [...people.values()].sort((a, b) => b.score - a.score || b.wins - a.wins || a.name.localeCompare(b.name, 'de'));
      return rows.map((r) => ({ ...r, rank: 1 + rows.filter((o) => o.score > r.score).length }));
    },
  };
}
