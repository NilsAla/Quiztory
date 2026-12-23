// Accounts verwalten:  npm run user -- list | add <name> | password <name> | admin <name> | mfa-off <name> | remove <name>
import readline from 'node:readline';
import { config } from '../server/config.js';
import { MIN_PASSWORD, USERNAME, userStore } from '../server/users.js';

const [command, rawName] = process.argv.slice(2);
const users = userStore(config.dataDir);
const name = String(rawName ?? '').toLowerCase();

function fail(message) {
  console.error(message);
  process.exit(1);
}

/** Passwort verdeckt abfragen, damit es nicht in der Shell-History landet. */
function ask(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
    process.stdout.write(question);
    rl._writeToOutput = () => {};
    rl.question('', (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

async function setPassword(done) {
  const password = await ask('Passwort (mindestens 8 Zeichen, Eingabe bleibt unsichtbar): ');
  if (password.length < MIN_PASSWORD) fail('Das Passwort ist zu kurz.');
  await users.setPassword(name, password);
  console.log(done);
}

switch (command) {
  case 'list':
    console.log(users.list().map((n) => `${n}${users.isAdmin(n) ? ' (Admin)' : ''}${users.hasMfa(n) ? ' (Zwei-Faktor)' : ''}`).join('\n') || 'Noch keine Accounts.');
    break;
  case 'add':
    if (!USERNAME.test(name)) fail('Name: 2 bis 30 Zeichen aus a-z, 0-9, - und _.');
    if (users.has(name)) fail(`${name} gibt es schon. Neues Passwort: npm run user -- password ${name}`);
    await setPassword(`Account ${name} angelegt.`);
    break;
  case 'password':
    if (!users.has(name)) fail(`${name} gibt es nicht.`);
    await setPassword(`Neues Passwort für ${name} gesetzt.`);
    break;
  case 'admin':
    if (!users.setAdmin(name, true)) fail(`${name} gibt es nicht.`);
    console.log(`${name} ist jetzt Admin.`);
    break;
  case 'mfa-off':
    if (!users.disableMfa(name)) fail(`${name} hat keine Zwei-Faktor-Anmeldung.`);
    console.log(`Zwei-Faktor-Anmeldung für ${name} ist aus. Beim nächsten Besuch der Verwaltung neu einrichten.`);
    break;
  case 'remove':
    console.log(users.remove(name) ? `Account ${name} gelöscht. Seine Quizze bleiben als Dateien liegen.` : `${name} gibt es nicht.`);
    break;
  default:
    fail('Benutzung: npm run user -- list | add <name> | password <name> | admin <name> | mfa-off <name> | remove <name>');
}
