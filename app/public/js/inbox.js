// Verwaltung: Rückmeldungen aus dem Spiel lesen, kopieren und abhaken.
import { api, busy, h, toast } from './common.js';
import { icon } from './icons.js';
import { ask, dialog, menu } from './ui.js';

const when = new Intl.DateTimeFormat('de', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const clock = new Intl.DateTimeFormat('de', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const KIND = { bug: '🐞 Fehler', idea: '💡 Idee' };
let showDone = false;

const line = (e) => [
  clock.format(e.at), e.q ? `F${e.q} ${e.phase}` : 'Lobby', `${e.who}: ${e.what}`,
  e.data && JSON.stringify(e.data), e.times > 1 && `(${e.times}x)`, e.error && `-> ${e.error}`,
].filter(Boolean).join('  ');

/** Alles als Text, zum Einfügen in einen Chat oder ein Issue. */
function report(f) {
  const { device: d, round: r } = f;
  const json = (value) => `\`\`\`json\n${JSON.stringify(value, null, 1)}\n\`\`\``;
  return [
    `# Quiztory-Rückmeldung: ${KIND[f.kind]}`,
    f.text,
    [
      `- Von: ${f.from.name} (${f.from.role}), ${new Date(f.at).toLocaleString('de')}`,
      `- Quiz: ${r.title}, ${r.question ? `Frage ${r.question} von ${r.total}` : 'keine Frage offen'}, Runde ${r.status}${r.trial ? ' (Probelauf)' : ''}${r.paused ? ', pausiert' : ''}`,
      `- Stand: ${f.version || 'unbekannt'}`,
      `- Gerät: ${d.width}x${d.height}, ${d.dark ? 'dunkel' : 'hell'}, ${d.agent}`,
    ].join('\n'),
    d.errors.length > 0 && `## Fehler im Browser\n\`\`\`\n${d.errors.join('\n')}\n\`\`\``,
    `## Verlauf\n\`\`\`\n${f.log.map(line).join('\n')}\n\`\`\``,
    f.question && `## Frage\n${json(f.question)}`,
    `## Spieler\n${json(r.players)}`,
    f.game && `## Spielstand\n${json(f.game)}`,
  ].filter(Boolean).join('\n\n');
}

const show = (id, reload) => busy(async () => {
  const f = await api('GET', `/api/admin/feedback/${id}`);
  const text = report(f);
  await dialog(KIND[f.kind], (close) => [
    h('p.feedback-text', f.text),
    h('p.muted', 'Der Bericht enthält Frage, Spielstand und Verlauf. Beim Kopieren gehen auch Spielernamen und Lösung mit.'),
    h('pre.report', { tabIndex: 0 }, text),
    h('div.actions',
      h('button.btn', { type: 'button', onclick: busy(async () => { await api('PUT', `/api/admin/feedback/${id}`, { done: !f.done }); close(); await reload(); }) }, f.done ? 'Wieder öffnen' : 'Erledigt'),
      h('button.btn.primary', {
        type: 'button',
        onclick: async () => {
          try { await navigator.clipboard.writeText(text); toast('Bericht kopiert.'); } catch { toast('Kopieren geht hier nicht. Markier den Text von Hand.'); }
        },
      }, icon('copy'), 'Bericht kopieren')),
    h('button.btn.lightbox-close', { type: 'button', 'aria-label': 'Schließen', onclick: () => close() }, icon('close')),
  ]);
});

const row = (f, reload) => h('li.row',
  h('div.row-main',
    h('p.row-name.feedback-text', f.text),
    h('p.meta', h('span.tag', { class: f.done ? 'idle' : '' }, f.done ? 'Erledigt' : KIND[f.kind]), h('span', f.from), h('span', `${f.quiz}${f.question ? `, Frage ${f.question}` : ''}`), h('span', when.format(f.at)))),
  h('button.btn.small', { type: 'button', onclick: show(f.id, reload) }, 'Ansehen'),
  menu(`feedback-${f.id}`, 'Mehr zu dieser Rückmeldung', [
    { label: f.done ? 'Wieder öffnen' : 'Erledigt', icon: 'check', onclick: busy(async () => { await api('PUT', `/api/admin/feedback/${f.id}`, { done: !f.done }); await reload(); }) },
    {
      label: 'Löschen', icon: 'trash', danger: true,
      onclick: busy(async () => {
        if (!(await ask('Rückmeldung löschen?', { text: 'Sie ist dann mit allen Daten zur Runde weg.' }))) return;
        await api('DELETE', `/api/admin/feedback/${f.id}`);
        await reload();
      }),
    },
  ]));

export function inbox(list, { reload, redraw }) {
  const open = list.filter((f) => !f.done);
  const done = list.filter((f) => f.done);
  const visible = showDone ? [...open, ...done] : open;
  return h('section.block',
    h('div.section-head', h('h2', open.length ? `Rückmeldungen (${open.length})` : 'Rückmeldungen'),
      done.length > 0 && h('button.btn.small', { type: 'button', id: 'show-done', onclick: () => { showDone = !showDone; redraw(); } }, showDone ? 'Erledigte ausblenden' : `Erledigte zeigen (${done.length})`)),
    visible.length
      ? h('ul.rows', visible.map((f) => row(f, reload)))
      : h('div.card', h('p', done.length ? 'Alles erledigt.' : 'Noch keine. Im Spiel gibt es oben ein Fragezeichen, darüber landen Fehler und Ideen hier.')));
}
