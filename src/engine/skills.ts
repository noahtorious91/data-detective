// Skill trees: which nodes the player has learned, which this chapter teaches, which are
// still locked, and which objectives teach each node.
import type { CaseBundle, SkillNode } from './types';
import type { CaseProgress } from './progress';

export type SkillState = 'learned' | 'current' | 'review' | 'locked';

export interface SkillContext {
  /** case numbers the player has closed */
  closed: number[];
  /** the open case and its progress, if any */
  bundle: CaseBundle | null;
  progress: CaseProgress | null;
}

export function teachers(node: SkillNode, bundle: CaseBundle | null) {
  return (bundle?.objectives ?? []).filter((o) => o.teaches?.includes(node.id));
}

export function skillState(node: SkillNode, ctx: SkillContext): SkillState {
  if (ctx.closed.includes(node.case)) return 'learned';
  const current = ctx.bundle?.meta.number;
  if (current === node.case) {
    const done = teachers(node, ctx.bundle).some((o) => ctx.progress?.done.includes(o.id));
    return done ? 'learned' : 'current';
  }
  if (current !== undefined && node.case < current) return 'review';
  return 'locked';
}
