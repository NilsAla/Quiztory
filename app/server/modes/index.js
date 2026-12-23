// Register der Spielmodi. Ein neuer Modus wird hier eingetragen, sonst nirgends.
//
// Ein Modus stellt bereit:
//   manifest                     Name und Fähigkeiten
//   validate(input, { findImage, findSong }) -> content   prüft und bereinigt den Quizinhalt
//   shortages(content, players) -> [Text]    was für so viele Spieler nicht reicht
//   start(content, ctx) -> game  Anfangszustand
//   act(game, content, ctx, actor, action)   ändert den Zustand oder wirft UserError
//   live(game, content, playerId, action)   optional: undefined, wenn es eine normale Aktion ist,
//                                sonst eine Nachricht an die anderen Geräte oder null
//   deadline(game) -> ms|null    Zeitpunkt des nächsten Timers
//   expire(game, content, ctx)   Timer ist abgelaufen
//   sync(game, content, ctx)     Quizmaster ist gekommen oder gegangen
//   finishing(game, content, playerId)       darf trotz Pause noch antworten
//   image(game, content, viewer, index, stage)   erlaubtes Bild oder null
//   song(game, content, viewer, index, count)    erlaubter Song-Ausschnitt oder null
//   generate                     Wünsche, Auftrag und Umwandlung für KI-Quizze
//   recover(game, content)       nach einem Serverneustart aufräumen
//   view(game, content, ctx, viewer)         nur, was der Betrachter sehen darf
// ctx = { players: [{id, name, online}], gmOnline, now }
import { quizMode } from './quiz/index.js';

export const modes = { quiz: quizMode };
