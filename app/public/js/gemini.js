// Gemini-Schlüssel eintragen und Modell wählen, für Einstellungen und KI-Seite.
import { api, busy, h, toast } from './common.js';

/** Formular für den Schlüssel. Nach dem Speichern bekommt done() die neuen Einstellungen. */
export const keyForm = (done, cancel) => h('form', {
  noValidate: true,
  onsubmit: busy(async (e) => {
    const field = e.target.elements.key;
    if (!field.value.trim()) { field.focus(); throw new Error('Füg deinen Gemini-Schlüssel ein.'); }
    const settings = await api('PUT', '/api/ai', { key: field.value });
    toast('Der Schlüssel funktioniert und ist gespeichert.');
    done(settings);
  }),
},
h('div.field',
  h('label', { for: 'key' }, 'Dein Gemini-Schlüssel'),
  h('input', { id: 'key', name: 'key', type: 'password', autocomplete: 'off', spellcheck: false, placeholder: 'Hier einfügen', maxLength: 200 }),
  h('p.hint', 'Du bekommst ihn bei ', h('a', { href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noreferrer' }, 'Google AI Studio'), '. Er liegt verschlüsselt auf dem Server, gilt nur für deine Quizze und wird nie wieder angezeigt.')),
h('div.actions',
  h('button.btn.primary', 'Prüfen und speichern'),
  cancel && h('button.btn', { type: 'button', onclick: cancel }, 'Abbrechen')));

export const modelField = (settings, onchange) => h('div.field',
  h('label', { for: 'model' }, 'Gemini-Modell'),
  h('select', { id: 'model', onchange: (e) => onchange(e.target.value) },
    settings.models.map((m) => h('option', { value: m.id, selected: m.id === settings.model }, m.name === m.id ? m.id : `${m.name} (${m.id})`))));
