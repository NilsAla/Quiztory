# Decisions – Quiztory

Dieses Dokument enthält ausschließlich bestätigte Entscheidungen.
Vorschläge und offene Fragen stehen in OPEN_QUESTIONS.md.
Neue Entscheidungen werden mit Datum dokumentiert.

Hinweis: D011 (Technologie-Stack) war offen und wurde nach
OPEN_QUESTIONS.md verschoben. Die ID bleibt reserviert.

---

## D001 – Modulare Plattform (ursprünglich)
Quiztory wird als modulare Quiz- und Partyspiel-Plattform entwickelt.
Neue Spielmodi und Mechanismen sollen ergänzt werden können, ohne
die Anwendung neu zu entwickeln.

## D002 – Keine frei programmierbare Nutzerlogik (ursprünglich)
Nutzer programmieren keine Mechanismen und erstellen keine
beliebigen IF/THEN-Regeln. Sie konfigurieren bereitgestellte
Mechanismen.

## D003 – Spielmodus bestimmt verfügbare Optionen (ursprünglich)
Der Spielmodus bestimmt, welche Inhalte, Effekte, Eingabemethoden
und Regeln verfügbar sind.

## D004 – Konfigurationshierarchie (geändert 22.12.2026)
- Ebene 0: Gamemaster
- Ebene 1: Spielmodus
- Ebene 2: Inhalt
- Ebene 2.1: Inhalt bearbeiten und anpassen
- Ebene 3: Eingabe
- Ebene 4: Spielregeln

Änderung: Im Quiz-Modus werden Eingabe (Ebene 3) und relevante
Regeln (Ebene 4) **pro Frage** festgelegt (siehe D025). Ebene 0 ist
in v1.0 keine Auswahl, da der Gamemaster immer vorhanden ist (D007).
Offen: ob und wie Spiel-Standardwerte mit Überschreibung pro Frage
umgesetzt werden (OPEN_QUESTIONS.md).

## D005 – Gamemaster ist optional (ursprünglich)
Ein Gamemaster ist konzeptionell optional. Seine Auswahl bedeutet
nicht, dass er alle Entscheidungen treffen darf.
In v1.0 ist er immer vorhanden (D007).

## D006 – Granulare Steuerung (ursprünglich)
Manuelle und automatische Abläufe sollen pro Aktion oder Regel
konfigurierbar sein. Der Gamemaster führt nur ihm zugewiesene
Aktionen aus und ändert keine festen Regeln (z. B. keinen Punktwert).

## D007 – Version 1.0 vollständig Gamemaster-gesteuert (ursprünglich)
Die Architektur muss spätere automatische und gemischte Abläufe
ermöglichen.

## D008 – Inhalte und Mechanismen trennen (ursprünglich)
Fragen, Antworten, Bilder, Audio usw. werden von Mechanismen wie
Buzzer, Timer, Bildunschärfe oder Audioeffekten getrennt behandelt.

## D009 – Multiplayer als Kernfunktion (ursprünglich)
Einladungscode und Lobby sind der geplante Ablauf.

## D010 – Benutzerkonten und Spielverwaltung (ergänzt 22.12.2026)
Account-Inhaber erstellen und speichern eigene Spiele. Ein Nutzer
darf nur seine eigenen Spiele ändern und löschen. Der Admin darf
alles. Gespeicherte Spiele können geladen werden, um Sitzungen
zu starten.

## D012 – Erster MVP-Spielmodus (entschieden 22.12.2026)
Version 1.0 startet ausschließlich mit dem **Quiz-Modus**.
Die **Kachelwand** folgt als zweiter Modus. Modi werden nacheinander
entwickelt.

## D013 – Accounts nur durch den Admin (22.12.2026)
Accounts werden ausschließlich vom Admin angelegt und weitergegeben.
Es gibt keine öffentliche Registrierung.

## D014 – Gäste (22.12.2026)
Mitspieler brauchen keinen Account. Sie treten per Einladungscode
als Gast mit selbstgewähltem Namen bei.

