// Hilfe-Knopf im Spiel: Fehler oder Idee an die Admins schicken.
// Frage und Rundenverlauf legt der Server dazu, von hier kommen nur Text und Angaben zum Gerät.
import { api, busy, h, toast } from './common.js';
import { icon } from './icons.js';
import { chips, dialog } from './ui.js';

const KINDS = [['bug', 'Etwas läuft falsch', '🐞'], ['idea', 'Idee', '💡']];
const errors = []; // die letzten Fehler im Browser, sonst sieht die niemand
const keep = (text) => { errors.push(String(text).slice(0, 400)); if (errors.length > 5) errors.shift(); };
addEventListener('error', (e) => keep(e.error?.stack ?? e.message));
addEventListener('unhandledrejection', (e) => keep(e.reason?.stack ?? e.reason));

let draft = { kind: 'bug', text: '' }; // bleibt stehen, falls man das Fenster aus Versehen schließt

const open = (code, gm) => dialog('Was ist los?', (close) => h('form.stack', {
  noValidate: true,
  onsubmit: busy(async () => {
    const device = { width: innerWidth, height: innerHeight, dark: document.documentElement.dataset.theme === 'dark', errors };
    await api('POST', '/api/feedback', { ...draft, code, gm, device });
    draft = { kind: 'bug', text: '' };
    close();
    toast('Danke, ist angekommen!');
  }),
},
chips({ id: 'feedback-kind', label: 'Worum geht es?', options: KINDS.map(([v, text, symbol]) => [v, text, h('span.emoji', { 'aria-hidden': 'true' }, symbol)]), value: draft.kind, onchange: (v) => { draft.kind = v; } }),
h('div.field',
  h('label', { for: 'feedback-text' }, 'Beschreib es kurz'),
  h('textarea', { id: 'feedback-text', rows: 4, maxLength: 2000, value: draft.text, placeholder: 'Was hast du gemacht, was ist passiert?', oninput: (e) => { draft.text = e.target.value; } }),
  h('p.hint', 'Mit dabei sind dein Name, die aktuelle Frage und der Verlauf der Runde. Lesen können das nur die Admins.')),
h('div.actions',
  h('button.btn', { type: 'button', onclick: () => close() }, 'Abbrechen'),
  h('button.btn.primary', 'Abschicken'))));

export const helpButton = (code, { gm = false } = {}) =>
  h('button.icon.help', { type: 'button', id: 'help', 'aria-label': 'Fehler oder Idee melden', title: 'Fehler oder Idee melden', onclick: () => open(code, gm) }, icon('help'));
