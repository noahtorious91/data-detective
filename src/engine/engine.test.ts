import { describe, expect, it } from 'vitest';
import { resultMatches } from './grader';
import { allHold, holds, pickAction, type CaseProgress } from './progress';
import { migrate, SAVE_SCHEMA_VERSION } from './save';
import { listDir, resolvePath } from '../deck/fs';

const progress = (over: Partial<CaseProgress> = {}): CaseProgress => ({
  caseId: 'x', sceneId: null, playerX: null, flags: [], items: [], favours: 0, started: [], done: [], clues: [],
  unlockedLocations: [], visitedLocations: [], cutscenesSeen: [], hintTiers: {}, tipsUsed: 0, solutionsUsed: 0,
  files: [], cwd: '', completed: false, ...over,
});

describe('conditions', () => {
  it('evaluates the shared vocabulary', () => {
    const p = progress({ items: ['key'], flags: ['a', 'choice:c1'], done: ['o1'], favours: 2 });
    expect(holds({ has_item: 'key' }, p)).toBe(true);
    expect(holds({ flag_set: 'b' }, p)).toBe(false);
    expect(holds({ objective_done: 'o1' }, p)).toBe(true);
    expect(holds({ choice_made: 'c1' }, p)).toBe(true);
    expect(holds({ favours_at_least: 3 }, p)).toBe(false);
    expect(holds({ not: { flag_set: 'b' } }, p)).toBe(true);
    expect(allHold([{ has_item: 'key' }, { not: { flag_set: 'a' } }], p)).toBe(false);
  });

  it('picks the first matching action', () => {
    const p = progress({ flags: ['opened'] });
    const a = pickAction([{ when: [{ not: { flag_set: 'opened' } }], say: 'closed' }, { say: 'open' }], p);
    expect(a?.say).toBe('open');
  });
});

describe('grader', () => {
  const expected = { columns: ['delivery_id', 'courier_id'], rows: [['D-1', 'C-1'], ['D-2', 'C-1']] };

  it('passes any query returning the same key values, in any order', () => {
    const check = { type: 'result_match' as const, solution: '', key_columns: ['delivery_id'] };
    expect(resultMatches(check, { columns: ['delivery_id'], rows: [['D-2'], ['D-1']] }, expected)).toBe(true);
    expect(resultMatches(check, { columns: ['delivery_id'], rows: [['D-1']] }, expected)).toBe(false);
    expect(resultMatches(check, { columns: ['courier_id'], rows: [['C-1'], ['C-1']] }, expected)).toBe(false);
  });

  it('accepts any of the identifying columns, but each one shown must match', () => {
    const exp = { columns: ['tap_id', 'station_code', 'tap_time'], rows: [['T-9', 'ST-09', '23:47']] };
    const check = { type: 'result_match' as const, solution: '', key_columns: ['tap_id', 'tap_time', 'station_code'] };
    expect(resultMatches(check, { columns: ['station_code', 'tap_time'], rows: [['ST-09', '23:47']] }, exp)).toBe(true);
    expect(resultMatches(check, { columns: ['station_code', 'tap_time'], rows: [['ST-09', '22:58']] }, exp)).toBe(false);
    expect(resultMatches(check, { columns: ['direction'], rows: [['exit']] }, exp)).toBe(false);
  });

  it('compares whole rows ignoring column names', () => {
    const check = { type: 'result_match' as const, solution: '' };
    const exp = { columns: ['count_star()'], rows: [['7']] };
    expect(resultMatches(check, { columns: ['broken'], rows: [['7']] }, exp)).toBe(true);
    expect(resultMatches(check, { columns: ['broken'], rows: [['8']] }, exp)).toBe(false);
  });

  it('supports first_row_only and row_count checks', () => {
    const top = { type: 'result_match' as const, solution: '', key_columns: ['dish'], first_row_only: true };
    const exp = { columns: ['dish', 'n'], rows: [['Tonkotsu', '89']] };
    expect(resultMatches(top, { columns: ['dish', 'n'], rows: [['Tonkotsu', '89'], ['Shoyu', '57']] }, exp)).toBe(true);
    const preview = { type: 'result_match' as const, solution: '', row_count: 2, requires_columns: ['id'] };
    expect(resultMatches(preview, { columns: ['id', 'x'], rows: [['1', 'a'], ['2', 'b']] }, exp)).toBe(true);
    expect(resultMatches(preview, { columns: ['x'], rows: [['a'], ['b']] }, exp)).toBe(false);
  });
});