## D015 – Rollen (22.12.2026)
- Admin: Macht über alles, legt Accounts an.
- Nutzer (Account-Inhaber): erstellt, ändert und löscht eigene Spiele.
- Gäste sind keine dauerhafte Rolle, sondern gelten nur innerhalb
  einer Sitzung.
- Freunde mit Account können eigene Spiele erstellen.

## D016 – Wiederbeitritt (22.12.2026, gilt weiter)
Wiederbeitritt in eine Sitzung erfolgt über ein Token, das im Cookie
des Browsers gespeichert wird.

## D017 – Spielerzahl (22.12.2026)
v1.0: maximal 4 Spieler plus Gamemaster. Später sollen mindestens
9 Spieler möglich sein. Die Zahl darf nicht fest im Code stehen,
sondern muss konfigurierbar sein.

## D018 – Gamemaster ist reiner Moderator (22.12.2026)
**Teilweise ersetzt durch D031:** Gamemaster ist immer, wer die Runde
startet. Gäste als Gamemaster und mitspielende Ersteller entfallen.

Der Gamemaster ist kein Spieler. Wer mitspielt, ist nicht Gamemaster.
Der Ersteller kann mitspielen, solange eine andere Person Gamemaster
ist. Auch Gäste können Gamemaster sein.
Eine Spielform, in der der Gamemaster mitspielt, setzt Automatisierung
voraus und ist nicht Teil von v1.0.

## D019 – Host und Gamemaster-Vergabe (22.12.2026)
**Ersetzt durch D031.** Nur zur Nachvollziehbarkeit erhalten.

- Host ist, wer die Sitzung gestartet hat.
- Der Host legt in der Lobby fest, wer Gamemaster ist, und kann die
  Rolle auch während des Spiels übergeben.
- Fällt der Gamemaster aus, pausiert das Spiel und die Rolle wird
  neu vergeben.
- Wird ein Spieler Gamemaster, bleibt sein Punktestand eingefroren;
  er kann als Spieler zurückkehren.
- Kehrt der alte Gamemaster zurück, wird er wieder Gamemaster.
  Der Vertretungs-GM wird wieder Spieler.

## D020 – Nachfolge bei Host-Ausfall (22.12.2026)
**Ersetzt durch D031.** Nur zur Nachvollziehbarkeit erhalten.

- Fällt der Host dauerhaft weg, wird die Leitung nacheinander
  allen Teilnehmern in zufälliger Reihenfolge angeboten,
  Gäste eingeschlossen.
- Antwortfenster pro Angebot: 20 Sekunden.
- Ein Gast als Host hat nur Sitzungsrechte, keine Bearbeitungsrechte
  am Spiel (Eigentum bleibt beim Account des Erstellers).
- Lehnen alle ab, ist das Spiel eingefroren. Im eingefrorenen
  Zustand kann sich jeder per Button die Leitung nehmen,
  auch wer vorher abgelehnt hat.

## D021 – Verbindungsabbrüche (22.12.2026)
**Ersetzt durch D031 und D032:** Es gibt keine Fristen mehr. Plätze und
Punkte bleiben erhalten, solange die Runde existiert.

- Jede Person hat 5 Minuten, sich nach einem Abbruch wieder zu
  verbinden (alle Rollen). Wert konfigurierbar.
- Während eines laufenden Verbindungsversuchs pausiert der Timer
  für höchstens 30 Sekunden.
- Nach Ablauf der 5 Minuten zählt die Person nicht mehr als
  "im Spiel", kann aber per Token zurückkehren, solange die
  Sitzung besteht, und behält Punktestand und Platz.

## D022 – Sitzungsende (22.12.2026)
**Ersetzt durch D032:** Runden werden gespeichert und sind fortsetzbar.

- Eine Sitzung endet, wenn niemand mehr "im Spiel" ist
  (Beenden-Button gedrückt oder 5-Minuten-Frist abgelaufen).
- Eine Sitzung wird nach 1 Stunde ohne Aktivität automatisch beendet.
- In v1.0 wird der Spielstand nicht dauerhaft gespeichert; eine
  beendete Sitzung kann nicht fortgesetzt werden.
  (Letzteres ist die Folge der obigen Regeln; vom Projektinhaber
  nicht ausdrücklich separat bestätigt, siehe OPEN_QUESTIONS.md.)

