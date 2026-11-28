// Emulated filesystem helpers. The deck is a flat list of files with relative paths
// (e.g. "data/deliveries.csv"); folders are implied by those paths.
import type { DeckFile } from '../engine/progress';

export const HOME = '/home/juno';

/** Resolve `arg` against `cwd` (both relative to home). Returns null if it escapes home. */
export function resolvePath(cwd: string, arg: string | undefined): string | null {
  if (!arg || arg === '~' || arg === HOME) return '';
  let parts: string[];
  if (arg.startsWith('~/')) parts = arg.slice(2).split('/');
  else if (arg.startsWith(HOME + '/')) parts = arg.slice(HOME.length + 1).split('/');
  else if (arg.startsWith('/')) return null;
  else parts = [...(cwd ? cwd.split('/') : []), ...arg.split('/')];
  const out: string[] = [];
  for (const p of parts) {
    if (!p || p === '.') continue;
    if (p === '..') {
      if (!out.length) return null;
      out.pop();
    } else out.push(p);
  }
  return out.join('/');
}

export function isDir(files: { path: string }[], path: string): boolean {
  if (path === '') return true;
  return files.some((f) => f.path.startsWith(path + '/'));
}

export function findFile<T extends { path: string }>(files: T[], path: string): T | undefined {
  return files.find((f) => f.path === path);
}

export interface Entry {
  name: string;
  dir: boolean;
}

export function listDir(files: { path: string }[], dir: string): Entry[] {
  const prefix = dir ? dir + '/' : '';
  const seen = new Map<string, boolean>();
  for (const f of files) {
    if (!f.path.startsWith(prefix)) continue;
    const rest = f.path.slice(prefix.length);
    const [head, ...tail] = rest.split('/');
    if (tail.length) seen.set(head, true);
    else if (!head.startsWith('.')) seen.set(head, seen.get(head) ?? false);
  }
  return [...seen.entries()].map(([name, d]) => ({ name, dir: d })).sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name));
}

export function displayPath(cwd: string): string {
  return cwd ? `~/${cwd}` : '~';
}

export type { DeckFile };
