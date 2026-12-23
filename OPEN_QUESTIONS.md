# Open Questions – Quiztory

Stand: 23.12.2026

Fragen gelten erst als entschieden, wenn sie ausdrücklich getroffen
und in DECISIONS.md dokumentiert wurden. Einträge mit **[Vorschlag]**
sind Empfehlungen, keine Beschlüsse. Einträge mit **[Annahme]** wurden
nicht widersprochen, aber nicht ausdrücklich bestätigt.

## A. Annahmen aus der Umsetzung von Stage 1

So gebaut, weil eine Festlegung nötig war. Noch nicht ausdrücklich
bestätigt und leicht änderbar.

- [ ] [Annahme] Antwortzeit nach dem Buzzern (D039): Regler von 2 bis 60
      Sekunden. Voreingestellt sind 3 zum Antippen und 15 zum Eintippen.
- [ ] [Annahme] Nach dem Buzzern nicht zu antworten zählt wie eine
      falsche Antwort, auch beim Punktabzug.
- [ ] [Annahme] Neue Fragen übernehmen Eingabeart und Punkte der letzten
      Frage. Einen eigenen Standardwert im Quiz gibt es nicht mehr.
- [ ] [Annahme] Reihum: Die nächste Frage beginnt bei der Person nach
      der, die zuletzt dran war. Erster ist, wer zuerst beigetreten ist.
- [ ] [Annahme] Reihum: Getrennte Spieler werden ausgelassen, der
      Quizmaster kann die aktuelle Person überspringen (ohne Abzug).
- [ ] [Annahme] Reihum hat dieselbe Abzugsregel wie der Buzzer.
- [ ] [Annahme] Falsche Antworten sind bei Buzzer und Reihum für alle
      sichtbar.
- [ ] [Annahme] 2 bis 6 Antwortoptionen, genau eine ist richtig.
- [ ] [Annahme] Offene Antworten bewertet der Quizmaster.
- [ ] [Annahme] Eine Runde nutzt eine Kopie des Quiz. Ein Neustart lädt
      den aktuellen Stand des Quiz.
- [ ] [Annahme] Neue Spieler können nur in der Lobby beitreten.
- [ ] [Annahme] Doppelte Namen sind nicht erlaubt. Ist ein Spieler
      getrennt, kann er mit Code und Name vom neuen Gerät zurückkehren.
- [ ] [Annahme] Der Quizmaster kann Spieler in der Lobby entfernen.
- [ ] [Annahme] Mindestens ein Spieler ist zum Start nötig.
- [ ] [Annahme] Tippen auf das Punkte-Overlay zeigt alle Punktestände.

Bilder und mündliche Antworten (v2):

- [ ] [Annahme] Beim Buzzern hält das Aufdecken an, nach einer falschen
      Antwort läuft es weiter. Nach dem Auflösen sehen alle das ganze Bild.
- [ ] [Annahme] Tempo: 5 bis 60 Sekunden bis zum ganzen Bild. Auch
      "Sofort ganz zeigen" ist möglich.
- [ ] [Annahme] Mündlich hat ohne Einstellung kein Zeitlimit. Mit Limit
      ist der Timer nur eine Anzeige: Auch danach entscheidet der
      Quizmaster, niemand fliegt automatisch raus.
- [ ] [Annahme] Die eigene Wahl ist bis zum Auflösen gelb.
- [ ] [Annahme] Schätzfragen (D044): Bei gleichem Abstand bekommen alle
      davon die vollen Punkte. Es antworten immer alle gleichzeitig.
- [ ] [Annahme] Gemini-Schlüssel (D047) liegen verschlüsselt auf dem
      Server. Nach dem Speichern zeigt die Oberfläche sie nicht mehr an.
- [ ] [Annahme] KI-Bilder (D055): Quiztory nimmt automatisch Nano Banana 3,
      sonst ein anderes Modell der Familie. Querformat 4:3, höchstens 40
      Bilder pro Account und Stunde, Abrechnung über den eigenen Schlüssel.
      Braucht es eine Modellwahl?
- [ ] [Annahme] KI-Quizze (D046): höchstens 20 Quizze pro Account und Stunde, 3 bis 30 Fragen.
      Fertige Quizze sind privat und werden vor dem Spielen geprüft.
- [ ] [Annahme] KI-Bilder sind Hauptbilder aus Wikipedia mit freier Lizenz.
      Urheber und Lizenz stehen beim Bild, für Spieler ab dem Auflösen.
- [ ] Soll es später auch einen KI-Quizmaster geben, der live leitet?
- [ ] [Annahme] Neue und bestehende Quizze sind erst mal privat (D045).
- [ ] [Annahme] Bearbeiten durch andere (D051) geht nur bei Quizzen, die
      alle Gamemaster sehen. Wer es sehen und bearbeiten darf, stellt nur
      der Besitzer ein. Ändern zwei gleichzeitig, wird vor dem Überschreiben
      gewarnt.
- [ ] [Annahme] Songs von vorne (D050): Wird ein Ausschnitt durch den Buzzer
      unterbrochen, kommt er danach noch mal in gleicher Länge. Neue
      Song-Fragen übernehmen Sekunden und Abspielart der letzten.
- [ ] [Annahme] Songs (D042): 1 bis 30 Sekunden pro Klick, voreingestellt 5;
      höchstens 25 MB. Jeder Klick macht dort weiter, wo der Song aufgehört
      hat, am Ende beginnt er von vorn. Buzzern hält ihn an. Vor dem ersten
      Klick sind die Buzzer gesperrt. Der Ton läuft zuerst nur beim
      Quizmaster.
