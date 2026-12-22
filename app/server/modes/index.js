// Register der Spielmodi. Ein neuer Modus wird hier eingetragen, sonst nirgends.
//
// Ein Modus stellt bereit:
//   manifest                     Name und Fähigkeiten
//   validate(input) -> content   prüft und bereinigt den Quizinhalt
//   start(content, ctx) -> game  Anfangszustand
//   act(game, content, ctx, actor, action)   ändert den Zustand oder wirft UserError
//   deadline(game) -> ms|null    Zeitpunkt des nächsten Timers
//   expire(game, content, ctx)   Timer ist abgelaufen
//   recover(game)                nach einem Serverneustart aufräumen
//   view(game, content, ctx, viewer)         nur, was der Betrachter sehen darf
// ctx = { players: [{id, name, online}], now }
import { quizMode } from './quiz/index.js';

export const modes = { quiz: quizMode };
