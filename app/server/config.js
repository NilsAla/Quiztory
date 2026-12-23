// Alle Grenzwerte an einer Stelle. Umgebungsvariablen überschreiben den Betrieb.
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const config = {
  host: process.env.HOST || '127.0.0.1',
  port: Number(process.env.PORT || 3000),
  // Öffentliche Adresse, z. B. https://quiz.example.de. Steckt in Link und QR-Code.
  publicUrl: (process.env.PUBLIC_URL || '').replace(/\/+$/, ''),
  // Nur einschalten, wenn ein eigener Proxy (Caddy, nginx) davor steht.
  trustProxy: process.env.TRUST_PROXY === '1',
  dataDir: path.resolve(process.env.DATA_DIR || path.join(root, 'data')),
  publicDir: path.join(root, 'public'),

  maxPlayers: [4, 8], // Wahl in der Lobby, das Erste gilt am Anfang
  loginDays: 30,
  playerDays: 400, // so lange erkennt der Browser Spieler wieder; länger erlaubt Chrome nicht
  pingMs: 10_000,
  bodyLimit: 512 * 1024,
  imageLimit: 12 * 1024 * 1024,
  songLimit: 25 * 1024 * 1024,
  partLimit: 1024 * 1024, // Songs kommen in Teilen an

  reveal: { stages: 24 }, // Schritte beim Aufdecken eines Bildes

  song: { leadMs: 800 }, // Zeit zum Laden, bevor ein Ausschnitt losgeht

  chain: { pauseMs: 2600 }, // so lange bleibt die aufgedeckte Zahl bei "Früher oder später" stehen

  ai: {
    perHour: 20, // Quizze je Account und Stunde, schützt vor Überraschungen bei Kontingent und Kosten
    imagesPerHour: 40, // einzelne Bilder je Account und Stunde, jedes kostet ein paar Cent
    geminiUrl: 'https://generativelanguage.googleapis.com/v1beta',
    wikipediaUrl: 'https://de.wikipedia.org/w/api.php',
    commonsUrl: 'https://commons.wikimedia.org/w/api.php',
    imageHost: 'wikimedia.org',
    // Wikimedia bittet um eine Kontaktangabe. Sie wird nur mitgeschickt, wenn du sie setzt.
    userAgent: `QuizImageFetcher/1.0 (${process.env.WIKIMEDIA_CONTACT || 'self-hosted quiz app'}; bot) node`,
  },

  buzzer: {
    // Antwortzeit, wenn die Frage nichts anderes festlegt. 0: kein Limit
    seconds: { options: 3, open: 15, spoken: 0 },
    graceMs: 400, // Ausgleich für die Übertragungszeit
  },
};