- [ ] [Annahme] Ankündigung (D041): Der Quizmaster gibt die Frage per Knopf
      frei, kein automatischer Countdown (passend zu D026). Spieler sehen
      Art, Antwortform, Zeit, Bildeffekt und Punkte, aber nicht die Frage.
      Es geht mit Buzzer und Reihum, nicht mit "alle gleichzeitig".
- [ ] [Annahme] Ein Bild pro Frage, JPG, PNG, WebP oder GIF (ohne
      Animation), verkleinert auf höchstens 1000 Pixel.
- [ ] [Annahme] Bilder, die in keinem Quiz und keiner Runde mehr
      vorkommen, werden nach einem Tag gelöscht.

## B. Quiz-Modus

- [ ] Reihum und Buzzer mit festen Optionen: Mit jeder falschen Antwort
      wird es für die Nächsten leichter. Bei 4 Optionen und 4 Spielern
      bleibt dem Letzten nur die richtige. So lassen?
- [ ] Mehrere richtige Antworten bei festen Optionen?

## C. Benutzer und Accounts

- [x] Oberfläche und Admin-Rolle in der Website: ja (D054).
- [ ] [Annahme] Der erste Account ist automatisch Admin. Weitere Admins
      ernennt ein Admin.
- [ ] [Annahme] Alle Admins sind gleichgestellt. Den eigenen Account kann
      niemand löschen oder herabstufen, so bleibt immer ein Admin übrig.
- [ ] [Annahme] Wird ein Account gelöscht, gehen seine Quizze und Runden an
      den Admin, der ihn löscht.
- [ ] [Annahme] Neue Accounts bekommen ein zufälliges Passwort, das einmal
      angezeigt wird. Ändern geht in den Einstellungen.
- [ ] [Annahme] Spieler verwalten heißt: umbenennen, zusammenlegen, trennen
      und löschen. Sperren gibt es nicht, ein Cookie lässt sich leicht löschen.
- [ ] Admins sehen private Quizze anderer nicht. D015 sagt "Macht über
      alles": Soll das so weit gehen?

## D. Spiele und Eigentum

- [x] Alles bleibt privat; kein Unbefugter soll spielen können
      (Anforderung des Projektinhabers).
- [ ] Können Nutzer Spiele kopieren oder teilen?
- [ ] Öffentliche Spielebibliothek (langfristig)?
- [ ] Versionierung gespeicherter Spiele?

## E. Multiplayer und Sitzung

- [ ] Sollen neue Spieler während des Spiels beitreten können?
- [ ] Sollen alte Runden irgendwann automatisch gelöscht werden?
      (Stage 1: Sie bleiben, bis der Quizmaster sie löscht.)

## F. Spielmodi

- [ ] Welche Modi folgen nach Kachelwand?
- [ ] Können mehrere Modi in einer Sitzung kombiniert werden?
- [ ] Wie frei darf der spätere Experimentiermodus sein (Konflikt
      mit D002)?
- [ ] Zurückgestellt: Von der Plattform bereitgestellte Generatoren
      (z. B. zufällige Fragen aus einem Pool) als eigener Inhaltstyp.
      Nutzer-Skripte sind ausgeschlossen (D023).

## G. Inhalte und Medien (ab Kachelwand relevant)

- [x] Bilder: Upload, siehe Abschnitt A
- [x] Audio: MP3, Ton wahlweise beim Quizmaster oder bei allen (D042)
- [ ] Videos unterstützen?
- [ ] Rechtliche Verantwortung für hochgeladene urheberrechtlich
      geschützte Inhalte (Betreiber haftet möglicherweise)?
- [ ] Inhalte wiederverwenden?

## H. Technik und Betrieb

- [x] Betrieb auf vServer, ohne Datenbank (D036)
- [ ] [Technische Empfehlung, so umgesetzt] Node.js ohne Framework,
      WebSockets, Oberfläche ohne Build-Schritt
- [ ] Domain und HTTPS?
- [ ] Backups (Ordner `app/data`)?
- [x] Bilder liegen als Dateien im Datenordner
- [ ] Unterstützte Sprachen (nur Deutsch?)?
- [ ] DSGVO, Impressum, Datenschutz bei Gästenamen und Sitzungsdaten?
      Seit D053 bleiben Name und Punkte dauerhaft gespeichert. Es gibt
      einen Hinweis beim Beitritt, und Admins können Spieler löschen (D054).
- [ ] [Annahme] Gesamtrangliste (D053): Sortiert wird nach Punkten, Siege und
      Runden stehen dabei. Es zählen nur Runden bis zum Ende mit mindestens
      zwei Spielern, ab dem Einbau.
- [ ] [Annahme] Eine Person ist ein Browser plus Name. Ein anderes Handy
      oder ein anderer Name ergibt einen neuen Eintrag.
- [ ] [Annahme] Die Gesamtrangliste sehen nur Gamemaster und wer selbst
      schon eine Runde zu Ende gespielt hat.

## I. Design und Bedienung

- [x] Kein gemeinsamer Bildschirm, jeder am eigenen Gerät (D028)
- [x] Hell und dunkel, alle Gerätegrößen (D048)
- [x] Bedienung des Frage-Editors (D049)
- [ ] [Annahme] Anfangs gilt die Einstellung des Geräts, der Knopf oben
      schaltet um. Die Wahl bleibt in diesem Browser gespeichert.
- [ ] [Annahme] Im Editor ist immer nur eine Frage aufgeklappt. Punkte,
      Zeit und Abzug stecken eingeklappt darunter.
- [ ] Anzeige für Gruppen von 9 oder mehr Spielern?

## J. Dokumentenpflege

- [ ] Listen späterer Funktionen stehen in GDD.md (Abschnitt 12),
      MVP_SCOPE.md (Abschnitt 3) und TODO.md. Sie sollen
      zusammengeführt werden.
- [ ] Rolle des Admins technisch konkretisieren.