## D023 – Keine Skripte für Inhalte (22.12.2026)
Inhalte werden vorerst nur manuell erstellt. Skriptgenerierte
Fragen sind zurückgestellt (Konflikt mit D002).

## D024 – Fragetyp pro Frage im Quiz (22.12.2026)
Im Quiz-Modus wird beim Erstellen jeder Frage festgelegt, ob sie
feste Antwortoptionen oder eine offene Antwort hat.

## D025 – Eingabe und Punkte pro Frage im Quiz (22.12.2026)
Im Quiz-Modus werden Eingabeart und Punkte pro Frage beim Erstellen
festgelegt. Zur Auswahl stehen drei Eingabearten: verdeckt für alle,
Buzzer, Reihum. Details in QUIZ_MODE.md.

## D026 – Kein Timer in v1.0 (22.12.2026)
**Ausnahmen:** Antwortzeit beim Buzzer (D029), Aufdecken von Bildern
(D037).

Ein Zeitlimit, das Antwortphasen automatisch beendet, ist
Automatisierung und kommt nicht in v1.0. Das automatische Beenden
nach "alle haben geantwortet" entfällt ebenfalls; es gibt nur einen
Hinweis für den Gamemaster, der manuell beendet.

## D027 – Namensgebung (22.12.2026)
Der Projektname lautet Quiztory.

(22.12.2026 erneut bestätigt: "Quiztory", nicht "Quizstory".)

---

# Entscheidungen für Stage 1 (22.12.2026)

## D028 – Jeder spielt am eigenen Gerät
Alle Spieler sehen die Frage auf ihrem Gerät. Der Gamemaster hat eine
eigene Ansicht. Ein Fernseher oder gemeinsamer Bildschirm ist vorerst
nicht geplant. Die Spieler müssen nicht im selben Raum sein.

## D029 – Ablauf des Buzzers
- Buzzer ist pro Frage wählbar.
- Wer zuerst buzzert, sperrt alle anderen und hat 3 Sekunden, um am
  Handy zu antworten. Alle sehen den Timer.
- Bei falscher oder fehlender Antwort wird der Buzzer für die anderen
  wieder freigegeben. Dieselbe Person darf bei dieser Frage nicht erneut.

## D030 – Reihum bleibt enthalten
Reihum ist Teil von Stage 1 und wird beim Erstellen des Quiz gewählt.

## D031 – Der Quizmaster startet und leitet
Gamemaster ("Quizmaster") ist immer der Account-Inhaber, der die Runde
startet. Er spielt nicht mit. Fällt er aus, pausiert die Runde, bis er
zurück ist. Rollenübergabe und Nachfolge entfallen.
Ersetzt D019 und D020 sowie Teile von D018 und D021.

## D032 – Runden werden gespeichert
Laufende Runden werden als Dateien auf dem Server abgelegt. Der
Quizmaster kann sie fortsetzen, neu starten oder löschen. Ersetzt D022.

## D033 – Spielende und Gleichstand
Das Spiel endet mit der letzten Frage. Danach erscheint ein Leaderboard.
Bei Gleichstand gewinnen alle Punktgleichen.

## D034 – Punkteanzeige
Der Quizmaster sieht immer alle Punkte. Spieler sehen die Punkte in
einem Overlay oben rechts. Geöffnet wird es über D052.

## D035 – Einladung
Kurzer, leicht durchsagbarer Zufallscode ohne Großbuchstaben, dazu ein
Link und ein QR-Code, die direkt zur Runde führen.
Umsetzung: zwei Wörter, z. B. `tiger-pizza`.

## D036 – Betrieb und Speicherung (löst D011 für Stage 1)
Quiztory läuft als Website auf dem vorhandenen vServer. Bewusst schlicht
und ohne Datenbank: Quizze und Runden liegen als Dateien auf dem Server.

---

# Entscheidungen für v2 (22.12.2026)

