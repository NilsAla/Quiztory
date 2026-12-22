# Quiztory

Stand: 22.12.2026 (Stage 1 in Umsetzung)

## Projektübersicht

Quiztory ist eine modulare Quiz- und Partyspiel-Plattform.
Nutzer stellen eigene Spiele aus vorhandenen Spielmodi, Inhalten
und konfigurierbaren Mechanismen zusammen, speichern sie und
spielen sie mit Freunden in Multiplayer-Sitzungen.

Quiztory ist keine starre Quiz-Anwendung, sondern eine Sandbox
für unterschiedliche Quiz- und Partyspiele.

Der Name "Quiztory" ist der Arbeitstitel. Frühere Dokumente
verwendeten teilweise "Quizsite"; das gilt als überholt.

## Grundidee

Die Plattform stellt Spielmodi und technische Mechanismen bereit.
Der Nutzer erstellt daraus sein Spiel, indem er:

- einen Spielmodus auswählt
- eigene Fragen, Antworten und Medien hinterlegt
- verfügbare Effekte und Anpassungen konfiguriert
- die Eingabemöglichkeiten festlegt
- die Spielregeln definiert
- einen Gamemaster einsetzt (in v1.0 immer)

Nutzer programmieren keine eigenen Mechanismen.

## Zugang und Rollen (bestätigt, siehe DECISIONS.md)

- Accounts werden ausschließlich vom Admin angelegt und weitergegeben.
  Es gibt keine öffentliche Registrierung.
- Mitspieler brauchen keinen Account. Sie treten als Gast per
  Einladungscode mit selbstgewähltem Namen bei.
- Alles bleibt privat; kein Unbefugter soll spielen oder Inhalte
  einsehen können.

## Beispiele für Spielmodi

- Quiz (Frage-Antwort) – **erster Modus, v1.0**
- Kachelwand – geplanter zweiter Modus
- Glücksrad
- Familienduell-artiges Spiel
- Bilderrätsel
- Audio- und Soundrätsel
- Party- und Eliminierungsspiele

Hinweis: Sichtbare Modusnamen sollen neutral sein, weil Formate
wie "Wer wird Millionär?" geschützt sind (Empfehlung, noch nicht
entschieden, siehe OPEN_QUESTIONS.md).

## Multiplayer

1. Ein Account-Inhaber erstellt oder lädt ein gespeichertes Spiel.
2. Er startet eine Sitzung und ist ihr Gamemaster (Quizmaster).
3. Die Plattform erstellt einen Einladungscode mit Link und QR-Code.
4. Spieler treten mit ihrem Namen bei.
5. Alle befinden sich in der Lobby.
6. Der Gamemaster startet das Spiel.

v1.0: maximal 4 Spieler plus Gamemaster. Später mindestens
9 Spieler.

## Dokumentübersicht

| Datei | Inhalt |
|---|---|
| README.md | Überblick |
| CLAUDE.md | Arbeitsanweisungen für Claude |
| DECISIONS.md | Bestätigte Entscheidungen |
| OPEN_QUESTIONS.md | Offene Fragen und unbestätigte Vorschläge |
| GDD.md | Spielkonzept |
| MVP_SCOPE.md | Umfang von Version 1.0 |
| QUIZ_MODE.md | Spezifikation des Quiz-Modus (neu) |
| GAME_CONFIGURATION.md | Konfigurationsebenen |
| ARCHITECTURE.md | Architekturprinzipien und Anforderungen |
| USER_FLOWS.md | Abläufe aus Nutzersicht |
| TODO.md | Arbeitsplan |
| app/ | Die Anwendung (Stage 1) |
| app/README.md | Starten, Accounts anlegen, vServer |

## Projektstatus

Stage 1 (Quiz-Modus) wird umgesetzt: Website ohne Datenbank, Betrieb
auf dem vServer (D036). Der Code liegt in `app/`.

Legende in allen Dokumenten:
**[Bestätigt]** vom Projektinhaber entschieden,
**[Vorschlag]** Empfehlung, noch nicht entschieden,
**[Annahme]** nicht widersprochen, aber nicht ausdrücklich bestätigt,
**[Offen]** noch nicht geklärt.
