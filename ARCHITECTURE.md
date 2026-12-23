# Architecture – Quiztory

Stand: 22.12.2026
Kennzeichnung: [Bestätigt], [Vorschlag], [Offen]

## 1. Architekturziel

Modular und erweiterbar. Neue Spielmodi, Eingabemethoden und Effekte
sollen unabhängig ergänzt werden können. Keine zentrale Komponente,
die sämtliche Spiellogik enthält. [Bestätigt]

## 2. Zentrale Komponenten

- **User Management:** Accounts (vom Admin angelegt), Anmeldung,
  Rollen Admin und Nutzer, Berechtigungen. Gäste sind keine Accounts.
- **Game Builder:** Spiele erstellen, bearbeiten, speichern.
- **Game Mode System:** Jeder Modus definiert Ablauf, Inhaltstypen,
  Effekte, Eingabemethoden, Regeln, Aktionen und Zustandsübergänge.
  Modi steuern nicht Benutzerverwaltung oder Lobby.
- **Content Management:** Fragen, Antworten, Medien, Texte.
- **Effect System:** Effekte nur, wo der Modus sie unterstützt.
- **Input System:** Buzzer, Abstimmung, verdeckt, offen, GM-Auswahl,
  Reihenfolge.
- **Rules System:** Punkte, Abzüge, Bewertung, Spielende.
- **Session Management:** Sitzungs-ID, Einladungscode, Teilnehmer,
  Rollen (Host, GM, Spieler), Lobby, Spielzustand, Verbindungsstatus.
- **Gamemaster Control:** Aktionen nur mit zugewiesener Berechtigung.

## 3. Trennung von Regeln und Ausführung

Regel legt fest, was gilt (z. B. 500 Punkte). Ausführung legt fest,
wer es auslöst (GM, später System). So kann Automatisierung ergänzt
werden, ohne Modi neu zu schreiben. [Bestätigt]

## 4. Gamemaster und Automatisierung

v1.0 GM-gesteuert. Einziger Timer ist die Antwortzeit nach dem
Buzzern (D026, D029). Spätere Ausführungsarten: manuell,
automatisch, gemischt, pro Aktion konfigurierbar.

## 5. Sitzungsmodell

Rollen innerhalb einer Sitzung:
- Gamemaster: startet die Sitzung und leitet sie, kein Spieler (D031).
- Spieler: Gäste oder Account-Inhaber.

Teilnehmerstatus: verbunden oder getrennt. Plätze und Punkte bleiben
erhalten, solange die Runde existiert.

- Ohne verbundenen Gamemaster pausiert die Runde.
- Jede Änderung wird sofort in die Datei der Runde geschrieben. Nach
  einem Serverneustart geht es an derselben Stelle weiter (D032).
- Grenzwerte sind konfigurierbar, nicht fest im Code.

## 6. Spielzustand

Jeder Modus braucht einen definierten Zustandsautomaten
(Warten, Frage anzeigen, Antwortphase, Auswertung, Ergebnis,
nächste Runde, Ende). Zusätzlich gilt der Plattformzustand
(Lobby, läuft, pausiert, beendet).

Sitzungszustand ist von Spielinhalt getrennt, z. B. Reihenfolge bei
Reihum, Punktestände, gesperrte Spieler pro Frage.

## 7. Erweiterbarkeit

Vor der Implementierung klären:
- Wie Modi registriert werden
- Wie sie Fähigkeiten deklarieren [Vorschlag: Fähigkeiten-Manifest
  mit Inhaltstypen, Effekten, Eingaben, Regeln, gültigen
  Kombinationen und Spielerzahl-Grenzen]
- Wie sie auf gemeinsame Mechanismen zugreifen
- Wie Zustände gespeichert werden
- Wie Aktionen ausgelöst und validiert werden

[Vorschlag] Abstraktionen aus zwei konkreten Modi ableiten
(Quiz und Kachelwand), statt vorab ein großes Framework zu bauen.
Modi werden nacheinander gebaut.

## 8. Multiplayer und Echtzeit

Der Server ist maßgeblich für den Spielzustand. Clients legen keine
verbindlichen Ergebnisse oder Punkte fest. Echtzeittechnologie offen.

Buzzer: Der Server entscheidet nach Ankunftsreihenfolge; leichte
Unfairness durch Latenz ist akzeptiert (bestätigt).

## 9. Geheimhaltung

[Vorschlag, bestätigt als Ziel: "kein Mogeln"] Der Server liefert
jedem Client nur, was dessen Rolle sehen darf (rollenbasierte
Zustandsprojektion):
- Spieler sehen z. B. nicht die richtige Antwort und nicht die
  verdeckten Antworten anderer.
- Der GM sieht zusätzlich die richtige Antwort und die Antworten.
- Bei Songs nur der Ausschnitt, der gerade läuft, ohne Titelangaben aus
  der Datei. Umgesetzt in `app/server/mp3.js` und `songs.js`.
- Bei Bildeffekten nur serverseitig berechnete Stufen, nie das Original
  vorab. Umgesetzt in `app/server/media.js` und
  `app/server/modes/quiz/reveal.js`.

Da der Quizmaster nie mitspielt (D031), hat kein Spieler vorab Zugriff
auf die Lösungen.

## 10. Sicherheit

- Serverseitige Prüfung aller Eingaben
- Zugriffskontrolle auf gespeicherte Spiele (Nutzer nur eigene,
  Admin alle)
- Alles privat: Zugang nur per Einladungscode, Schutz vor Raten
  des Codes
- Sichere Authentifizierung für vom Admin angelegte Accounts
- Gast-Token im Cookie: nur für Wiederbeitritt, keine Rechte
  über die Sitzung hinaus
- Spieler-Kennung im Cookie: nur für die Gesamtrangliste, keine Rechte;
  auf dem Server liegt nur ihr Hash
- Schutz vor manipulierten Ergebnissen
- Sichere Verarbeitung von Uploads (ab Kachelwand)
- Missbrauchsschutz für Gästenamen

## 11. Datenmodell (Vorschlag, noch offen)

Zentral ist ein versioniertes, validierbares Schema für gespeicherte
Spiele (vermutlich JSON). Es verbindet Editor, Speicherung, Sitzung
und Modi. Eine Sitzung bekommt beim Start einen Snapshot des Spiels
[Vorschlag; Alternative: Bearbeitungssperre].

## 12. Umsetzung in Stage 1

[Bestätigt] vServer, keine Datenbank, Dateien (D036).
[Technische Empfehlung, so umgesetzt]
- Ein Node.js-Prozess (modularer Monolith), kein Framework
- WebSockets für Live-Zustand, HTTP für alles andere
- Oberfläche in HTML, CSS und JavaScript ohne Build-Schritt
- Ein JSON-File pro Quiz und pro Runde, mit Versionsfeld
- Modi registrieren sich in `app/server/modes/index.js`; Eingabearten
  des Quiz liegen einzeln in `app/server/modes/quiz/inputs/`

Grenze: Es darf nur ein Prozess laufen, da der Zustand im Speicher liegt.

Bilder liegen je in einem Ordner unter `data/images`; `sharp` verkleinert
sie und berechnet die Stufen. SVG ist aus Sicherheitsgründen gesperrt.

Songs liegen unter `data/songs`. Sie kommen in Teilen unter 1 MB an, damit
nginx sie mit Standardeinstellung durchlässt. Der Server gibt den
Startzeitpunkt jedes Ausschnitts vor, die Geräte spielen ihn über Web Audio.

Offen: Migration bei Schema-Änderungen.
