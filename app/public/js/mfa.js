// Zwei-Faktor-Anmeldung: Eingabefeld für den Code und die Karte zum Einrichten.
import { api, busy, h, mount, toast } from './common.js';
import { icon } from './icons.js';

/** Feld für den Code aus der App, umschaltbar auf einen Ersatzcode. */
export function codeField(id = 'code', { recovery = true } = {}) {
  const input = h('input', { id, name: 'code', inputMode: 'numeric', autocomplete: 'one-time-code', autocapitalize: 'none', spellcheck: false, maxLength: 20, placeholder: '123456', class: 'code-field' });
  const label = h('label', { for: id }, 'Code aus deiner Authenticator-App');
  const swap = recovery && h('button.link', {
    type: 'button',
    onclick: () => {
      const spare = input.inputMode === 'numeric';
      input.inputMode = spare ? 'text' : 'numeric';
      input.autocomplete = spare ? 'off' : 'one-time-code';
      input.placeholder = spare ? 'abcd-efgh-jkmn' : '123456';
      input.value = '';
      label.textContent = spare ? 'Einer deiner Ersatzcodes' : 'Code aus deiner Authenticator-App';
      swap.textContent = spare ? 'Doch den Code aus der App' : 'Handy nicht da? Ersatzcode benutzen';
      input.focus();
    },
  }, 'Handy nicht da? Ersatzcode benutzen');
  return h('div.field', label, input, swap);
}

const copy = (text) => async () => {
  try {
    await navigator.clipboard.writeText(text);
    toast('Kopiert.');
  } catch { toast('Kopieren geht hier nicht. Markier den Text von Hand.'); }
};

/** Karte für die Einstellungen. Zeichnet sich selbst neu, damit der Rest der Seite stehen bleibt. */
export function mfaCard(active) {
  const card = h('section.card', { id: 'zwei-faktor' });
  const show = (...nodes) => mount(card, h('h2', 'Zwei-Faktor-Anmeldung'), ...nodes);
  const focus = (id) => document.getElementById(id)?.focus();
  const cancel = () => h('button.btn', { type: 'button', onclick: overview }, 'Abbrechen');

  function overview() {
    show(
      active
        ? h('p', h('strong', 'Eingeschaltet.'), ' Beim Anmelden brauchst du dein Passwort und einen Code aus deiner App.')
        : h('p', 'Admins brauchen sie für die Verwaltung. Beim Anmelden gibst du dann zusätzlich einen Code aus einer App auf deinem Handy ein, zum Beispiel aus 1Password, Google Authenticator oder Aegis.'),
      h('div.actions', h('button.btn', { type: 'button', class: active ? '' : 'primary', onclick: password }, icon('key'), active ? 'Neu einrichten' : 'Einrichten')));
  }

  function password() {
    show(
      active && h('p', 'Zum Beispiel für ein neues Handy. Die alte App und die alten Ersatzcodes gelten danach nicht mehr.'),
      h('form', {
        noValidate: true,
        onsubmit: busy(async (e) => {
          const { password: pass, code } = e.target.elements;
          scan(await api('POST', '/api/mfa/setup', { password: pass.value, code: code?.value }));
        }),
      },
      h('div.field', h('label', { for: 'mfa-password' }, 'Dein Passwort'), h('input', { id: 'mfa-password', name: 'password', type: 'password', autocomplete: 'current-password', maxLength: 200 })),
      active && codeField('mfa-old'),
      h('div.actions', h('button.btn.primary', 'Weiter'), cancel())));
    focus('mfa-password');
  }

  function scan({ secret, url, qr }) {
    show(
      h('p', 'Scann den QR-Code mit deiner Authenticator-App. Bist du gerade am Handy, ', h('a', { href: url }, 'öffne sie direkt'), ' oder kopier den Schlüssel.'),
      h('img.qr.mfa-qr', { src: qr, alt: 'QR-Code für die Authenticator-App', width: 220, height: 220 }),
      h('div.box',
        h('p.mfa-secret', secret.replace(/(.{4})(?=.)/g, '$1 ')),
        h('div.actions', h('button.btn.small', { type: 'button', onclick: copy(secret) }, icon('copy'), 'Schlüssel kopieren'))),
      h('form', {
        noValidate: true,
        onsubmit: busy(async (e) => {
          const { recovery } = await api('POST', '/api/mfa', { code: e.target.elements.code.value });
          active = true;
          codes(recovery);
        }),
      },
      codeField('mfa-new', { recovery: false }),
      h('div.actions', h('button.btn.primary', 'Einschalten'), cancel())));
    focus('mfa-new');
  }

  function codes(list) {
    show(
      h('p', h('strong', 'Eingeschaltet.'), ' Heb diese Ersatzcodes gut auf, sie werden nur jetzt angezeigt. Ist dein Handy weg, meldest du dich damit an. Jeder gilt einmal.'),
      h('ul.recovery', list.map((c) => h('li', c))),
      h('div.actions',
        h('button.btn', { type: 'button', onclick: copy(`Quiztory Ersatzcodes\n${list.join('\n')}`) }, icon('copy'), 'Kopieren'),
        h('button.btn.primary', { type: 'button', onclick: overview }, 'Ich habe sie gesichert')));
    card.scrollIntoView({ block: 'nearest' });
  }

  overview();
  return card;
}
