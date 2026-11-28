// Per-case progress: the case engine's state machine. Everything here is plain JSON so it
// can go straight into IndexedDB and the exported save file.
import type { Action, CaseBundle, Condition } from './types';

export interface DeckFile {
  /** path relative to the deck home, e.g. "data/deliveries.csv" */
  path: string;
  content?: string;
  /** name of a file in the case's data/ folder, served as a static asset */
  data?: string;
}

export interface CaseProgress {
  caseId: string;
  sceneId: string | null; // null = on the map
  playerX: number | null;
  flags: string[];
  items: string[];
  favours: number;
  started: string[];
  done: string[];
  clues: string[];
  unlockedLocations: string[];
  visitedLocations: string[];
  cutscenesSeen: string[];
  hintTiers: Record<string, number>;
  tipsUsed: number;
  solutionsUsed: number;
  files: DeckFile[];
  cwd: string;
  completed: boolean;
}

export function newProgress(c: CaseBundle): CaseProgress {
  return {
    caseId: c.meta.id,
    sceneId: c.meta.starting_scene ?? null,
    playerX: null,
    flags: [],
    items: [],
    favours: c.meta.starting_favours ?? 0,
    started: [],
    done: [],
    clues: [],
    unlockedLocations: (c.meta.locations ?? []).filter((l) => l.unlocked).map((l) => l.id),
    visitedLocations: [],
    cutscenesSeen: [],
    hintTiers: {},
    tipsUsed: 0,
    solutionsUsed: 0,
    files: (c.meta.deck_files ?? []).map((f) => ({ path: f.path, content: f.content })),
    cwd: '',
    completed: false,
  };
}

export function holds(cond: Condition, p: CaseProgress): boolean {
  if ('has_item' in cond) return p.items.includes(cond.has_item);
  if ('objective_done' in cond) return p.done.includes(cond.objective_done);
  if ('flag_set' in cond) return p.flags.includes(cond.flag_set);
  if ('choice_made' in cond) return p.flags.includes(`choice:${cond.choice_made}`);
  if ('favours_at_least' in cond) return p.favours >= cond.favours_at_least;
  if ('not' in cond) return !holds(cond.not, p);
  console.warn('Unknown condition', cond);
  return false;
}

export function allHold(conds: Condition[] | undefined, p: CaseProgress): boolean {
  return (conds ?? []).every((c) => holds(c, p));
}

/** First action in a verb list whose conditions hold. */
export function pickAction(actions: Action[] | undefined, p: CaseProgress): Action | undefined {
  return actions?.find((a) => allHold(a.when, p));
}

export function activeObjectives(c: CaseBundle, p: CaseProgress) {
  return c.objectives.filter((o) => p.started.includes(o.id) && !p.done.includes(o.id));
}

/** Grade reflects hints used and optional objectives found, never query style. */
export function grade(c: CaseBundle, p: CaseProgress): string {
  const optional = c.objectives.filter((o) => o.optional);
  const found = optional.filter((o) => p.done.includes(o.id)).length;
  const score = 90 - 15 * p.solutionsUsed - 5 * p.tipsUsed + (optional.length ? (10 * found) / optional.length : 10);
  if (score >= 95) return 'S';
  if (score >= 85) return 'A';
  if (score >= 70) return 'B';
  if (score >= 55) return 'C';
  return 'D';
}
