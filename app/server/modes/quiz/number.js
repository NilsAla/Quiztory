/** Liest Zahlen, wie man sie auf Deutsch tippt: 1500, 1.500, 1,5 und -3. null, wenn es keine ist. */
export function parseNumber(value) {
  let n = value;
  if (typeof value === 'string') {
    let s = value.replace(/[\s'’]/g, '').replace(/^[−–]/, '-');
    // Ein Komma trennt immer Nachkommastellen, Punkte in Dreiergruppen sind Tausenderpunkte.
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^[+-]?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
    n = Number(s);
  }
  return typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1e15 ? n : null;
}
