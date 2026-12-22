// Song einer Frage: Der Quizmaster spielt ihn Stück für Stück an. Wer buzzert,
// hält ihn an, beim nächsten Klick geht es an dieser Stelle weiter.
import { config } from '../../config.js';
import { UserError } from '../../errors.js';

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
    const { durationMs } = q.content.audio;
    s.from = durationMs - s.position < 300 ? 0 : s.position; // am Ende wieder von vorn
    s.to = Math.min(durationMs, s.from + q.settings.snippetSeconds * 1000);
    s.count++;
    // Kleiner Vorlauf, damit alle Geräte laden und gleichzeitig loslegen können.
    s.startsAt = ctx.now + config.song.leadMs;
  },

  /** Nach jeder Änderung aufrufen: hält an, sobald etwas dagegen spricht. */
  sync(game, ctx) {
    const s = game.song;
    if (!s || s.startsAt === null) return;
    const heard = Math.min(s.to, s.from + Math.max(0, ctx.now - s.startsAt));
    if (game.phase === 'question' && !game.buzz && ctx.gmOnline && heard < s.to) return;
    s.position = heard;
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
    return {
      count: s.count,
      playing,
      startsInMs: playing ? s.startsAt - ctx.now : null,
      lengthMs: s.to - s.from,
      position: s.position,
      durationMs: q.content.audio.durationMs,
      everywhere: game.everywhere === true,
    };
  },
};
