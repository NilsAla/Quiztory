# Game Design Document – Quiztory

Stand: 22.12.2026

## 1. Vision

Quiztory ist eine modulare Quiz- und Partyspiel-Plattform, auf der
Nutzer eigene Quizspiele erstellen und mit anderen spielen, ohne
selbst zu programmieren. Fokus: Kreativität, Flexibilität,
gemeinsames Spielen.

## 2. Zielgruppe

- Freunde und private Gruppen (Schwerpunkt, privat und geschlossen)
- Familien
- Quiz- und Spielefans

Der Zugang ist privat: Accounts vergibt der Admin, Mitspieler
kommen als Gäste per Einladungscode. Eine öffentliche Ausrichtung
(Schulen, Vereine, Unternehmen) ist nicht geplant; die Frage
bleibt langfristig offen.

## 3. Spielerlebnis

Einfache, intuitive Bedienung. UX-Referenz: Gartic Phone
(niedrige Einstiegshürde, spielerischer Charakter). Quiztory soll
nicht wie eine starre Gameshow-Verwaltung wirken.

Nutzer sollen schnell verstehen, wie sie ein Spiel erstellen,
Modi und Einstellungen finden, Freunde einladen und eine Sitzung
ablaufen.

## 4. Rollen in einer Sitzung

- **Gamemaster (Quizmaster):** der Account-Inhaber, der die Sitzung
  gestartet hat. Reiner Moderator, kein Spieler (D031).
- **Spieler:** nehmen am Spiel teil, mit Punktestand.

Ausfälle: Ohne Gamemaster pausiert die Runde (D031).

## 5. Spielmodi

Spielmodi bestimmen den Ablauf. Reihenfolge der Entwicklung:
einer nach dem anderen.

### Quiz (v1.0)
Fragen mit festen Antwortoptionen oder offener Antwort. Eingabeart
und Punkte pro Frage. Details: QUIZ_MODE.md.

### Kachelwand (nächster Modus)
Ein Bild oder eine Information wird durch Kacheln verdeckt, die
schrittweise aufgedeckt werden.

### Weitere geplante Modi
- Glücksrad: bestimmt Kategorie, Frage oder Spielaktion.
- Familienduell-artig: Teams oder Spieler suchen passende Antworten.
- Bilderrätsel: Bild wird zunehmend klarer.
- Audio-/Soundrätsel: Lied, Film, Person, Geräusch erkennen;
  optionale Effekte wie Tonhöhe.
- Party- und Eliminierungsspiele: Fehler haben Folgen, Spieler
  stimmen z. B. über Ausscheiden ab. Hinweis: mit nur 4 Spielern
  wenig sinnvoll; hängt von der späteren Spielerzahl ab.

Nicht jeder Modus arbeitet mit klassischen Punkten.
Sichtbare Modusnamen sollen neutral sein (Vorschlag).

## 6. Spielinhalte

Je nach Modus: Fragen, Antworten, Bilder, Audio, Videos (falls
sinnvoll), Texte, Erklärungen, Hinweise, Kategorien.
Inhalte werden manuell erstellt. Skriptgenerierte Inhalte sind
zurückgestellt (D023).

## 7. Effekte und Anpassungen

Beispiele: Bildunschärfe, schrittweises Aufdecken, veränderte
Audiotonhöhe, begrenzte Wiedergabedauer, manuelle Freigabe.
Nicht jeder Effekt in jedem Modus. Relevant ab der Kachelwand.
Zeitgesteuerte Freigabe ist Automatisierung und kommt später.

## 8. Eingabemethoden

Buzzer, Abstimmung, verdeckte Antworten, offene Antworten, Auswahl
durch den GM, Reihenfolge ("Reihum"). Im Quiz in v1.0:
verdeckt für alle, Buzzer, Reihum.

## 9. Spielregeln

Antwortzeit (in v1.0 nur beim Buzzer, D029), Punktevergabe, Bewertung durch
Spieler oder GM, Verhalten bei falschen Antworten, Konsequenzen,
Spielende mit der letzten Frage, dann Leaderboard; Punktgleiche
gewinnen gemeinsam (D033).

## 10. Gamemaster

Version 1.0 ist vollständig GM-gesteuert. Der GM führt nur ihm
zugewiesene Aktionen aus und ändert keine festen Regeln.

Beispiel: Eine richtige Antwort bringt fest 500 Punkte. Der GM
bestimmt, wer sie erhält, aber nicht den Punktwert.

## 11. Multiplayer

Ablauf: Spiel erstellen/laden, Sitzung starten, Einladungscode,
Beitritt, Lobby, Start, Spielablauf, Ende und Ergebnis.
v1.0: max. 4 Spieler plus GM, später mindestens 9.
Jeder spielt am eigenen Gerät (D028). Runden sind fortsetzbar (D032).

## 12. Langfristige Erweiterungen

- Automatische Abläufe (inkl. Timer, automatisches Beenden)
- Gemischte manuelle und automatische Steuerung
- Spielform, in der der GM mitspielt (setzt Automatisierung voraus)
- Weitere Spielmodi, Effekte, Eingabemethoden
- Mehr als 9 Spieler
- Teams
- Teilen und Kopieren von Spielen
- Öffentliche und private Spiele
- Plattform-Generatoren für Fragen (statt Nutzer-Skripten)
- Experimentiermodus
- Erweiterte Statistiken

## 13. Grundsatz

Quiztory versucht nicht, jedes Spiel durch ein einziges starres
Regelsystem abzubilden. Spielmodi definieren ihre eigenen
Anforderungen und nutzen gemeinsame, wiederverwendbare
Plattformmechanismen.
