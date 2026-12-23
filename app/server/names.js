// Spielernamen: überall dieselben Regeln, egal wo man sie eingibt.
import { UserError } from './errors.js';

export function cleanName(raw) {
  const name = String(raw ?? '').replace(/[\p{C}]/gu, '').replace(/\s+/g, ' ').trim();
  if (!name || name.length > 20) throw new UserError('Der Name braucht 1 bis 20 Zeichen.');
  return name;
}

export const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();
