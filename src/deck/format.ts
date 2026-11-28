import type { ResultSet } from '../engine/grader';

export const C = {
  reset: '\x1b[0m',
  dim: '\x1b[2m',
  bold: '\x1b[1m',
  cyan: '\x1b[36m',
  magenta: '\x1b[35m',
  amber: '\x1b[33m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  blue: '\x1b[34m',
};

/** Render a result set as a plain-text table for the terminal. */
export function asciiTable(r: ResultSet, maxRows = 20): string {
  const rows = r.rows.slice(0, maxRows).map((row) => row.map((v) => (v === null ? 'NULL' : v)));
  const widths = r.columns.map((c, i) => Math.min(32, Math.max(c.length, ...rows.map((row) => row[i].length))));
  const fit = (s: string, w: number) => (s.length > w ? s.slice(0, w - 1) + '…' : s.padEnd(w));
  const line = (cells: string[]) => '│ ' + cells.map((c, i) => fit(c, widths[i])).join(' │ ') + ' │';
  const sep = (l: string, m: string, rr: string) => l + widths.map((w) => '─'.repeat(w + 2)).join(m) + rr;
  const out = [sep('┌', '┬', '┐'), C.cyan + line(r.columns) + C.reset, sep('├', '┼', '┤'), ...rows.map(line), sep('└', '┴', '┘')];
  const more = r.rows.length - rows.length;
  out.push(C.dim + `${r.rows.length} row${r.rows.length === 1 ? '' : 's'}${more > 0 ? ` (showing ${rows.length}; open the workbench with \`sql\` for all)` : ''}` + C.reset);
  return out.join('\r\n');
}
