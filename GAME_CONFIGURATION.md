# Game Configuration – Quiztory

Stand: 22.12.2026

## Grundprinzip

Ein Spiel wird aus Konfigurationsebenen aufgebaut. Der Spielmodus
bestimmt, welche Optionen verfügbar sind. Nutzer konfigurieren
vorhandene Mechanismen, programmieren aber keine.

## Ebene 0 – Gamemaster

In v1.0 ist der Gamemaster immer vorhanden. Die Option
"Ohne Gamemaster" ist eine spätere Option und erscheint in v1.0
nicht im Editor. Der GM ist ein reiner Moderator (D018).

Die tatsächlichen Berechtigungen werden granular pro Aktion
festgelegt (D006).

## Ebene 1 – Spielmodus

v1.0: Quiz. Danach Kachelwand. Weitere: Glücksrad, Familienduell-artig,
Bilderrätsel, Audio-Quiz, Party-/Eliminierungsspiele.

## Ebene 2 – Inhalt

Quiz v1.0: Fragetext und Antworten, seit v2 auch ein Bild (D037)
oder ein Song (D042). Der
Fragetyp (feste Optionen, eintippen oder mündlich) wird pro Frage festgelegt (D024).

Später: Videos, Hinweise, Erklärungen, Kategorien.
Inhalte werden manuell erstellt (D023).

## Ebene 2.1 – Inhalt bearbeiten und anpassen

Optionale Effekte:
- Bild (umgesetzt, D037): unscharf, aufdecken von oben, unten, links oder
  rechts, Tempo einstellbar
- Song (umgesetzt, D042): Ausschnitte mit einstellbarer Dauer. Tonhöhe
  wäre später möglich.
- Bilder decken sich zeitgesteuert auf. Weitere Automatisierung kommt
  später.

## Ebene 3 – Eingabe

Mögliche Eingabemethoden: Buzzer, Abstimmung, verdeckte Antworten,
offene Antworten, GM-Auswahl, Reihenfolge.

Im Quiz v1.0 pro Frage wählbar (D025):
- Verdeckt für alle (Änderung der Antwort ja/nein einstellbar)
- Buzzer
- Reihum

## Ebene 4 – Spielregeln

Im Quiz v1.0 pro Frage:
- Punktwert (fest, GM ändert ihn nicht)
- Buzzer/Reihum: kein Abzug oder Abzug in Höhe des Punktwerts
- Buzzer: Antwortzeit nach dem Buzzern, pro Frage per Regler (D039)
- Verdeckt: Antwort änderbar ja/nein

Plattformweite Werte (konfigurierbar, nicht im Code fest):
- Maximale Spielerzahl (v1.0: 4 plus GM)

Spielende, Gleichstand und Punkteanzeige: D033, D034.

[Annahme] Neue Fragen übernehmen Eingabeart und Punkte der letzten Frage.

## Trennung von festen Regeln und GM-Aktionen

Beispiel 1: Eine richtige Antwort ist fest 500 Punkte wert. Der GM
bestimmt, wer die Punkte bekommt, ändert aber den Wert nicht.

Beispiel 2: Das Beenden einer Antwortphase ist in v1.0 eine
GM-Aktion. Ein Zeitlimit wäre später eine Regel, die ein System-Timer
ausführt. Zeitgesteuert sind nur Buzzer und Bilder (D026, D029, D037). Beim verdeckten
Antworten sieht der GM nur einen Hinweis "alle haben geantwortet".

## Abhängigkeiten

Der Spielmodus bestimmt Inhalte, Effekte, Eingaben und Regeln.
Gültige Kombinationen werden im Fähigkeiten-Manifest des Modus
deklariert [Vorschlag]; der Editor zeigt nur zulässige Optionen.

## Erweiterungsprinzip

Neue Modi und Mechanismen sollen ergänzt werden können, ohne die
Konfigurationsstruktur oder bestehende Modi zu beeinträchtigen.
