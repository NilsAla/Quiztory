// Song einer Frage: Der Quizmaster spielt ihn Stück für Stück an. Wer buzzert,
// hält ihn an. Beim nächsten Klick geht es an dieser Stelle weiter oder, je nach
// Einstellung, wieder von vorne und ein Stück weiter als bisher.
import { config } from '../../config.js';
import { UserError } from '../../errors.js';

/** Welcher Ausschnitt käme beim nächsten Klick? */
function next({ position }, q) {
  const { durationMs } = q.content.audio;
  const step = q.settings.snippetSeconds * 1000;
  const ended = durationMs - position < 300;
  if (q.settings.fromStart) {
    // Wurde ein Ausschnitt unterbrochen, kommt er noch mal in gleicher Länge.
    return { from: 0, to: ended ? durationMs : Math.min(durationMs, (Math.floor(position / step) + 1) * step) };
  }
  const from = ended ? 0 : position; // am Ende wieder von vorn
  return { from, to: Math.min(durationMs, from + step) };
}

export const song = {
  begin(game, q) {
    delete game.song;
    // position: bis hierhin gehört. from/to: Ausschnitt des letzten Klicks. startsAt: null, wenn Ruhe ist.
    if (q.content.audio) game.song = { count: 0, position: 0, from: 0, to: 0, startsAt: null };
  },

  play(game, q, ctx) {
    const s = game.song;
    if (!s) throw new UserError('Diese Frage hat keinen Song.');
    if (game.phase !== 'question') throw new UserError('Die Frage ist schon vorbei.');
    if (game.buzz) throw new UserError('Gerade antwortet jemand.');
    if (s.startsAt !== null) throw new UserError('Der Song läuft schon.');
    Object.assign(s, next(s, q));
    s.count++;
    // Kleiner Vorlauf, damit alle Geräte laden und gleichzeitig loslegen können.
    s.startsAt = ctx.now + config.song.leadMs;
  },

  /** Nach jeder Änderung aufrufen: hält an, sobald etwas dagegen spricht. */
  sync(game, q, ctx) {
    const s = game.song;
    if (!s || s.startsAt === null) return;
    const heard = Math.min(s.to, s.from + Math.max(0, ctx.now - s.startsAt));
    if (game.phase === 'question' && !game.buzz && ctx.gmOnline && heard < s.to) return;
    s.position = q.settings.fromStart ? Math.max(s.position, heard) : heard;
    s.startsAt = null;
  },

  // Nach einem Neustart des Servers beginnt derselbe Ausschnitt noch mal.
  recover(game) {
    if (game.song) game.song.startsAt = null;
  },

  deadline: ({ song: s }) => (s?.startsAt != null ? s.startsAt + s.to - s.from : null),

  view(game, q, ctx) {
    const s = game.song;
    if (!s) return null;
    const playing = s.startsAt !== null;
    const { from, to } = next(s, q);
    return {
      count: s.count,
      playing,
      startsInMs: playing ? s.startsAt - ctx.now : null,
      lengthMs: s.to - s.from,
      position: s.position,
      next: { from, lengthMs: to - from },
      durationMs: q.content.audio.durationMs,
      everywhere: game.everywhere === true,
    };
  },
};