## D037 – Bilder in Fragen
Eine Frage kann ein Bild haben. Pro Frage wählbar: Aufdecken von oben,
unten, links oder rechts, oder unscharf und immer klarer. Das Tempo wird
beim Erstellen mit einem Regler eingestellt.
Das zeitgesteuerte Aufdecken ist eine weitere Ausnahme von D026.

## D038 – Mündliche Antwort
Wer zuerst buzzert, sagt die Antwort laut. Der Quizmaster tippt auf
richtig oder falsch. Grund: Eingetippte Antworten sind zu uneindeutig.
Der 3-Sekunden-Timer (D029) gilt weiter für Antworten zum Antippen.

---

# Entscheidungen vom 23.12.2026

## D039 – Antwortzeit nach dem Buzzern pro Frage
Der Ersteller stellt die Zeit pro Frage mit einem Schieberegler ein.
Ersetzt die festen 3 Sekunden aus D029. Ohne Änderung bleibt es bei den
bisherigen Werten.

## D040 – Farben und Namen bei den Antworten
Farbe hat bei Antworten immer eine Bedeutung: Grün ist richtig, Rot ist
die eigene falsche Wahl, Grau der Rest. Wer was gewählt hat, steht als
Namens-Pill direkt in der Antwort.

## D041 – Ankündigung vor jeder Frage
Vor jeder Frage sehen alle, welche Art Frage als Nächstes kommt (z. B.
Buzzer), damit sie sich bereit machen können.

## D042 – Song-Fragen
Eine Frage kann einen Song als MP3 haben. Beim Erstellen wird festgelegt,
wie viele Sekunden pro Klick laufen. Der Quizmaster startet jeden
Ausschnitt und wählt in der laufenden Runde, ob der Ton nur bei ihm oder
auf allen Geräten läuft. Geantwortet wird per Buzzer und mündlich, mit
Antwortzeit. Punkte gibt es erst nach der Bewertung. Bei einer falschen
Antwort geht die Runde weiter, die Person ist für diese Frage raus.
Minuspunkte sind pro Frage wählbar.

## D043 – Inhalte bleiben auf dem Server
Quizze, Bilder, Songs, Runden und Accounts liegen nur im Datenordner des
Servers und nie im Git. `git pull` verändert sie nicht.

## D044 – Schätzfragen
Alle tippen verdeckt eine Zahl. Wer am nächsten an der Lösung liegt,
bekommt die Punkte.

## D045 – Quizze privat oder für alle Gamemaster
Pro Quiz einstellbar. Öffentliche Quizze können alle Accounts spielen.

## D046 – Quizze mit KI erstellen
Gamemaster geben Thema, Wissensstand und Schwierigkeit an, Google Gemini
schreibt die Fragen: Multiple Choice, Schätzen und Buzzer, mit Bildern,
ohne Musik. Schlüssel und Modell: D047.

## D047 – Gemini-Schlüssel und Modell pro Gamemaster
Jeder Gamemaster trägt den eigenen Schlüssel in der Oberfläche ein und
wählt dort das eigene Modell. Ersetzt den gemeinsamen Schlüssel des
Betreibers aus der ersten Fassung von D046.

## D048 – Oberfläche hell und dunkel, für alle Gerätegrößen
Die Oberfläche soll ordentlich, klar verständlich, einfach zu bedienen
und modern sein. Es gibt einen hellen und einen dunklen Modus.

## D049 – Bedienung des Frage-Editors
Die Frageart wird oben über Buttons mit Symbol gewählt, die passenden
Antwortfelder erscheinen darunter. Dateien lassen sich per Drag & Drop
hinzufügen.

## D050 – Songs immer von vorne (23.12.2026)
Pro Song-Frage wählbar: Der Song läuft beim nächsten Klick weiter (D042)
oder beginnt jedes Mal am Anfang und spielt ein Stück länger, zum Beispiel
erst 5, dann 10, dann 15 Sekunden.

## D051 – Andere Gamemaster dürfen ein Quiz bearbeiten (23.12.2026)
Pro Quiz einstellbar, normalerweise aus. Löschen kann nur der Besitzer.

