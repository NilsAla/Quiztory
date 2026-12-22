// Verbindung zu Google Gemini, jeweils mit dem Schlüssel des Gamemasters. Er steht
// in einem Header, damit er nie in einer Adresse oder einem Protokoll landet.
import { UserError } from '../errors.js';

const LIST_MS = 60 * 60_000;
// Modelle für Bilder, Sprache und andere Sonderaufgaben können kein Quiz schreiben.
const SPECIAL = /image|tts|audio|live|embedding|robotics|computer|research|transcribe|customtools/;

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

  async function call(key, path, { body, signal, timeoutMs = 20_000 } = {}) {
    const timeout = AbortSignal.timeout(timeoutMs);
    let res;
    let data;
    try {
      res = await fetch(`${geminiUrl}/${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { 'x-goog-api-key': key, ...(body && { 'content-type': 'application/json' }) },
        body: body && JSON.stringify(body),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      data = await res.json();
    } catch (err) {
      if (timeout.aborted) throw new UserError('Gemini hat zu lange gebraucht. Nimm weniger Fragen oder ein schnelleres Modell.', 502);
      if (!res || res.ok) console.error(`Gemini: ${err.message}`);
      throw new UserError(res && !res.ok ? explain(res.status) : 'Gemini ist gerade nicht erreichbar.', 502);
    }
    if (!res.ok) {
      console.error(`Gemini antwortet mit ${res.status}: ${data?.error?.message}`);
      throw Object.assign(new UserError(explain(res.status, data?.error), 502), { retry: res.status === 500 || res.status === 503 });
    }
    return data;
  }

  return {
    /** Modelle, die mit diesem Schlüssel ein Quiz schreiben können. */
    async models(key) {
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
        .filter((m) => /^gemini-[\w.-]+$/.test(m.id) && m.methods.includes('generateContent') && !SPECIAL.test(m.id))
        .map(({ id, name }) => ({ id, name }));
      cache.set(key, { at: Date.now(), models });
      return models;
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
