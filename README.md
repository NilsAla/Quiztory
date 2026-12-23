<p align="center">
  <img src="docs/bilder/titel.png" alt="Quiztory: Der Quizabend mit Freunden. Handy raus, Code rein, buzzern!" width="100%">
</p>

<p align="center">
  <img alt="Node.js ab Version 20" src="https://img.shields.io/badge/Node.js-ab%2020-178055?style=flat-square">
  <img alt="Ohne Datenbank" src="https://img.shields.io/badge/Datenbank-keine-ffc93c?style=flat-square">
  <img alt="Bis 8 Spieler" src="https://img.shields.io/badge/Spieler-bis%208-f0492e?style=flat-square">
  <img alt="Hell und dunkel" src="https://img.shields.io/badge/Design-hell%20%26%20dunkel-0e272c?style=flat-square">
</p>

<p align="center">
  <a href="#so-läuft-eine-runde">Ablauf</a> ·
  <a href="#zehn-fragearten">Fragearten</a> ·
  <a href="#für-quizmaster">Für Quizmaster</a> ·
  <a href="#für-spieler">Für Spieler</a> ·
  <a href="#für-admins">Für Admins</a> ·
  <a href="#loslegen">Loslegen</a> ·
  <a href="#technik">Technik</a>
</p>

**Quiztory** ist eine Website für Quizabende. Eine Person baut das Quiz und
leitet die Runde, alle anderen spielen am eigenen Handy mit. Mitspieler
brauchen keine App und keinen Account, nur einen Code.

## So läuft eine Runde

<p align="center">
  <img src="docs/bilder/runde.gif" alt="Links die Ansicht des Quizmasters, rechts zwei Handys. Ein Bild wird langsam scharf, Lea buzzert, Mia wertet die Antwort als richtig, alle sehen die Lösung." width="100%">
</p>

1. **Quiz aussuchen und starten.** Es gibt einen Code aus zwei Wörtern, zum
   Beispiel `tiger-pizza`, dazu einen Link und einen QR-Code.
2. **Alle kommen dazu.** Code eintippen oder QR-Code scannen, Namen wählen, fertig.
3. **Spielen.** Vor jeder Frage sehen alle, was gleich kommt. Der Quizmaster
   öffnet die Frage, hört zu, wertet und löst auf.
4. **Feiern.** Am Ende gibt es eine Rangliste, und die Punkte wandern in die
   Gesamtrangliste.

<table>
  <tr>
    <td width="68%"><img src="docs/bilder/lobby.png" alt="Lobby mit Code, QR-Code, Link und Spielerliste"></td>
    <td width="32%"><img src="docs/bilder/start.png" alt="Startseite auf dem Handy mit Feld für den Code"></td>
  </tr>
  <tr>
    <td align="center"><b>Lobby</b> beim Quizmaster</td>
    <td align="center"><b>Startseite</b> auf dem Handy</td>
  </tr>
</table>

## Zehn Fragearten

Jede Frage im Quiz kann eine andere Art haben.

### 🎨 Doodle

Eine Person bekommt ein Wort und zeichnet auf dem Handy. Die anderen sehen jeden
Strich live und buzzern. Wer es errät und wer gezeichnet hat, bekommen beide
Punkte. Danach ist die nächste Person dran, bis jeder einmal gezeichnet hat.

<p align="center">
  <img src="docs/bilder/doodle.gif" alt="Lea zeichnet ein Haus mit Sonne, Ben sieht live zu, buzzert und errät es" width="620">
</p>

### ⏳ Früher oder später und 🔢 Sortieren

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/bilder/frueher-spaeter.gif" alt="Eine Karte wird nach links oder rechts gezogen" width="330"></td>
    <td width="50%" align="center"><img src="docs/bilder/sortieren.gif" alt="Tiere werden mit dem Finger nach Größe sortiert" width="330"></td>
  </tr>
  <tr>
    <td valign="top"><b>Früher oder später:</b> Reihum zieht jeder die neue Karte nach links oder rechts. Geht auch mit weniger/mehr und kleiner/größer.</td>
    <td valign="top"><b>Sortieren:</b> Alle bringen dieselbe Liste in die richtige Reihenfolge. Punkte gibt es für jeden richtigen Platz.</td>
  </tr>
</table>

### Und der Rest

