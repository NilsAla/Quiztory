// Sortieren: Alle sehen dieselbe gemischte Liste und schicken ihre Reihenfolge.
import { randomInt } from 'node:crypto';
import { UserError } from '../../errors.js';

/** Zufällige Reihenfolge, die nie schon die richtige ist. */
function mix(n) {
  const list = Array.from({ length: n }, (_, i) => i);
  do {
    for (let i = n - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
  } while (list.every((v, i) => v === i));
  return list;
}

export const order = {
  // game.order[i]: Welcher Platz ist für den i-ten gezeigten Eintrag der richtige?
  begin(game, q) {
    delete game.order;
    if (q.content.kind === 'order') game.order = mix(q.content.items.length);
  },

  parse(q, value) {
    const n = q.content.items.length;
    const valid = Array.isArray(value) && value.length === n && new Set(value).size === n && value.every((v) => Number.isInteger(v) && v >= 0 && v < n);
    if (!valid) throw new UserError('Bring erst alles in eine Reihenfolge.');
    return [...value];
  },

  /** Punkte gibt es anteilig für jeden Eintrag, der auf seinem Platz steht. */
  mark(game, q, answer) {
    const n = q.content.items.length;
    answer.right = answer.value.filter((shown, place) => game.order[shown] === place).length;
    answer.correct = answer.right === n;
    answer.points = Math.round((q.settings.points * answer.right) / n);
  },

  view: (game, q, secret) => (game.order && !secret ? { items: game.order.map((place) => q.content.items[place]) } : null),
};
