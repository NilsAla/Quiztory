# TODO – Quiztory

Stand: 23.12.2026
Offene Punkte sind keine automatisch beschlossenen Anforderungen.

## Phase 1 – Konzept und Planung

- [x] Zugang und Identität geklärt (D013–D016)
- [x] Gamemaster-Konzept und Ausfallregeln geklärt (D018, D031, D032)
- [x] Erster MVP-Modus bestimmt (D012: Quiz)
- [x] Eingabearten des Quiz geklärt (D025, QUIZ_MODE.md)
- [x] Entscheidungen für Stage 1 getroffen (D028–D036)
- [ ] Annahmen aus der Umsetzung bestätigen (OPEN_QUESTIONS.md, Abschnitt A)
- [x] Spielende, Gleichstand, Punkteanzeige (D033, D034)
- [ ] Medien und Inhalte klären (Upload/URL, Formate, Recht)
- [x] Einladungscode (D035)
- [x] Projektdokumente nach Entscheidungen aktualisieren

## Phase 2 – Stage 1 bauen (erledigt am 22.12.2026, Code in `app/`)

- [x] Server ohne Datenbank, Quizze und Runden als Dateien
- [x] Anmeldung, Accounts per Befehl anlegen
- [x] Übersicht und Quiz-Editor
- [x] Lobby mit Code, Link und QR-Code
- [x] Antwortarten: alle gleichzeitig, Buzzer, Reihum
- [x] Quizmaster-Ansicht, Spieler-Ansicht, Leaderboard
- [x] Runden fortsetzen, neu starten, löschen
- [x] Automatische Tests für Regeln, Zugriff und Neustart

## Phase 3 – Veröffentlichen und ausprobieren

- [ ] Auf dem vServer einrichten (Anleitung: app/README.md)
- [ ] Domain und HTTPS
- [ ] Backup des Datenordners
- [ ] Datenschutz und Impressum klären
- [ ] Testabend mit echten Handys, danach Annahmen bestätigen

## v2 – Mehr Abwechslung in den Fragen

- [x] Bilder mit Aufdecken von vier Seiten und Unschärfe (D037)
- [x] Mündliche Antwort (D038)
- [x] Song-Fragen (D042)
- [x] Schätzfragen (D044)
- [x] Quizze privat oder für alle Gamemaster (D045)
- [x] Quizze mit KI erstellen (D046)
- [x] Gemini-Schlüssel und Modell pro Gamemaster (D047)
- [x] Neue Oberfläche, hell und dunkel (D048)
- [x] Editor mit Symbol-Buttons und Drag & Drop (D049)
- [x] Songs immer von vorne (D050)
- [x] Andere Gamemaster dürfen ein Quiz bearbeiten (D051)
- [x] Spieler wiedererkennen und Gesamtrangliste (D053)
- [x] Verwaltung im Web für Accounts und Spieler (D054)
- [x] Bilder im Editor mit Gemini generieren und mit Strg + V einfügen (D055)
- [x] Logo in Kopfzeile, Startseite und Browser-Tab (D056)
- [x] Schrift Fredoka (D057)
- [x] Zwei-Faktor-Anmeldung für Admins (D059)
- [x] Quizmaster kann mitraten (D060)
- [x] Probelauf ohne Code und Mitspieler (D061)
- [x] Spieler umbenennen (D062)
- [x] Hinweis-Fragen, Früher oder später, Sortieren (D063)
- [x] Fehler und Ideen aus dem Spiel melden (D064)
- [x] Fragenart Quick Fire (D065)
- [x] Fragenart Doodle: zeichnen und erraten (D066)
- [x] KI-Bild einmal mit echtem Gemini-Schlüssel testen
- [ ] KI-Quizze mit echtem Gemini-Schlüssel ausprobieren
- [x] Bis zu 8 Spieler, in der Lobby wählbar (D067)
- [x] Aktive Runden sehen und als Gamemaster mitspielen (D068)
- [x] Quizmaster spielt in der eigenen Runde mit (D069)
- [x] Ziehen bei Sortieren und Früher oder später (D070)

## Danach

- [ ] Kachelwand (zweiter Modus, erste Probe der Modularität)
- [ ] Automatisierung inkl. Timer und automatisches Beenden
- [ ] Gemischte manuelle und automatische Steuerung
- [ ] Mehr als 4 bis mindestens 9 Spieler
- [ ] Weitere Modi und Effekte
- [ ] Teams
- [ ] Spiele teilen und kopieren
- [ ] Experimentiermodus
- [ ] Erweiterte Statistiken