describe('emulated filesystem', () => {
  const files = [{ path: 'notes/welcome.txt' }, { path: 'data/.keep' }, { path: 'data/deliveries.csv' }];
  it('resolves paths inside the deck home', () => {
    expect(resolvePath('', 'notes')).toBe('notes');
    expect(resolvePath('notes', '..')).toBe('');
    expect(resolvePath('notes', '~/data')).toBe('data');
    expect(resolvePath('', '..')).toBeNull();
    expect(resolvePath('notes', '/home/juno/data/x.csv')).toBe('data/x.csv');
  });
  it('lists folders first and hides dotfiles', () => {
    expect(listDir(files, '')).toEqual([{ name: 'data', dir: true }, { name: 'notes', dir: true }]);
    expect(listDir(files, 'data')).toEqual([{ name: 'deliveries.csv', dir: false }]);
  });
});

describe('save files', () => {
  it('accepts current saves and rejects junk', () => {
    expect(migrate({ schemaVersion: SAVE_SCHEMA_VERSION, completedCases: [] }).schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(() => migrate({ hello: 1 })).toThrow();
    expect(() => migrate({ schemaVersion: 999 })).toThrow(/newer/);
  });
});

describe('skill trees', async () => {
  const { skillState } = await import('./skills');
  const node = (n: number, id = 'sql.where') => ({ id, tree: 'sql' as const, case: n, name: '', summary: '', tutorial: { intro: '', examples: [] } });
  const bundle = { meta: { number: 1 }, objectives: [{ id: 'q1', teaches: ['sql.where'] }] } as never;
  it('learns a node when an objective that teaches it is done', () => {
    expect(skillState(node(1), { closed: [], bundle, progress: progress({ done: [] }) })).toBe('current');
    expect(skillState(node(1), { closed: [], bundle, progress: progress({ done: ['q1'] }) })).toBe('learned');
  });
  it('locks later chapters and learns closed ones', () => {
    expect(skillState(node(3), { closed: [], bundle, progress: progress() })).toBe('locked');
    expect(skillState(node(1), { closed: [1], bundle: null, progress: null })).toBe('learned');
  });
});

describe('command objectives', async () => {
  const { commandMatches } = await import('./commands');
  it('checks what a command did, and only when it worked', () => {
    const cat = { command: 'cat', path: 'notes/welcome.txt' };
    expect(commandMatches(cat, { line: 'cat welcome.txt', cmd: 'cat', path: 'notes/welcome.txt', ok: true })).toBe(true);
    expect(commandMatches(cat, { line: 'cat notes/welcome.txt', cmd: 'cat', path: 'notes/welcome.txt', ok: true })).toBe(true);
    expect(commandMatches(cat, { line: 'cat welcome.txt', cmd: 'cat', path: 'welcome.txt', ok: false })).toBe(false);
    expect(commandMatches(cat, { line: 'head welcome.txt', cmd: 'head', path: 'notes/welcome.txt', ok: true })).toBe(false);
    expect(commandMatches({ command: 'cd', path: 'notes' }, { line: 'cd ~/notes', cmd: 'cd', path: 'notes', ok: true })).toBe(true);
    expect(commandMatches({ command: 'ls' }, { line: 'ls', cmd: 'ls', path: '', ok: true })).toBe(true);
    expect(commandMatches({}, { line: 'ls', cmd: 'ls', ok: true })).toBe(false);
  });
});
