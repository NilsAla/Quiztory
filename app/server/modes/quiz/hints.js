// Hinweis-Frage: Der Quizmaster deckt einen Tipp nach dem anderen auf. Mit jedem gibt es weniger Punkte.
import { UserError } from '../../errors.js';

const LOSS = 0.2; // so viel vom vollen Wert kostet jeder weitere Tipp

export const hints = {
  begin(game, q) {
    delete game.hints;
    if (q.content.hints) game.hints = 1; // der erste Tipp gehört zur Frage
  },

  more(game, q) {
    if (!q.content.hints) throw new UserError('Diese Frage hat keine Tipps.');
    if (game.phase !== 'question') throw new UserError('Die Frage ist schon vorbei.');
    if (game.buzz) throw new UserError('Gerade antwortet jemand.');
    if (game.hints >= q.content.hints.length) throw new UserError('Das war schon der letzte Tipp.');
    game.hints++;
  },

  /** So viel ist die Frage nach so vielen Tipps noch wert. */
  worth: (q, shown) => Math.max(1, Math.round(q.settings.points * (1 - LOSS * (shown - 1)))),

  view(game, q, viewer, secret) {
    const list = q.content.hints;
    if (!list) return null;
    const shown = game.phase === 'reveal' ? list.length : game.hints;
    return {
      total: list.length,
      worth: hints.worth(q, game.hints),
      nextWorth: game.hints < list.length ? hints.worth(q, game.hints + 1) : null,
      shown: secret ? [] : list.slice(0, shown),
      ...(viewer.role === 'gm' && { rest: list.slice(shown) }),
    };
  },
};
