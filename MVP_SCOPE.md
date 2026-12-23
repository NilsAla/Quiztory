# MVP Scope – Quiztory

Stand: 22.12.2026

## 1. Ziel

Das MVP (Version 1.0) soll zeigen, dass Nutzer eigene Spiele
erstellen, speichern und mit Freunden spielen können.

## 2. Funktionsumfang

### Benutzerkonten
- Der Admin legt Accounts an und gibt sie weiter (keine
  Selbstregistrierung).
- Nutzer können sich anmelden und abmelden.
- Nutzer speichern und verwalten eigene Spiele.
- Accountverwaltung im Web für Admins (D054), dazu per Befehl auf dem
  Server.
- Zwei-Faktor-Anmeldung für Admins (D059).

### Spielverwaltung
- Spiele erstellen, bearbeiten, speichern, laden.
- Nutzer ändern und löschen nur eigene Spiele; der Admin alles.

### Multiplayer
- Sitzung starten, Beitritt per Code, Link oder QR-Code (D035).
- Gäste mit selbstgewähltem Namen, ohne Account.
- Lobby mit Spielerliste.
- Der Gamemaster startet das Spiel.
- Maximal 4 Spieler plus GM (konfigurierbar, nicht im Code fest).
  Seit D067 in der Lobby auf 8 umstellbar.
- Wiederverbinden per Cookie-Token, ohne Frist.
- Fällt der GM aus, pausiert die Runde (D031).
- Runden werden gespeichert: fortsetzen, neu starten, löschen (D032).

### Gamemaster
Vollständig GM-gesteuert (D007). Der GM ist reiner Moderator.

### Spielmodus
Nur der **Quiz-Modus** (D012):
- Fragetyp pro Frage: feste Optionen oder offen
- Eingabearten: verdeckt für alle, Buzzer, Reihum
- Buzzer mit Timer, für alle sichtbar (D029), Zeit pro Frage
  einstellbar (D039)
- Punkte pro Frage, Abzugsregel bei Buzzer/Reihum
- Punkte-Overlay und Leaderboard (D033, D034)
- Nur Text [Annahme]
Details: QUIZ_MODE.md

## 3. Nicht Bestandteil des MVP

- Timer außer beim Buzzer, automatisches Beenden von Phasen
- Vollständige Automatisierung
- Kachelwand und weitere Modi (Kachelwand folgt direkt danach)
- Bilder, Audio, Video und Effekte (Bilder sind seit v2 dabei, D037)
- Skripte oder Generatoren für Fragen
- Spielform mit mitspielendem GM (seit D069 möglich)
- Mehr als 4 Spieler (seit D067 bis 8 möglich)
- Komplexe Kombinationen mehrerer Mechanismen
- Experimentiermodus
- Umfangreiche Statistiken
- Öffentliche Spielebibliothek, Bewertungen
- Teams

## 4. Qualitätsanforderungen

Stabil, einfach bedienbar, zuverlässiger Multiplayer, sicher
gespeicherte Spiele, erweiterbar, klare Oberfläche.
Geheime Inhalte (z. B. richtige Antworten, verdeckte Antworten
anderer Spieler) dürfen nicht an Clients ausgeliefert werden, die
sie nicht sehen dürfen.

## 5. Abnahmekriterien

1. Der Admin kann ein Konto anlegen, und der Nutzer kann sich damit
   anmelden.
2. Ein Nutzer kann ein Quiz-Spiel erstellen.
3. Ein Nutzer kann es speichern.
4. Ein Nutzer kann es später erneut laden.
5. Eine Sitzung kann gestartet werden.
6. Gäste können per Einladungscode mit Namen beitreten.
7. Ein Gamemaster kann den Spielablauf steuern.
8. Die Spieler sehen den aktuellen Spielzustand.
9. Das Spiel kann ordnungsgemäß beendet werden.
10. Ein getrennter Spieler kann sich wieder verbinden und behält
    seinen Punktestand.
11. Fällt der GM aus, pausiert das Spiel, bis er zurück ist.
12. Nur wer zuerst buzzert, kann antworten. Nach Ablauf der Zeit oder einer
    falschen Antwort ist der Buzzer für die anderen wieder frei.
13. Reihum gibt eine falsch beantwortete Frage an die nächste Person.
14. Nach der letzten Frage erscheint das Leaderboard; Punktgleiche
    gewinnen gemeinsam.
15. Eine nicht beendete Runde lässt sich nach einem Serverneustart
    fortsetzen.