## D052 – Eigener Button für die Rangliste (23.12.2026)
Spieler haben während der ganzen Runde einen beschrifteten Button
"Rangliste" oben rechts. Die eigenen Punkte stehen immer oben links.

## D053 – Spieler wiedererkennen und Gesamtrangliste (23.12.2026)
Ein Cookie erkennt Spieler im selben Browser wieder. Der letzte Name ist
beim nächsten Quiz schon eingetragen. Ergebnisse beendeter Runden werden
gespeichert und ergeben eine Gesamtrangliste über alle Runden. Spieler
brauchen weiter keinen Account (D014) und bekommen keine Rechte.
Ergänzt D015: Gäste bleiben jetzt über eine Runde hinaus bekannt.

## D054 – Verwaltung im Web (23.12.2026)
Admins legen im Web neue Accounts an, auch weitere Admins, und löschen
sie. Sie können auch Spieler der Gesamtrangliste verwalten.
Setzt die Rolle Admin aus D015 um und ersetzt die Verwaltung nur per
Befehl auf dem Server. Der Befehl bleibt als Notausgang.

## D055 – Bilder mit Gemini generieren und einfügen (23.12.2026)
Im Editor lässt sich zu jeder Frage ein Bild beschreiben und von Gemini
malen. Bilder aus der Zwischenablage kommen mit Strg + V in die offene
Frage.

## D056 – Logo (23.12.2026)
Quiztory bekommt das Buzzer-Logo aus `app/public/logo.jpg`.

## D057 – Schrift Fredoka (23.12.2026)
Die ganze Oberfläche nutzt Fredoka, passend zum Logo. Die Schrift liegt
auf dem eigenen Server, es wird nichts von Google nachgeladen.

## D058 – Eigene Punkte im Kasten (23.12.2026)
Die eigenen Punkte stehen in einem Kasten "Deine Punkte" rechts oben
neben der Rangliste, damit sie nicht wie der Wert der Frage wirken.
Ersetzt den Platz oben links aus D052.

## D059 – Zwei-Faktor-Anmeldung für Admins (23.12.2026)
Admin-Accounts werden zusätzlich mit einem Code aus einer
Authenticator-App (TOTP) geschützt.

Umsetzung, noch nicht einzeln bestätigt:
- Pflicht für die Verwaltung, nicht für den Rest. Ohne Einrichtung kann ein
  Admin weiter Quizze bauen und leiten.
- Acht Ersatzcodes, jeder gilt einmal. Als letzter Ausweg `mfa-off` auf dem
  Server.
- Andere Admins können sie im Web nicht zurücksetzen.

## D060 – Quizmaster kann mitraten (23.12.2026)
Der Schalter "Ich rate mit" verdeckt dem Quizmaster die Lösung, bis der
Erste buzzert oder alle geantwortet haben. Punkte bekommt er dabei nicht.

Umsetzung, noch nicht einzeln bestätigt:
- Bilder werden für ihn dann genauso langsam aufgedeckt wie für alle.
- Antworten der anderen bleiben ebenfalls verdeckt.
- Reihum: verdeckt bis zur ersten Antwort. Mündlich deckt er selbst auf.

## D061 – Probelauf (23.12.2026)
Quizmaster können ein Quiz über das Menü allein durchspielen, ohne Code
und ohne Mitspieler.

Umsetzung, noch nicht einzeln bestätigt:
- Gleiche Ansicht wie für Spieler, dazu eine Leiste zum Weiterklicken.
- Getippte und mündliche Antworten bewertet man selbst.
- Nichts wird gespeichert, auch nicht für die Gesamtrangliste.
- Höchstens ein Probelauf je Account, ein neuer beendet den alten.

## D062 – Spieler umbenennen (23.12.2026)
Spieler ändern ihren eigenen Namen auf der Startseite, in der Lobby, in
der laufenden Runde und in der Gesamtrangliste. Alle Quizmaster können
in den Einstellungen die Namen aller Spieler ändern. Punkte und Siege
bleiben. Zusammenlegen, Trennen und Löschen bleibt bei Admins (D054).

Umsetzung, noch nicht einzeln bestätigt: Ein Name, unter dem im selben
Browser schon jemand anderes gespielt hat, wird abgelehnt.

