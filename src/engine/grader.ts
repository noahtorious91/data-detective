// Compares a player's result set with the hidden expected one, so any correct query passes.
import type { Check } from './types';

export interface ResultSet {
  columns: string[];
  rows: (string | null)[][];
}

type MatchCheck = Extract<Check, { type: 'result_match' }>;

const norm = (v: string | null) => (v === null ? '∅' : v.trim());

function sortRows(rows: string[][]): string[][] {
  return [...rows].sort((a, b) => a.join('\u0001').localeCompare(b.join('\u0001')));
}

export function resultMatches(check: MatchCheck, player: ResultSet, expected: ResultSet): boolean {
  if (check.row_count !== undefined) {
    if (player.rows.length !== check.row_count) return false;
    const cols = player.columns.map((c) => c.toLowerCase());
    return (check.requires_columns ?? []).every((c) => cols.includes(c.toLowerCase()));
  }

  let exp = expected.rows;
  let got = player.rows;
  if (check.first_row_only) {
    exp = exp.slice(0, 1);
    got = got.slice(0, 1);
  }
  if (exp.length !== got.length) return false;

  if (check.key_columns?.length) {
    // key_columns are the columns that identify the answer. The player must include at least
    // one of them, and every one they include must match; other columns are up to them.
    const find = (cols: string[], k: string) => cols.findIndex((c) => c.toLowerCase() === k.toLowerCase());
    const keys = check.key_columns.filter((k) => find(player.columns, k) >= 0 && find(expected.columns, k) >= 0);
    if (!keys.length) return false;
    const expIdx = keys.map((k) => find(expected.columns, k));
    const gotIdx = keys.map((k) => find(player.columns, k));
    let e = exp.map((r) => expIdx.map((i) => norm(r[i])));
    let g = got.map((r) => gotIdx.map((i) => norm(r[i])));
    if (!check.ordered) [e, g] = [sortRows(e), sortRows(g)];
    return JSON.stringify(e) === JSON.stringify(g);
  }

  // Whole-row compare. Column names and order don't matter: each row is compared as a bag of values.
  if (expected.columns.length !== player.columns.length) return false;
  let e = exp.map((r) => r.map(norm).sort());
  let g = got.map((r) => r.map(norm).sort());
  if (!check.ordered) [e, g] = [sortRows(e), sortRows(g)];
  return JSON.stringify(e) === JSON.stringify(g);
}
