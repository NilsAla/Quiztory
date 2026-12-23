// Quick Fire: Anzeige für Fragen, Abstimmung und Ergebnis.
import { h, plural } from './common.js';
import { pill } from './pills.js';

const nameOf = (s, id) => (id === s.me ? 'Du' : s.players.find((p) => p.id === id)?.name ?? '?');

/** Die Fragen je Person, damit sich beim Abstimmen alle erinnern. */
const promptsOf = (quick, playerId) => quick.asked.filter((a) => a.playerId === playerId).map((a) => a.prompt);

export function quickBoard(s) {
  const { quick, phase, question: q } = s.game;
  if (!quick?.asked) return null;
  if (phase === 'reveal') {
    // Wer keine Stimme hat, steht nicht da: Bei acht Spielern wäre das eigene Ergebnis sonst nicht zu sehen.
    return h('ul.quick-list', quick.result.filter((r) => r.voters.length).map((r) => h('li', { class: r.lost ? 'lost' : '' },
      h('span.quick-who', pill(s, r.playerId), h('strong', plural(r.voters.length, 'Stimme', 'Stimmen')), r.lost && h('span.quick-loss', `−${q.points}`)),
      h('span.quick-voters', h('span.muted', 'von'), r.voters.map((v) => pill(s, v))))));
  }
  if (quick.stage === 'ask') {
    const own = s.game.turn?.playerId === s.me;
    return h('div.quick-card', { class: own ? 'own' : '' },
      h('p.quick-turn', `${own ? 'Deine Frage' : `Frage für ${nameOf(s, s.game.turn?.playerId)}`} · ${quick.step + 1} von ${quick.steps}`),
      h('p.quick-prompt', quick.prompt));
  }
  // Beim Abstimmen stehen die Fragen bei Spielern schon auf den Knöpfen.
  return s.role === 'gm' && h('ul.quick-list', [...new Set(quick.asked.map((a) => a.playerId))].map((id) => h('li', h('span.quick-who', pill(s, id)), h('span.quick-prompts', promptsOf(quick, id).join(' / ')))));
}

export function quickStatus(s) {
  const { quick, phase, turn, question: q } = s.game;
  if (phase === 'reveal') {
    if (!quick.result.some((r) => r.lost)) return h('p.status', 'Keine Stimmen, keiner verliert');
    return quick.result.find((r) => r.playerId === s.me)?.lost ? h('p.status.bad', `Dümmste Antwort! −${q.points}`) : h('p.status.good', 'Glück gehabt!');
  }
  if (quick.stage === 'vote') return quick.mine ? h('p.status.good', 'Abgestimmt. Du kannst noch wechseln.') : h('p.status', 'Wer hatte die dümmste Antwort?');
  return turn?.playerId === s.me ? h('p.status.good', 'Du bist dran! Sag deine Antwort laut.') : h('p.status', `${nameOf(s, turn?.playerId)} antwortet`);
}

export function quickVote(s, send) {
  const { quick, phase } = s.game;
  if (quick.stage !== 'vote' || phase !== 'question') return null;
  return h('div.tiles', s.players.filter((p) => p.id !== s.me && quick.asked.some((a) => a.playerId === p.id)).map((p) => h('button.tile.vote', {
    type: 'button', id: `vote-${p.id}`, disabled: s.paused, class: quick.mine === p.id ? 'chosen' : '', 'aria-pressed': String(quick.mine === p.id), onclick: () => send(p.id),
  }, h('strong', p.name), h('span.quick-prompts', promptsOf(quick, p.id).join(' / ')))));
}