## D063 – Drei neue Fragearten (23.12.2026)
- **Hinweis-Frage:** 3 bis 5 Tipps vom schweren zum leichten, der
  Quizmaster deckt sie per Klick auf. Jeder weitere Tipp senkt die
  Punkte. Wer falsch buzzert, ist für die Frage raus.
- **Früher oder später:** Startpunkt plus Liste aus Namen und Zahlen.
  Reihum sagt jeder, ob der nächste Eintrag vor oder nach dem letzten
  liegt. Danach wird die Zahl aufgedeckt und es geht von selbst weiter.
  Beschriftung wählbar: früher/später, weniger/mehr, kleiner/größer.
  Es werden nur volle Durchgänge gespielt.
- **Sortieren:** Alle bringen dieselbe gemischte Liste (3 bis 6
  Einträge) in die richtige Reihenfolge. Punkte anteilig pro richtigem
  Platz.

Alle drei gehen auch in KI-Quizzen, im Probelauf und mit „Ich rate mit“.

Umsetzung, noch nicht einzeln bestätigt: Jeder Tipp kostet 20 % des
vollen Werts. Bei Früher/Später sind 50 Punkte pro Antwort vorgegeben,
bei gleicher Zahl stimmt beides, und die aufgedeckte Zahl bleibt 2,6
Sekunden stehen. Gibt es weniger Einträge als Spieler, werden trotzdem
alle Einträge gespielt. Sortiert wird durch Antippen statt Ziehen, das
klappt auf kleinen Handys zuverlässiger.

## D064 – Fehler und Ideen aus dem Spiel melden (23.12.2026)
Spieler und Quizmaster haben im Spiel oben einen Hilfe-Knopf. Darüber
schicken sie einen Fehler oder eine Idee an die Admins. Mitgespeichert
werden die aktuelle Frage, der Spielstand und der Verlauf der Runde.

Die Meldungen liegen in `data/feedback` auf dem Server und nicht im
Repository, weil Namen und Quizinhalte drinstehen (siehe D043). Admins lesen sie in
der Verwaltung und kopieren dort einen fertigen Bericht.

Umsetzung, noch nicht einzeln bestätigt: Jede Runde merkt sich die
letzten 200 Schritte. Pro Anschluss gehen 10 Meldungen in 10 Minuten.
Auf dem Handy ersetzt der Hilfe-Knopf während des Spiels den Schalter
für hell und dunkel, weil oben kein Platz für beide ist.

## D065 – Fragenart Quick Fire (23.12.2026)
Reihum bekommt jeder eine eigene offene Frage und antwortet laut, nichts
wird eingetippt. Danach stimmen alle Spieler ab, wer die dümmste Antwort
gegeben hat. Wer die meisten Stimmen hat, bekommt Minuspunkte. Man kann
sich nicht selbst wählen, bei Gleichstand verlieren alle mit den meisten
Stimmen.

Umsetzung, noch nicht einzeln bestätigt: 4 bis 20 Fragen, gespielt
werden nur volle Durchgänge. Der Quizmaster schaltet weiter. Bis zum
Auflösen kann man die Stimme noch ändern, danach sehen alle, wer wen
gewählt hat. Ohne Stimmen verliert niemand.

## D066 – Fragenart Doodle (23.12.2026)
Eine Person bekommt ein Wort und zeichnet es auf dem Handy, die anderen
buzzern und sagen laut, was es ist. Der Quizmaster bewertet. Zeit pro
Bild: 30 oder 60 Sekunden, einstellbar pro Frage. Jeder zeichnet genau
einmal, damit es fair ist. Fünf Farben und drei Stiftdicken.

Umsetzung, dem Projektinhaber angekündigt: Wer es errät und wer
gezeichnet hat, bekommen beide die Punkte. Die Zeit steht, solange
jemand nach dem Buzzern antwortet.

