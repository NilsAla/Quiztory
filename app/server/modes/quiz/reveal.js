// Schrittweises Aufdecken eines Bildes. Läuft nur, solange die Frage offen ist,
// niemand gebuzzert hat und der Quizmaster da ist.
import { config } from '../../config.js';

const last = config.reveal.stages - 1;
const totalMs = (q) => q.settings.effect.seconds * 1000;
const stepMs = (q) => totalMs(q) / last;

export const reveal = {
  last,

  begin(game, q) {
    delete game.reveal;
    if (q.content.image && q.settings.effect.type !== 'none') game.reveal = { elapsed: 0, since: null };
  },

  /** Nach jeder Änderung aufrufen: rechnet die vergangene Zeit an, hält an oder läuft weiter. */
  sync(game, q, ctx) {
    const r = game.reveal;
    if (!r) return;
    if (r.since !== null) r.elapsed = Math.min(totalMs(q), r.elapsed + Math.max(0, ctx.now - r.since));
    const run = game.phase === 'question' && !game.buzz && ctx.gmOnline && r.elapsed < totalMs(q);
    r.since = run ? ctx.now : null;
  },

  recover(game) {
    if (game.reveal) game.reveal.since = null;
  },

  deadline(game, q) {
    const r = game.reveal;
    if (!r || r.since === null) return null;
    const next = Math.min(totalMs(q), (reveal.stage(game, q) + 1) * stepMs(q));
    return Math.ceil(r.since + next - r.elapsed);
  },

  stage(game, q) {
    if (!game.reveal || game.phase === 'reveal') return last;
    return Math.min(last, Math.floor(game.reveal.elapsed / stepMs(q) + 1e-6));
  },

  view(game, q) {
    if (!q.content.image) return null;
    const { id, width, height } = q.content.image;
    const stage = reveal.stage(game, q);
    return {
      version: id.slice(0, 8), width, height, stage, last,
      effect: q.settings.effect.type,
      stepMs: stepMs(q),
      running: game.reveal?.since != null,
    };
  },
};
