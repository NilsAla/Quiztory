// Quick Fire: Reihum bekommt jeder eine eigene offene Frage und antwortet laut.
// Danach stimmen alle ab, wer die dümmste Antwort hatte. Wer die meisten Stimmen hat, verliert Punkte.
import { UserError } from '../../../errors.js';
import { award } from '../scoring.js';

export const quickfire = {
  begin(game, q, ctx) {
    const n = ctx.players.length;
    const prompts = q.content.prompts.length;
    // Nur volle Durchgänge, damit alle gleich viele Fragen bekommen.
    game.quick = { stage: 'ask', step: 0, steps: Math.floor(prompts / n) * n || prompts, asked: [], votes: {} };
    pass(game, ctx);
  },

  player(game, q, ctx, playerId, action) {
    if (action.type !== 'vote') throw new UserError('Das geht gerade nicht.');
    const { stage, votes, asked } = game.quick;
    if (stage !== 'vote') throw new UserError('Abgestimmt wird, wenn alle dran waren.');
    if (action.playerId === playerId) throw new UserError('Dich selbst kannst du nicht wählen.');
    if (!asked.includes(action.playerId)) throw new UserError('Diesen Spieler gibt es nicht.');
    votes[playerId] = action.playerId;
  },

  /** Der Quizmaster schaltet weiter. step schützt vor Doppelklicks, sonst fiele jemand aus. */
  step(game, q, ctx, action) {
    const quick = game.quick;
    if (quick.stage !== 'ask' || action.step !== quick.step) throw new UserError('Das war schon dran.');
    quick.step++;
    if (quick.step < quick.steps) pass(game, ctx);
    else toVote(game, ctx);
  },

  judge() {
    throw new UserError('Hier gibt es nichts zu bewerten.');
  },

  /** Vorzeitig beendet: erst abstimmen, dann auflösen. */
  close(game, q, ctx) {
    if (game.quick.stage === 'ask') return toVote(game, ctx);
    for (const { playerId, lost } of result(game)) if (lost) award(game, playerId, -q.settings.points);
    game.phase = 'reveal';
  },

  view(game, q, ctx, viewer) {
    const { stage, step, steps, asked, votes } = game.quick;
    const base = { stage, step, steps };
    const turn = game.turn && { ...game.turn };
    if (game.phase === 'intro' && viewer.role !== 'gm') return { turn, quick: base };
    return {
      turn,
      quick: {
        ...base,
        prompt: stage === 'ask' && game.phase !== 'reveal' ? q.content.prompts[step] : null,
        asked: asked.map((playerId, i) => ({ playerId, prompt: q.content.prompts[i] })),
        voted: Object.keys(votes),
        mine: votes[viewer.playerId] ?? null,
        result: game.phase === 'reveal' ? result(game) : null,
      },
    };
  },
};

function pass(game, ctx) {
  const seat = game.turnNext % ctx.players.length;
  const { id } = ctx.players[seat];
  game.turn = { playerId: id, answer: null };
  game.quick.asked.push(id);
  game.turnNext = (seat + 1) % ctx.players.length;
}

function toVote(game, ctx) {
  game.turn = null;
  game.quick.stage = 'vote';
  if (ctx.players.length < 2) game.phase = 'reveal'; // allein, etwa im Probelauf, gibt es nichts abzustimmen
}

/** Stimmen je Spieler, die meisten zuerst. Bei Gleichstand verlieren alle mit den meisten. */
function result({ quick: { asked, votes } }) {
  const rows = [...new Set(asked)].map((playerId) => ({ playerId, voters: Object.keys(votes).filter((v) => votes[v] === playerId) }));
  const most = Math.max(0, ...rows.map((r) => r.voters.length));
  return rows.map((r) => ({ ...r, lost: most > 0 && r.voters.length === most })).sort((a, b) => b.voters.length - a.voters.length);
}
