# Quiz-Modus – Quiztory

Stand: 22.12.2026
Erster Spielmodus (D012). Neutrale Bezeichnung: "Quiz".

Legende: [Bestätigt], [Vorschlag], [Annahme], [Offen]

## 1. Grundlagen

- [Bestätigt] Der Gamemaster ist reiner Moderator, kein Spieler.
- [Bestätigt] v1.0 hat maximal 4 Spieler plus GM.
- [Bestätigt] Text und seit v2 auch Bilder (D037). Songs seit
  dem 23.12.2026 (D042).

## 2. Frage (Inhalt)

Pro Frage wird beim Erstellen festgelegt:

| Einstellung | Stand |
|---|---|
| Fragetyp: feste Optionen, eintippen, mündlich (D038) oder schätzen (D044) | Bestätigt |
| Bild mit Effekt und Tempo (D037) | Bestätigt |
| Song mit Sekunden pro Klick, nur mündlich mit Buzzer (D042) | Bestätigt |
| Song läuft weiter oder beginnt immer von vorne (D050) | Bestätigt |
| Eingabeart: verdeckt für alle, Buzzer oder Reihum | Bestätigt |
| Punkte der Frage (fest, durch GM nicht änderbar) | Bestätigt |
| Neue Fragen übernehmen Eingabeart und Punkte der letzten | Annahme |
| Anzahl der Antwortoptionen: 2 bis 6 | Annahme |
| Genau eine richtige Antwort | Annahme |

Inhalt (Text, Antworten) wird getrennt von den Einstellungen
gespeichert (D008).

## 3. Bewertung

- Feste Optionen: Der Server prüft die Antwort automatisch.
- Offene Antworten: [Annahme] Der GM bewertet in v1.0 manuell.
  Automatischer Textvergleich ist Automatisierung und kommt später.
- Schätzfragen: [Bestätigt] Der kleinste Abstand gewinnt, der Server
  rechnet das aus.
- Mündliche Antworten: [Bestätigt] Der GM tippt auf richtig oder falsch.
- Der GM bestimmt, wer die Punkte erhält. Er ändert den Punktwert nicht.

## 4. Eingabearten

### 4.1 Verdeckt für alle

- [Bestätigt] Alle Spieler antworten, ohne die Antworten der anderen
  zu sehen. Der GM beendet die Antwortphase manuell und löst auf.
- [Bestätigt] Kein Zeitlimit bei dieser Eingabeart (D026).
- [Bestätigt] Sind alle Antworten da, sieht der GM einen Hinweis.
  Die Phase endet nicht automatisch.
- [Bestätigt] Ob Spieler ihre Antwort bis zur Auflösung ändern dürfen,
  ist eine Einstellung pro Frage (Ja/Nein).

### 4.2 Buzzer

- [Bestätigt] Wer zuerst drückt, darf antworten. Alle anderen sind
  solange gesperrt.
- [Bestätigt] Danach läuft die pro Frage eingestellte Zeit (D039),
  voreingestellt 3 Sekunden, um am Handy zu antworten. Alle
  sehen den Timer (D029).
- [Bestätigt] Falsche oder keine Antwort: Der Buzzer wird für die
  anderen wieder frei.
- [Annahme] Beim Eintippen sind 15 Sekunden voreingestellt. Mündlich gibt
  es ohne Einstellung kein Limit; mit Limit ist der Timer nur eine Anzeige.
- [Annahme] Während jemand gebuzzert hat, hält das Aufdecken eines
  Bildes an.
- [Bestätigt] Antwortet jemand falsch, darf eine andere Person
  antworten. Dieselbe Person darf pro Frage nicht erneut.
- [Bestätigt] Punktabzug ist pro Frage einstellbar:
  kein Abzug oder Abzug in Höhe der Punkte der Frage.
- [Bestätigt] Haben alle einmal falsch geantwortet, endet die Frage.
  Weiter geht es über einen aktiven Button "Nächste Frage".
- [Annahme] Den Button bedient der GM.
- [Bestätigt, bewusst akzeptiert] Die Ankunftsreihenfolge beim Server
  entscheidet; absolute Fairness bei Latenz ist nicht garantiert.

### 4.3 Reihum

- [Bestätigt] Die erste Frage beginnt bei Spieler eins
  ([Annahme]: zuerst beigetretene Person).
- [Bestätigt] Die Reihenfolge wird über Fragen hinweg fortgesetzt.
- [Bestätigt] Feste Reihenfolge nach Beitrittszeit. Abwesende oder
  übersprungene Personen werden ausgelassen, behalten aber ihren Platz.
- [Bestätigt] Falsche Antwort: Die nächste Person bekommt dieselbe
  Frage, bis alle einmal dran waren. Danach folgt die nächste Frage.
- [Bestätigt] Richtige Antwort: Die Frage endet sofort, die Punkte
  gehen an die antwortende Person.
- [Bestätigt] Fragen laufen in der festgelegten Reihenfolge des Spiels,
  nicht zufällig.
- [Annahme] Fällt die Person, die dran ist, aus, kann der GM sie
  überspringen. Eine Frist gibt es nicht mehr.
- [Annahme] Gleiche Abzugsregel wie beim Buzzer.
- Die Reihenfolge gehört zum Sitzungszustand, nicht zum Spielinhalt.

## 5. Gültige Kombinationen

Nicht jeder Fragetyp passt zu jeder Eingabeart. Das
Fähigkeiten-Manifest des Modus soll jede Kombination ausdrücklich
als gültig oder ungültig markieren. Der Editor zeigt nur gültige
Kombinationen an (D003). [Vorschlag]
Umgesetzt: Mündlich geht nicht mit "verdeckt für alle", Schätzen geht nur
damit, Songs nur mündlich mit Buzzer. Zu klären: Bei festen Optionen mit Buzzer
oder Reihum wird es mit jeder falschen Antwort leichter.

## 6. Spielende (D033, D034)

- [Bestätigt] Ende nach der letzten Frage, danach Leaderboard.
- [Bestätigt] Bei Gleichstand gewinnen alle Punktgleichen.
- [Bestätigt] Der GM sieht immer alle Punkte, Spieler im Overlay oben
  rechts.

## 7. Zustände einer Frage

`intro` (Ankündigung, Spieler kennen nur die Art der Frage, D041) →
`question` (Antworten möglich) → `judging` (nur verdeckt mit offenen
Antworten: GM bewertet) → `reveal` (Lösung sichtbar) → nächste Frage oder
Ende.

Weitere offene Punkte: OPEN_QUESTIONS.md, Abschnitte A und B.
