# Quiztory – Anwendung (Stage 1)

Website für den Quiz-Modus. Braucht nur Node.js ab Version 20, keine
Datenbank.

## Lokal ausprobieren

Im Ordner `app`:

    npm install
    npm run user -- add nils
    npm start

Dann http://localhost:3000 öffnen. Zum Mitspielen ein zweites
Browserfenster (privater Modus) nehmen. Mit Handys im selben WLAN:

    HOST=0.0.0.0 PUBLIC_URL=http://<IP-des-Rechners>:3000 npm start

## Accounts

Admins verwalten Accounts und Spieler im Web unter `/verwaltung`. Der erste
Account ist automatisch Admin. Für den Anfang und für Notfälle geht es auch auf
dem Server:

| Befehl | Wirkung |
|---|---|
| `npm run user -- list` | Alle Accounts anzeigen |
| `npm run user -- add <name>` | Account anlegen |
| `npm run user -- password <name>` | Neues Passwort, meldet überall ab |
| `npm run user -- admin <name>` | Zum Admin machen |
| `npm run user -- mfa-off <name>` | Zwei-Faktor-Anmeldung ausschalten, wenn Handy und Ersatzcodes weg sind |
| `npm run user -- remove <name>` | Account löschen, Quizze bleiben liegen |

Änderungen gelten sofort, ohne Neustart.

Die Verwaltung öffnet sich für Admins erst, wenn sie unter `/einstellungen`
eine Zwei-Faktor-Anmeldung eingerichtet haben (TOTP, jede Authenticator-App).
Danach fragt jeder Login zusätzlich nach einem Code. Dafür muss die Uhr des
Servers stimmen, eine halbe Minute Abweichung ist erlaubt.

## Auf dem vServer

Beispiel für Debian/Ubuntu mit Caddy, das HTTPS von selbst einrichtet.
`quiz.example.de` durch die eigene Domain ersetzen; sie muss auf den Server
zeigen. Node.js ab Version 20 und Caddy müssen installiert sein.

1. Code nach `/opt/quiztory` holen (das Repo ist privat, der Server braucht
   also Zugriff, z. B. über einen Deploy Key), dann:

       sudo useradd --system --home /var/lib/quiztory --create-home quiztory
       cd /opt/quiztory/app && sudo npm ci --omit=dev

2. `/etc/systemd/system/quiztory.service` anlegen:

       [Unit]
       Description=Quiztory
       After=network.target

       [Service]
       User=quiztory
       WorkingDirectory=/opt/quiztory/app
       Environment=DATA_DIR=/var/lib/quiztory/data
       Environment=PUBLIC_URL=https://quiz.example.de
       Environment=TRUST_PROXY=1
       ExecStart=/usr/bin/env node server/index.js
       Restart=always
       NoNewPrivileges=true
       ProtectSystem=strict
       ReadWritePaths=/var/lib/quiztory

       [Install]
       WantedBy=multi-user.target

3. In `/etc/caddy/Caddyfile`:

       quiz.example.de {
           reverse_proxy 127.0.0.1:3000
       }

4. Ersten Account anlegen und starten:

       cd /opt/quiztory/app
       sudo -u quiztory env DATA_DIR=/var/lib/quiztory/data node scripts/user.js add nils
       sudo systemctl enable --now quiztory
       sudo systemctl reload caddy

Update (laufende Runden gehen danach weiter):

    cd /opt/quiztory && sudo git pull
    cd app && sudo npm ci --omit=dev
    sudo systemctl restart quiztory

## KI-Quizze

Jeder Gamemaster trägt den eigenen Gemini-Schlüssel (aus Google AI Studio)
in der Oberfläche ein: Übersicht, dann "Einstellungen". Dort steht auch das
Modell. Am Server ist nichts einzurichten. Ohne Schlüssel läuft alles andere
normal.

