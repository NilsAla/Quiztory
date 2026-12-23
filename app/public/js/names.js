// Spieler umbenennen: ein Dialog für alle Stellen, an denen es geht.
import { api, busy, h, toast } from './common.js';
import { dialog } from './ui.js';

export const renameDialog = ({ title, label = 'Name', value, save }) => dialog(title, (close) => h('form.stack', {
  noValidate: true,
  onsubmit: busy(async (e) => {
    await save(e.target.elements.name.value);
    close();
    toast('Name geändert.');
  }),
},
h('div.field',
  h('label', { for: 'player-name' }, label),
  h('input', { id: 'player-name', name: 'name', value, maxLength: 20, autocomplete: 'off' }),
  h('p.hint', 'Alle Punkte und Siege bleiben erhalten.')),
h('div.actions',
  h('button.btn', { type: 'button', onclick: () => close() }, 'Abbrechen'),
  h('button.btn.primary', 'Speichern'))));

/** Für Quizmaster, oder für einen eigenen Eintrag in der Gesamtrangliste. */
export const renamePlayer = (p, done) => renameDialog({
  title: `${p.name} umbenennen`, value: p.name,
  save: async (name) => { await api('PUT', `/api/players/${p.id}`, { name }); await done(); },
});

/** Der eigene Name. Mit code ändert er sich auch in der laufenden Runde. */
export const renameMe = (value, { code, done = () => {} } = {}) => renameDialog({
  title: 'Deinen Namen ändern', label: 'So sehen dich alle', value,
  save: async (name) => { await api('PUT', '/api/player', { name, code }); await done(); },
});
