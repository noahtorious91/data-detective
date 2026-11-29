// Skill trees (command line, SQL, Python, dbt, data modeling) and their tutorial pages.
// The Skills tab shows one tree at a time as a path of nodes grouped by chapter; each node
// opens a tutorial with syntax, worked examples you can try, and the classic mistake.
import { useEffect, useState } from 'react';
import { CASES, SKILLS } from '../engine/content';
import { skillState, teachers, type SkillContext, type SkillState } from '../engine/skills';
import { useGame } from '../engine/store';
import type { SkillNode, TreeId } from '../engine/types';
import { Icon } from './Icon';
import { terminalApi } from '../deck/Terminal';

const TREE_KEY = 'data-detective:skill-tree';

/** Tutorial prose: blank lines split paragraphs, single newlines are soft, `x` is inline code. */
function Rich({ text, className }: { text: string; className?: string }) {
  const paras = text.trim().split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, ' '));
  return (
    <>
      {paras.map((p, i) => (
        <p key={i} className={className}>
          {p.split(/(`[^`]+`)/).map((part, j) => (part.startsWith('`') && part.endsWith('`') ? <code key={j}>{part.slice(1, -1)}</code> : part))}
        </p>
      ))}
    </>
  );
}
const STATE_LABEL: Record<SkillState, string> = { learned: 'Learned', current: 'This chapter', review: 'Earlier chapter', locked: 'Locked' };

function useSkillContext(): SkillContext {
  const save = useGame((s) => s.save);
  const bundle = useGame((s) => s.caseBundle());
  const closed = CASES.filter((c) => save.completedCases.includes(c.meta.id)).map((c) => c.meta.number);
  return { closed, bundle: save.current ? bundle : null, progress: save.current };
}

const caseTitle = (n: number) => CASES.find((c) => c.meta.number === n);

function readTree(): TreeId {
  try {
    return (localStorage.getItem(TREE_KEY) as TreeId) || 'sql';
  } catch {
    return 'sql';
  }
}

/** The tree selector plus one tree drawn as a path of nodes. Used in the tab and the browser. */
export function SkillTrees({ compact = false }: { compact?: boolean }) {
  const ctx = useSkillContext();
  const openTutorial = useGame((s) => s.openTutorial);
  const [tree, setTree] = useState<TreeId>(readTree);
  useEffect(() => {
    try {
      localStorage.setItem(TREE_KEY, tree);
    } catch {
      // storage blocked
    }
  }, [tree]);

  const nodes = SKILLS.nodes.filter((n) => n.tree === tree);
  const chapters = [...new Set(nodes.map((n) => n.case))].sort((a, b) => a - b);
  const info = SKILLS.trees.find((t) => t.id === tree)!;

  return (
    <div className={`skill-trees ${compact ? 'compact' : ''}`}>
      <div className="tree-tabs" role="tablist" aria-label="Skill trees">
        {SKILLS.trees.map((t) => {
          const all = SKILLS.nodes.filter((n) => n.tree === t.id);
          const learned = all.filter((n) => skillState(n, ctx) === 'learned').length;
          return (
            <button key={t.id} role="tab" aria-selected={tree === t.id} className={tree === t.id ? 'active' : ''} onClick={() => setTree(t.id)} title={t.blurb}>
              <Icon name={t.icon} size={compact ? 18 : 20} />
              <span className="tree-name">{t.name}</span>
              <span className="tree-count">
                {learned}/{all.length}
              </span>
            </button>
          );
        })}
      </div>
      <p className="tree-blurb small muted">{info.blurb}</p>

      <div className="tree-path">
        {chapters.map((ch) => {
          const meta = caseTitle(ch)?.meta;
          return (
            <section key={ch} className="tree-chapter">
              <h4>
                Case {ch} · {meta?.title ?? ''} <span className="muted">{meta?.tier}</span>
              </h4>
              <ol>
                {nodes
                  .filter((n) => n.case === ch)
                  .map((n) => {
                    const st = skillState(n, ctx);
                    return (
                      <li key={n.id} className={`skill-node ${st}`}>
                        <button onClick={() => openTutorial(n.id)} aria-label={`${n.name}: ${STATE_LABEL[st]}. Open tutorial.`}>
                          <span className="node-dot">{st === 'learned' ? <Icon name="check" size={13} /> : st === 'locked' ? <Icon name="lock" size={12} /> : null}</span>
                          <span className="node-text">
                            <b>{n.name}</b>
                            <span className="node-keys">{(n.keywords ?? []).join('  ')}</span>
                          </span>
                          <Icon name="right" size={15} />
                        </button>
                      </li>
                    );
                  })}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
}

/** Full-screen skill-tree browser (from case select) and the tutorial page for one node. */
export function SkillOverlays() {
  const tutorial = useGame((s) => s.tutorial);
  if (!tutorial) return null;
  return tutorial === 'trees' ? <TreeBrowser /> : <TutorialPage id={tutorial} />;
}

function TreeBrowser() {
  const close = () => useGame.getState().openTutorial(null);
  return (
    <div className="modal-backdrop" onClick={close}>
      <section className="tree-browser" role="dialog" aria-modal="true" aria-label="Skill trees" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>
            <Icon name="skills" size={24} /> Skill trees
          </h2>
          <button className="btn small" onClick={close} autoFocus>
            <Icon name="close" size={16} /> Close
          </button>
        </header>
        <SkillTrees />
      </section>
    </div>
  );
}

function TutorialPage({ id }: { id: string }) {
  const ctx = useSkillContext();
  const node = SKILLS.nodes.find((n) => n.id === id);
  const inGame = useGame((s) => s.screen === 'game');
  const [copied, setCopied] = useState<number | null>(null);
  if (!node) return null;
  const tree = SKILLS.trees.find((t) => t.id === node.tree)!;
  const siblings = SKILLS.nodes.filter((n) => n.tree === node.tree);
  const idx = siblings.findIndex((n) => n.id === id);
  const st = skillState(node, ctx);
  const used = teachers(node, ctx.bundle);
  const builds = (node.requires ?? []).map((r) => SKILLS.nodes.find((n) => n.id === r)).filter(Boolean) as SkillNode[];
  const close = () => useGame.getState().openTutorial(null);
  const go = (n?: SkillNode) => n && useGame.getState().openTutorial(n.id);
  const meta = caseTitle(node.case)?.meta;

  const tryIt = (code: string, kind: 'sql' | 'terminal') => {
    const s = useGame.getState();
    close();
    if (kind === 'sql') {
      s.setWorkbenchSql(code);
      s.setDeck(true, 'sql');
    } else {
      s.setDeck(true, 'terminal');
      setTimeout(() => terminalApi.type(code.split('\n')[0]), 350);
    }
  };
  const copy = async (code: string, i: number) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(i);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      // clipboard blocked; the code is selectable anyway
    }
  };

  return (
    <div className="modal-backdrop" onClick={close}>
      <article className="tutorial" role="dialog" aria-modal="true" aria-labelledby="tut-title" onClick={(e) => e.stopPropagation()}>
        <header>
          <div className="tut-crumbs">
            <Icon name={tree.icon} size={16} /> {tree.name} · Case {node.case}
            {meta ? ` · ${meta.title}` : ''}
            <span className={`tut-state ${st}`}>{STATE_LABEL[st]}</span>
          </div>
          <button className="btn small" onClick={close} autoFocus>
            <Icon name="close" size={16} /> Close
          </button>
        </header>

        <h2 id="tut-title">{node.name}</h2>
        <Rich text={node.summary} className="tut-summary" />
        {node.keywords?.length ? (
          <div className="chips">
            {node.keywords.map((k) => (
              <code key={k} className="chip">
                {k}
              </code>
            ))}
          </div>
        ) : null}

        <div className="tut-body">
          <section>
            <div className="tut-intro">
              <Rich text={node.tutorial.intro} />
            </div>
            {node.tutorial.syntax && (
              <>
                <h3>Syntax</h3>
                <pre className="code">{node.tutorial.syntax}</pre>
              </>
            )}
            <h3>Examples</h3>
            {node.tutorial.examples.map((ex, i) => {
              const kind = ex.try ?? (node.tree === 'sql' && ex.run ? 'sql' : undefined);
              return (
                <div key={i} className="example">
                  <div className="example-head">
                    <b>{ex.title}</b>
                    <span className="example-actions">
                      {inGame && kind && (
                        <button className="btn small primary" onClick={() => tryIt(ex.code, kind)}>
                          <Icon name={kind === 'sql' ? 'db' : 'deck'} size={14} /> Try it {kind === 'sql' ? 'in the workbench' : 'in the terminal'}
                        </button>
                      )}
                      <button className="btn small" onClick={() => copy(ex.code, i)} aria-label="Copy code">
                        <Icon name={copied === i ? 'check' : 'copy'} size={14} /> {copied === i ? 'Copied' : 'Copy'}
                      </button>
                    </span>
                  </div>
                  <pre className="code">{ex.code}</pre>
                  {ex.explain && <Rich text={ex.explain} className="small" />}
                </div>
              );
            })}
            {node.tutorial.pitfall && (
              <div className="pitfall">
                <b>Watch out</b>
                <Rich text={node.tutorial.pitfall} />
              </div>
            )}
          </section>

          <aside className="tut-side">
            {builds.length > 0 && (
              <>
                <h3>Builds on</h3>
                <ul>
                  {builds.map((b) => (
                    <li key={b.id}>
                      <button className="link" onClick={() => go(b)}>
                        {b.name}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {used.length > 0 && (
              <>
                <h3>Used in this case</h3>
                <ul>
                  {used.map((o) => (
                    <li key={o.id} className={ctx.progress?.done.includes(o.id) ? 'done' : ''}>
                      {ctx.progress?.done.includes(o.id) ? <Icon name="check" size={13} /> : <span className="dot" />} {o.title}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <button className="link small" onClick={() => useGame.getState().openTutorial('trees')}>
              <Icon name="skills" size={14} /> All skill trees
            </button>
          </aside>
        </div>

        <footer className="tut-nav">
          <button className="btn small" disabled={idx <= 0} onClick={() => go(siblings[idx - 1])}>
            <Icon name="left" size={14} /> {siblings[idx - 1]?.name ?? 'Previous'}
          </button>
          <span className="muted small">
            {idx + 1} of {siblings.length} in {tree.name}
          </span>
          <button className="btn small" disabled={idx >= siblings.length - 1} onClick={() => go(siblings[idx + 1])}>
            {siblings[idx + 1]?.name ?? 'Next'} <Icon name="right" size={14} />
          </button>
        </footer>
      </article>
    </div>
  );
}