<table>
  <tr>
    <td width="33%"><img src="docs/bilder/auswahl.png" alt="Auswahlfrage mit aufgelöster Antwort und den Namen der Spieler"></td>
    <td width="33%"><img src="docs/bilder/schaetzen.png" alt="Schätzfrage mit Lösung und Abstand aller Spieler"></td>
    <td width="33%"><img src="docs/bilder/hinweise.png" alt="Hinweis-Frage mit zwei Tipps und Buzzer im dunklen Design"></td>
  </tr>
  <tr>
    <td valign="top">🔠 <b>Auswahl</b><br>2 bis 6 Antworten. Beim Auflösen sieht man, wer was genommen hat.</td>
    <td valign="top">🎯 <b>Schätzen</b><br>Alle tippen verdeckt eine Zahl. Wer am nächsten dran ist, gewinnt.</td>
    <td valign="top">🕵️ <b>Hinweise</b><br>3 bis 5 Tipps, vom schweren zum leichten. Jeder weitere Tipp kostet Punkte.</td>
  </tr>
  <tr>
    <td><img src="docs/bilder/song.png" alt="Song-Frage mit laufendem Ausschnitt und Buzzer"></td>
    <td><img src="docs/bilder/quickfire.png" alt="Abstimmung über die dümmste Antwort"></td>
    <td><img src="docs/bilder/eintippen.png" alt="Offene Frage mit Textfeld"></td>
  </tr>
  <tr>
    <td valign="top">🎸 <b>Song</b><br>MP3 hochladen und in kurzen Ausschnitten spielen, nur beim Quizmaster oder auf allen Handys.</td>
    <td valign="top">🔥 <b>Quick Fire</b><br>Jeder beantwortet laut eine eigene Frage. Dann stimmen alle ab, wer die dümmste Antwort hatte. Das gibt Minuspunkte.</td>
    <td valign="top">✍️ <b>Eintippen</b><br>Freie Antwort. Der Quizmaster entscheidet, was zählt.</td>
  </tr>
</table>

Dazu kommt 🎤 **Mündlich**: Buzzern, Antwort laut sagen, der Quizmaster tippt auf
Richtig oder Falsch. Genau das läuft oben im ersten GIF.

### Pro Frage einstellbar

| | |
|---|---|
| **Wer antwortet** | Je nach Frageart: alle gleichzeitig, Buzzer oder reihum |
| **Bilder** | Sofort da, von oben, unten, links oder rechts aufgedeckt oder erst unscharf und dann immer klarer. Das Tempo ist einstellbar. |
| **Antwortzeit** | 2 bis 60 Sekunden nach dem Buzzern, per Schieberegler |
| **Songs** | Länge pro Ausschnitt, weiterlaufen oder jedes Mal von vorne |
| **Punkte** | Frei wählbar, bei Buzzer und reihum auf Wunsch mit Minuspunkten für falsche Antworten |
| **Antwort ändern** | Wenn alle gleichzeitig antworten, dürfen sie sich auf Wunsch bis zum Schluss umentscheiden |

## Für Quizmaster

### Quiz bauen

<p align="center">
  <img src="docs/bilder/editor.png" alt="Editor mit Auswahl der Frageart, Fragetext und Bild" width="720">
</p>

- Frageart oben antippen, darunter erscheinen nur die passenden Felder.
- Bilder und Songs per **Drag & Drop** ablegen, Bilder auch mit **Strg + V** einfügen.
- Bild beschreiben und **von Gemini malen lassen** (kostet bei Google ein paar Cent).
- Jedes Quiz ist erst einmal privat. Auf Wunsch dürfen andere Quizmaster es
  **spielen** oder auch **bearbeiten**.
- Im **Probelauf** spielt man das ganze Quiz allein durch, ohne Code und Mitspieler.

### Quiz von der KI schreiben lassen

<p align="center">
  <img src="docs/bilder/ki.png" alt="Seite Quiz mit KI erstellen: Thema, Zielgruppe, Schwierigkeit, Anzahl und Fragearten" width="600">
</p>

Thema eingeben, Wissensstand, Schwierigkeit und Fragearten wählen, den Rest
schreibt Google Gemini. Auf Wunsch sucht Quiztory passende Bilder bei Wikipedia
und Wikimedia Commons. Danach lässt sich alles im Editor ändern. Jeder
Quizmaster nutzt dafür den eigenen Gemini-Schlüssel und das eigene Modell.
Song-Fragen schreibt die KI nicht.

### Runde leiten

<p align="center">
  <img src="docs/bilder/uebersicht.png" alt="Übersicht mit eigenen Quizzen, Quizzen von anderen und einer aktiven Runde" width="100%">
</p>

- **Ich spiele mit:** eigener Platz in der eigenen Runde, mit Buzzer und Punkten.
  Die Lösung bleibt auch für den Quizmaster verdeckt, bis er geantwortet hat.
- **Ich rate mit:** nur leiten, aber die Lösung verdecken, bis jemand buzzert
  oder alle geantwortet haben.
- **Gerade aktiv bei anderen:** laufende Runden anderer Quizmaster sehen und
  einsteigen, solange sie noch in der Lobby sind.
- **Bis 4 oder bis 8 Spieler.** Die Lobby sagt vorher, ob das Quiz dafür reicht.
- Runden werden gespeichert. Man kann sie später fortsetzen oder neu starten.

## Für Spieler

