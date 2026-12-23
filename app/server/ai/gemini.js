// Verbindung zu Google Gemini, jeweils mit dem Schlüssel des Gamemasters. Er steht
// in einem Header, damit er nie in einer Adresse oder einem Protokoll landet.
import { UserError } from '../errors.js';

const LIST_MS = 60 * 60_000;
// Modelle für Bilder, Sprache und andere Sonderaufgaben können kein Quiz schreiben.
const SPECIAL = /image|nano-banana|omni|tts|audio|live|embedding|robotics|computer|research|transcribe|customtools/;

// Bildmodelle nach Vorliebe. Gibt es keins davon mehr, nimmt Quiztory ein anderes aus der Familie.
const PAINTERS = ['gemini-nano-banana-3', 'gemini-nano-banana-2.1', 'gemini-3.1-flash-lite-image'];
const REFUSED = ['safety', 'jailbreak', 'prohibited_content', 'blocklist'];

function explain(status, error) {
  const reasons = (error?.details ?? []).map((d) => d.reason);
  if (status === 401 || status === 403 || reasons.includes('API_KEY_INVALID')) return 'Gemini nimmt deinen Schlüssel nicht an. Prüf ihn in den Einstellungen.';
  if (status === 402) return 'Dein Gemini-Guthaben ist aufgebraucht.';
  if (status === 404) return 'Dieses Modell gibt es nicht mehr. Nimm ein anderes.';
  if (status === 429) return 'Dein Gemini-Kontingent ist gerade aufgebraucht. Warte etwas oder nimm ein anderes Modell.';
  if (status >= 500) return 'Gemini ist gerade überlastet. Versuch es gleich noch mal oder nimm ein anderes Modell.';
  return 'Gemini hat die Anfrage abgelehnt. Versuch es mit einem anderen Modell.';
}

