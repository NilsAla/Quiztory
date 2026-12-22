// Freie Bilder: Zu einem Wikipedia-Artikel das Hauptbild mit Urheber und Lizenz.
import { setTimeout as sleep } from 'node:timers/promises';

const WIDTH = 960; // eine der festen Größen von Wikimedia
const MAX_BYTES = 12 * 1024 * 1024;

const plain = (html) => String(html ?? '').replace(/<[^>]*>/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff)))
  .replace(/&(amp|lt|gt|quot|nbsp);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ' })[e])
  .replace(/\s+/g, ' ').trim().slice(0, 100);
const web = (url) => (/^https:\/\/[^\s"<>]+$/.test(url ?? '') ? url : null);

export function pictures({ wikipediaUrl, commonsUrl, imageHost, userAgent }) {
  async function get(url, signal) {
    const res = await fetch(url, { headers: { 'user-agent': userAgent }, signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]) });
    if (!res.ok) throw new Error(`${new URL(url).host} antwortet mit ${res.status}`);
    return res;
  }
  const query = async (base, params, signal) =>
    (await get(`${base}?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...params })}`, signal)).json();

  /** Artikelnamen -> { url, credit }. Artikel ohne freies Bild fehlen im Ergebnis. */
  async function find(articles, signal) {
    const names = [...new Set(articles)].map((a) => a.replace(/[|#<>[\]{}]/g, ' ').trim()).filter(Boolean).slice(0, 50);
    if (!names.length) return new Map();
    const pages = (await query(wikipediaUrl, { prop: 'pageimages', piprop: 'name', pilicense: 'free', pilimit: '50', redirects: '1', titles: names.join('|') }, signal)).query ?? {};
    // Wikipedia berichtigt Schreibweisen und folgt Weiterleitungen, beides hier nachvollziehen.
    const step = (list, name) => list?.find((r) => r.from === name)?.to ?? name;
    const files = new Map();
    for (const name of names) {
      const title = step(pages.redirects, step(pages.normalized, name));
      const image = pages.pages?.find((p) => p.title === title)?.pageimage;
      if (image) files.set(name, `File:${image.replace(/_/g, ' ')}`);
    }
    if (!files.size) return new Map();
    const info = (await query(commonsUrl, {
      prop: 'imageinfo', iiprop: 'url|mime|extmetadata', iiurlwidth: String(WIDTH),
      iiextmetadatafilter: 'LicenseShortName|Artist', titles: [...new Set(files.values())].join('|'),
    }, signal)).query ?? {};
    const found = new Map();
    for (const [name, file] of files) {
      const image = info.pages?.find((p) => p.title === step(info.normalized, file))?.imageinfo?.[0];
      const license = plain(image?.extmetadata?.LicenseShortName?.value);
      const url = web(image?.thumburl);
      if (!url || !license) continue; // ohne Lizenzangabe lieber kein Bild
      found.set(name, { url, credit: { author: plain(image.extmetadata.Artist?.value) || 'Unbekannt', license, source: web(image.descriptionurl) } });
    }
    return found;
  }

  async function download(url, signal) {
    const { hostname } = new URL(url);
    if (hostname !== imageHost && !hostname.endsWith(`.${imageHost}`)) throw new Error(`Unerwarteter Bildserver ${hostname}`);
    const res = await get(url, signal);
    const chunks = [];
    let size = 0;
    for await (const chunk of res.body) {
      size += chunk.length;
      if (size > MAX_BYTES) throw new Error('Bild zu groß');
      chunks.push(chunk);
    }
    await sleep(100, undefined, { signal }); // Wikimedia bittet darum, nacheinander und nicht zu schnell zu laden
    return Buffer.concat(chunks);
  }

  return { find, download };
}
