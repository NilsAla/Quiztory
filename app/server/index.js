import { config } from './config.js';
import { createApp } from './app.js';

const app = createApp(config);
app.server.listen(config.port, config.host, () => {
  console.log(`Quiztory läuft auf http://${config.host}:${config.port}`);
  if (!app.users.list().length) console.log('Noch kein Account vorhanden. Anlegen mit: npm run user -- add <name>');
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => app.close().then(() => process.exit(0)));