- **Kein Account.** Code und Name reichen.
- **Verbindung weg?** Einfach die Seite wieder öffnen, Platz und Punkte sind noch da.
- **Rangliste** jederzeit per Knopf, die eigenen Punkte stehen immer oben.
- **Gesamtrangliste** über alle beendeten Runden mit mindestens zwei Spielern.
  Ein Cookie merkt sich, wer man ist.
- **Namen ändern** geht jederzeit, die Punkte bleiben.
- **Hilfe-Knopf:** Fehler oder Idee direkt aus dem Spiel an die Admins schicken.
- **Hell und dunkel**, vom kleinen Handy bis zum großen Bildschirm.

<p align="center">
  <img src="docs/bilder/rangliste.png" alt="Gesamtrangliste im dunklen Design" width="280">
</p>

## Für Admins

- Accounts im Web anlegen und löschen. Eine offene Registrierung gibt es nicht.
- Spieler der Gesamtrangliste umbenennen, zusammenlegen, trennen oder löschen.
- Meldungen aus dem Spiel lesen, samt Frage, Spielstand und Verlauf der Runde.
- Die Verwaltung ist mit **Zwei-Faktor-Anmeldung** geschützt (TOTP, mit
  Ersatzcodes).

## Loslegen

Gebraucht wird nur [Node.js](https://nodejs.org) ab Version 20.

```bash
git clone https://github.com/NilsAla/Quiztory.git
cd Quiztory/app
npm install
npm run user -- add mia     # erster Account, wird automatisch Admin
npm start
```

Dann <http://localhost:3000> öffnen und anmelden. Damit Handys im selben WLAN
mitspielen können:

```bash
HOST=0.0.0.0 PUBLIC_URL=http://<IP-des-Rechners>:3000 npm start
```

Wie Quiztory mit HTTPS auf einem eigenen Server läuft, wie Updates gehen und
welche Einstellungen es gibt, steht in **[app/README.md](app/README.md)**.

## Technik

| | |
|---|---|
| **Server** | Node.js mit nur drei Paketen: `ws`, `sharp` und `qrcode` |
| **Oberfläche** | HTML, CSS und JavaScript, ohne Framework und ohne Build-Schritt |
| **Live-Verbindung** | WebSocket, der Server entscheidet alles |
| **Daten** | Dateien in einem Ordner statt Datenbank |
| **Tests** | `npm test` im Ordner `app` |

**Kein Schummeln:** Der Server schickt die Lösung erst an ein Handy, wenn sie dort
auch zu sehen sein darf. Auch unscharfe Bilder werden auf dem Server unscharf gemacht.

**Deine Daten bleiben bei dir:** Quizze, Bilder, Songs, Runden und Accounts
liegen nur auf dem eigenen Server und nie in diesem Repository. Passwörter
werden nur als Hash gespeichert, Gemini-Schlüssel verschlüsselt. Nur wer die KI
benutzt, schickt dafür Thema, Einstellungen und Bildbeschreibungen an Google und
Suchbegriffe für Bilder an Wikipedia.

## Wie es weitergehen soll

Das Quiz ist der erste Spielmodus. Der Aufbau ist so gemacht, dass weitere
dazukommen können, ohne das Quiz umzuschreiben. Als Nächstes geplant ist eine
**Kachelwand**. Weitere Ideen sind Glücksrad, ein Spiel im Stil von
Familienduell und Partyspiele zum Ausscheiden.

<details>
<summary><b>Alle Projektdokumente</b></summary>

<br>

| Datei | Inhalt |
|---|---|
| [app/README.md](app/README.md) | Starten, Accounts, Server, Einstellungen |
| [DECISIONS.md](DECISIONS.md) | Bestätigte Entscheidungen |
| [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md) | Offene Fragen und unbestätigte Vorschläge |
| [TODO.md](TODO.md) | Arbeitsplan |
| [GDD.md](GDD.md) | Spielkonzept und langfristige Idee |
| [MVP_SCOPE.md](MVP_SCOPE.md) | Umfang der ersten Version |
| [QUIZ_MODE.md](QUIZ_MODE.md) | Der Quiz-Modus im Detail |
| [GAME_CONFIGURATION.md](GAME_CONFIGURATION.md) | Konfigurationsebenen |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Aufbau und Anforderungen |
| [USER_FLOWS.md](USER_FLOWS.md) | Abläufe aus Nutzersicht |
| [CLAUDE.md](CLAUDE.md) | Arbeitsanweisungen für Claude |

Zeichen in den Dokumenten: **[Bestätigt]** ist entschieden, **[Vorschlag]** eine
Empfehlung, **[Annahme]** nicht ausdrücklich bestätigt, **[Offen]** noch
ungeklärt.

</details>

---

<sub>Namen, Quizze und Punkte auf den Bildern sind ausgedacht. Schrift:
<a href="https://github.com/hafontia/Fredoka-One">Fredoka</a>, SIL Open Font License.</sub>
