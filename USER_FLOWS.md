# User Flows – Quiztory

Stand: 22.12.2026

## 1. Anmeldung

1. Der Admin legt einen Account an und gibt die Zugangsdaten weiter.
2. Der Nutzer meldet sich an und gelangt zum Dashboard.
(Anlegen und Passwort-Reset: per Befehl auf dem Server.)

## 2. Dashboard

Neues Quiz erstellen, gespeicherte Quizze, eigene Runden (fortsetzen,
neu starten, löschen).

## 3. Spiel erstellen

1. "Neues Spiel erstellen".
2. Spielmodus wählen (v1.0: Quiz). Der Gamemaster ist in v1.0 immer
   vorgesehen, keine Auswahl.
3. Verfügbare Einstellungen werden angezeigt.
4. Fragen erstellen. Pro Frage: Fragetyp, Eingabeart, Punkte und
   Regeln (Abzug, Antwort änderbar).
5. Speichern.
Reihenfolge innerhalb des Editors kann je nach Modus abweichen.

## 4. Spiel bearbeiten

Nur Ersteller oder Admin, andere nur mit Freigabe (D051). Ob eine laufende Sitzung betroffen ist:
Nein, die Runde nutzt eine Kopie [Annahme].

## 5. Sitzung starten

1. Nutzer öffnet ein gespeichertes Spiel und startet eine Sitzung.
2. Er ist Quizmaster. Die Plattform erzeugt Code, Link und QR-Code.
3. Er gelangt in die Lobby.

## 6. Beitritt als Gast

1. Gast gibt den Code ein oder öffnet Link bzw. QR-Code.
2. Gast wählt einen Namen. Der letzte ist schon eingetragen (D053).
3. Gast erhält ein Token im Cookie und landet in der Lobby.
(Doppelte Namen sind nicht erlaubt [Annahme].)

## 7. Lobby

Zeigt Spielname, Einladungscode, Spieler und Status.
Der Quizmaster startet das Spiel.
Maximal 4 Spieler plus GM in v1.0.

## 8. Spielablauf (Quiz)

1. GM startet das Spiel. Vor jeder Frage sehen alle eine Ankündigung,
   was für eine Frage kommt; der GM gibt sie frei (D041).
2. Spieler antworten je nach Eingabeart:
   - Verdeckt: alle antworten, GM sieht Hinweis "alle haben
     geantwortet", beendet die Phase und löst auf.
   - Buzzer: Der Erste hat die eingestellte Zeit zum Antworten, alle sehen den
     Timer. Danach ist der Buzzer für die anderen wieder frei.
     Optional Punktabzug.
   - Reihum: Person an der Reihe antwortet; bei Fehler bekommt die
     nächste dieselbe Frage, bis alle dran waren.
   - Mündlich (Buzzer oder Reihum): Person sagt die Antwort, GM tippt auf
     richtig oder falsch. Ein Bild hält solange an (D037, D038).
3. GM bewertet bei offenen Antworten und vergibt Punkte.
4. GM löst "Nächste Frage" aus.
Details: QUIZ_MODE.md.

## 9. Ausfälle

- Spieler weg: Platz und Punkte bleiben, Rückkehr jederzeit möglich.
- Quizmaster weg: Die Runde pausiert, bis er zurück ist.
- Server neu gestartet: Die Runde wird aus ihrer Datei fortgesetzt.

## 10. Spielende

1. Nach der letzten Frage erscheint das Leaderboard.
2. Bei Gleichstand gewinnen alle Punktgleichen.
3. Der Quizmaster kann die Runde neu starten oder löschen.

## 11. Offene Abläufe

Siehe OPEN_QUESTIONS.md.
