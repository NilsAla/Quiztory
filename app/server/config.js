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

  maxPlayers: 4,
  loginDays: 30,
  pingMs: 10_000,
  bodyLimit: 512 * 1024,
  imageLimit: 12 * 1024 * 1024,

  reveal: { stages: 24 }, // Schritte beim Aufdecken eines Bildes

  buzzer: {
    optionsMs: 3_000, // Antwort antippen
    openMs: 15_000,   // Antwort eintippen
    graceMs: 400,     // Ausgleich für die Übertragungszeit
  },
};