Umsetzung, noch nicht einzeln bestätigt: Radierer und „Alles löschen“
gehören dazu. Wörter werden aus der Liste gezogen (4 bis 30). Die Zeit
startet, wenn der Zeichner auf „Loslegen“ tippt. Pro Bild hat jeder
einen Versuch, falsch raten kostet nichts. Fehlt der Quizmaster, steht
die Zeit. Während jemand antwortet, kann nicht weitergezeichnet werden.

Technik: Striche gehen als kleine Stücke direkt an die anderen Geräte,
nicht über den Rundenzustand. Gespeichert werden sie mit der nächsten
normalen Änderung der Runde.

KI-Quizze können Hinweise, Früher/Später, Sortieren, Quick Fire und
Doodle erzeugen (23.12.2026 bestätigt). Für Doodle gelten eigene
Vorgaben: einfache, bekannte Dinge, keine Eigennamen, nichts Abstraktes.

## D067 – Wahl zwischen 4 und 8 Spielern (23.12.2026)
In der Lobby stellt der Quizmaster ein, ob bis zu 4 oder bis zu 8
Spieler mitmachen können. Am Anfang gilt 4.

Umsetzung, noch nicht einzeln bestätigt: Früher/Später, Quick Fire und
Doodle brauchen mindestens so viele Einträge wie Spieler. Die Lobby
sagt, welche Frage zu kurz ist, und die Runde startet dann nicht. Nach
dem Ergänzen übernimmt der Start den neuen Stand des Quiz.

Grenztest mit 8 simulierten Spielern plus Quizmaster auf einem Rechner,
ohne echtes Internet: alle Fragearten bis auf Songs durchgespielt,
Doodle in fünf Runden gleichzeitig ohne verlorene Striche. Die Auswahl
steht in `maxPlayers` in `app/server/config.js`.

## D068 – Gamemaster spielen bei anderen mit (23.12.2026)
Eingeloggte Gamemaster und Admins können als Spieler mitmachen. Jeder
Gamemaster sieht, welche Quizze gerade bei anderen laufen, und kann
einsteigen, solange die Runde in der Lobby ist.

Umsetzung, noch nicht einzeln bestätigt: „Aktiv“ heißt, dass gerade
jemand verbunden ist. Zu sehen sind Titel, Quizmaster, Stand und
Spielerzahl, auch bei privaten Quizzen, aber keine Fragen. Den Code
gibt es nur, wenn noch Platz in der Lobby ist oder man schon mitspielt.
Probeläufe tauchen nicht auf. Die Liste aktualisiert sich alle vier
Sekunden.

## D069 – Quizmaster spielt in der eigenen Runde mit (23.12.2026)
In der Lobby gibt es den Schalter "Ich spiele mit". Der Quizmaster hat
dann einen eigenen Platz, buzzert, zeichnet und sammelt Punkte wie alle.
"Ich rate mit" (D060) bleibt für Runden, die er nur leitet.

Umsetzung, noch nicht einzeln bestätigt:
- Er sieht dieselbe Ansicht wie die Spieler, darunter eine Leiste zum
  Leiten. Der Server schickt ihm die Lösung nicht vorab.
- Mündliche und getippte Einzelantworten bewertet, wer geantwortet hat:
  erst antworten, dann Lösung ansehen, dann Richtig oder Falsch. Bei
  Doodle entscheidet der Zeichner, er kennt das Wort ohnehin.
- Tippen alle gleichzeitig, bewertet der Quizmaster, sobald die
  Antworten geschlossen sind.
- Hängt jemand, kann der Quizmaster "Als falsch werten".
- Er belegt einen der 4 oder 8 Plätze und zählt in der Gesamtrangliste.
- Umschalten geht nur in der Lobby.

## D070 – Ziehen statt nur Tippen (23.12.2026)
- **Sortieren:** Einträge lassen sich an die richtige Stelle ziehen, mit
  dem Finger am Griff rechts, mit der Maus überall. Der Reihe nach
  antippen geht weiterhin.
- **Früher oder später:** Der bekannte Eintrag steht mittig, der neue als
  Karte darunter. Nach links ziehen heißt früher, nach rechts später.

Umsetzung, noch nicht einzeln bestätigt: Die beiden Knöpfe für Früher
und Später bleiben als Alternative und leuchten beim Ziehen auf.