Der Schlüssel liegt verschlüsselt in `users.json` und geht nie zurück an den
Browser. Wer den ganzen Datenordner lesen kann, kann ihn entschlüsseln.

Jedes KI-Quiz verbraucht Kontingent oder Guthaben dieses Schlüssels. Die
Grenze pro Stunde steht in `server/config.js`. An Google gehen nur Thema und
Einstellungen. Bilder holt der Server von Wikipedia und Wikimedia Commons.

## nginx statt Caddy

Mit nginx statt Caddy müssen `Host`, `X-Forwarded-For`,
`X-Forwarded-Proto` und die WebSocket-Header (`Upgrade`, `Connection`)
weitergereicht werden. Bilder verkleinert der Browser vor dem Hochladen auf
unter 1 MB, Songs kommen in Teilen unter 1 MB an. Die Standardgrenze von
nginx reicht also.

## Einstellungen (Umgebungsvariablen)

| Name | Standard | Bedeutung |
|---|---|---|
| `HOST` | `127.0.0.1` | Adresse, auf der der Server lauscht |
| `PORT` | `3000` | Port |
| `PUBLIC_URL` | aus der Anfrage | Adresse für Link und QR-Code |
| `TRUST_PROXY` | aus | `1`, wenn ein eigener Proxy davor steht |
| `DATA_DIR` | `app/data` | Ablage für Accounts, Quizze, Runden, Bilder und Songs |
| `WIKIMEDIA_CONTACT` | leer | Freiwillige Kontaktangabe bei Bildabrufen |

Spielwerte wie Spielerzahl und Buzzer-Zeit stehen in `server/config.js`.

## Daten

Im Datenordner liegen `users.json` (Passwörter nur als Hash,
Gemini- und Zwei-Faktor-Schlüssel verschlüsselt), `secret`, `quizzes/`, `rounds/`, `results/`,
`images/` und `songs/`. In `results/` liegt je beendeter Runde eine Datei mit
Namen und Punkten für die Gesamtrangliste. Löscht man eine, zählt die Runde
nicht mehr. In `players.json` steht, welche Spieler ein Admin umbenannt oder
zusammengelegt hat. Für ein Backup reicht eine Kopie des ganzen Ordners. Ohne
`secret` müssen Gemini-Schlüssel neu eingetragen und die Zwei-Faktor-Anmeldung
mit `mfa-off` zurückgesetzt werden. Der Ordner gehört
nicht ins Git-Repo. Es darf nur ein Serverprozess gleichzeitig laufen.

## Logo und Schrift

Das Original ist `public/logo.jpg`. Daraus freigestellt sind `logo-hero.webp`
(Startseite), `logo-mark.webp` (Kopfzeile), `icon.png` (Browser-Tab) und
`touch-icon.png` (Startbildschirm auf dem Handy). Die Schrift Fredoka liegt in
`public/fonts/`, die Lizenz (SIL Open Font License) daneben.

## Aufbau

- `server/app.js`: Routen, Login-Prüfung, WebSocket
- `server/rounds.js`: Lobby, Verbindungen, Speichern, Timer; kennt keine
  Spielregeln
- `server/totp.js`: Codes der Zwei-Faktor-Anmeldung
- `server/results.js`: Ergebnisse, Gesamtrangliste und Spielerverwaltung
- `server/feedback.js`: Rückmeldungen aus dem Spiel samt Rundenverlauf
- `server/modes/index.js`: Register der Spielmodi samt Schnittstelle
- `server/modes/quiz/`: Quiz-Modus, je Antwortart eine Datei in `inputs/`,
  Aufdecken in `reveal.js`
- `server/ai/`: Gemini, Bildersuche, Ablauf der KI-Quizze. Was die KI
  schreiben soll, steht in `server/modes/quiz/generate.js`
- `server/media.js`: Bilder annehmen und Aufdeckstufen berechnen
- `public/`: Oberfläche ohne Build-Schritt

Tests: `npm test`