export function gemini({ geminiUrl }) {
  const cache = new Map(); // Schlüssel -> { at, models }

  async function call(key, path, { body, signal, timeoutMs = 20_000, headers, reason = explain, slow = 'Nimm weniger Fragen oder ein schnelleres Modell.' } = {}) {
    const timeout = AbortSignal.timeout(timeoutMs);
    let res;
    let data;
    try {
      res = await fetch(`${geminiUrl}/${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { 'x-goog-api-key': key, ...(body && { 'content-type': 'application/json' }), ...headers },
        body: body && JSON.stringify(body),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      data = await res.json();
    } catch (err) {
      if (timeout.aborted) throw new UserError(`Gemini hat zu lange gebraucht. ${slow}`, 502);
      if (!res || res.ok) console.error(`Gemini: ${err.message}`);
      throw new UserError(res && !res.ok ? reason(res.status) : 'Gemini ist gerade nicht erreichbar.', 502);
    }
    if (!res.ok) {
      console.error(`Gemini antwortet mit ${res.status}: ${data?.error?.message}`);
      throw Object.assign(new UserError(reason(res.status, data?.error), 502), { retry: res.status === 500 || res.status === 503 });
    }
    return data;
  }

  /** Alle Gemini-Modelle, die dieser Schlüssel benutzen darf. */
  async function list(key) {
    for (const [k, entry] of cache) if (Date.now() - entry.at > LIST_MS) cache.delete(k);
    if (cache.has(key)) return cache.get(key).models;
    const all = [];
    let token = '';
    do {
      const page = await call(key, `models?pageSize=1000${token && `&pageToken=${encodeURIComponent(token)}`}`);
      all.push(...(page.models ?? []));
      token = page.nextPageToken ?? '';
    } while (token);
    const models = all
      .map((m) => ({ id: String(m.name).replace(/^models\//, ''), name: m.displayName || m.name, methods: m.supportedGenerationMethods ?? [] }))
      .filter((m) => /^gemini-[\w.-]+$/.test(m.id));
    cache.set(key, { at: Date.now(), models });
    return models;
  }

  /** Fehler beim Malen. Meist fehlt dem Google-Projekt die Abrechnung, denn Bilder gibt es nie kostenlos. */
  function explainPaint(status, error) {
    if (REFUSED.includes(error?.code)) return 'Dieses Bild malt Gemini nicht. Beschreib es anders.';
    if (status === 402 || status === 403 || status === 429) return 'Gemini malt gerade nicht. Bilder kosten bei Google immer etwas: Prüf, ob das Projekt deines Schlüssels Guthaben hat, oder warte kurz.';
    if (status === 404) return 'Das Gemini-Modell für Bilder ist gerade nicht erreichbar.';
    return explain(status, error).replace(' oder nimm ein anderes Modell', '').replace('Versuch es mit einem anderen Modell.', 'Beschreib das Bild anders.');
  }

  return {
    /** Modelle, die mit diesem Schlüssel ein Quiz schreiben können. */
    models: async (key) => (await list(key))
      .filter((m) => m.methods.includes('generateContent') && !SPECIAL.test(m.id))
      .map(({ id, name }) => ({ id, name })),

    /** Malt ein Bild nach einer Beschreibung und gibt die Bilddatei zurück. */
    async paint(key, prompt, signal) {
      const ids = (await list(key)).map((m) => m.id);
      const model = PAINTERS.find((id) => ids.includes(id)) ?? ids.find((id) => id.includes('nano-banana'));
      if (!model) throw new UserError('Mit deinem Schlüssel gibt es kein Gemini-Modell für Bilder.');
      const data = await call(key, 'interactions', {
        body: {
          model,
          input: prompt,
          response_format: { type: 'image', mime_type: 'image/jpeg', aspect_ratio: '4:3', image_size: '1K' },
          store: false, // Google soll Beschreibung und Bild nicht aufheben
        },
        headers: { 'api-revision': '2026-05-20' },
        signal,
        timeoutMs: 180_000,
        reason: explainPaint,
        slow: 'Versuch es gleich noch mal.',
      });
      // Zwischenbilder stehen in Schritten vom Typ "thought", das fertige am Ende von "model_output".
      const image = (Array.isArray(data?.steps) ? data.steps : [])
        .filter((s) => s?.type === 'model_output').flatMap((s) => s.content ?? [])
        .findLast((c) => c?.type === 'image' && typeof c.data === 'string');
      if (!image) {
        console.error(`Gemini: kein Bild in der Antwort (${data?.status})`);
        throw new UserError('Gemini hat kein Bild geliefert. Beschreib es anders oder versuch es noch mal.', 502);
      }
      return Buffer.from(image.data, 'base64');
    },

    /** Stellt eine Anfrage und gibt die Antwort als Objekt nach dem Schema zurück. */
    async json(key, model, { system, prompt, schema, signal }) {
      const body = {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema },
      };
      const ask = () => call(key, `models/${encodeURIComponent(model)}:generateContent`, { body, signal, timeoutMs: 240_000 });
      const data = await ask().catch(async (err) => {
        if (!err.retry) throw err;
        await new Promise((r) => setTimeout(r, 2500));
        return ask();
      });
      const candidate = data.candidates?.[0];
      if (data.promptFeedback?.blockReason || ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII'].includes(candidate?.finishReason)) {
        throw new UserError('Zu diesem Thema schreibt Gemini kein Quiz. Formulier es anders.');
      }
      if (candidate?.finishReason === 'MAX_TOKENS') throw new UserError('Die Antwort von Gemini war zu lang. Nimm weniger Fragen.');
      const text = (candidate?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('');
      try {
        return JSON.parse(text);
      } catch {
        console.error(`Gemini: unlesbare Antwort (${candidate?.finishReason}, ${text.length} Zeichen)`);
        throw new UserError('Die Antwort von Gemini war unbrauchbar. Versuch es noch mal.', 502);
      }
    },
  };
}
