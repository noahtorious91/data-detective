import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '../ui/Icon';
import Editor, { type OnMount } from '@monaco-editor/react';
import type { editor as MonacoEditor } from 'monaco-editor/esm/vs/editor/editor.api.js';
import './monaco';
import { useGame } from '../engine/store';
import type { ResultSet } from '../engine/grader';
import { describe, friendlyError, loadedTables, runSql } from '../exec/duckdb';

export function Workbench({ visible }: { visible: boolean }) {
  const sql = useGame((s) => s.workbenchSql);
  const setSql = useGame((s) => s.setWorkbenchSql);
  const notifyQuery = useGame((s) => s.notifyQuery);
  const files = useGame((s) => s.save.current?.files);
  const [result, setResult] = useState<ResultSet | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [passed, setPassed] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [schema, setSchema] = useState<Record<string, string[]>>({});
  const sqlRef = useRef(sql);
  sqlRef.current = sql;
  const editorRef = useRef<MonacoEditor.IStandaloneCodeEditor | null>(null);
  const [history, setHistory] = useState<string[]>(() => {
    try {
      return JSON.parse(sessionStorage.getItem('data-detective:sql-history') ?? '[]');
    } catch {
      return [];
    }
  });
  const [stampKey, setStampKey] = useState(0);

  /** Insert text at the cursor (schema click-to-insert). */
  const insert = (text: string) => {
    const ed = editorRef.current;
    if (!ed) return setSql(sqlRef.current + text);
    const sel = ed.getSelection();
    if (sel) ed.executeEdits('schema', [{ range: sel, text, forceMoveMarkers: true }]);
    ed.focus();
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const out: Record<string, string[]> = {};
      for (const t of loadedTables()) {
        try {
          out[t] = await describe(t);
        } catch {
          out[t] = [];
        }
      }
      if (!cancelled) setSchema(out);
    })();
    return () => {
      cancelled = true;
    };
  }, [files, visible]);

  const run = useCallback(async () => {
    setRunning(true);
    setError(null);
    setPassed([]);
    const q = sqlRef.current.trim();
    if (q) {
      setHistory((h) => {
        const next = [q, ...h.filter((x) => x !== q)].slice(0, 20);
        try {
          sessionStorage.setItem('data-detective:sql-history', JSON.stringify(next));
        } catch {
          // storage blocked
        }
        return next;
      });
    }
    try {
      const r = await runSql(sqlRef.current);
      setResult(r);
      const solved = await notifyQuery(r);
      setPassed(solved);
      if (solved.length) setStampKey((k) => k + 1);
    } catch (e) {
      setResult(null);
      setError(friendlyError(e));
    }
    setRunning(false);
  }, [notifyQuery]);

  const onMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => void run());
  };

  const tables = Object.keys(schema);

  return (
    <div className="workbench">
      <aside className="wb-tables">
        <h4>Tables on deck</h4>
        {!tables.length && <p className="muted">Nothing yet. Download a CSV with the terminal.</p>}
        {tables.length > 0 && <p className="muted small">Click a name to insert it.</p>}
        {tables.map((t) => (
          <details key={t} open>
            <summary>
              <button className="schema-insert" onClick={(e) => (e.preventDefault(), insert(t))} title={`Insert ${t}`}>
                {t}
              </button>
            </summary>
            <ul>
              {schema[t].map((col) => {
                const [name, type] = col.split(' ');
                return (
                  <li key={col}>
                    <button className="schema-insert" onClick={() => insert(name)} title={`Insert ${name}`}>
                      {name}
                    </button>{' '}
                    <span className="muted">{type}</span>
                  </li>
                );
              })}
            </ul>
          </details>
        ))}
      </aside>
      <section className="wb-main">
        <div className="wb-editor">
          <Editor
            height="100%"
            defaultLanguage="sql"
            theme="vs-dark"
            value={sql}
            onChange={(v) => setSql(v ?? '')}
            onMount={onMount}
            loading={<p className="muted wb-loading">Booting the query editor…</p>}
            options={{ minimap: { enabled: false }, fontSize: 14, fontFamily: 'JetBrains Mono, monospace', scrollBeyondLastLine: false, wordWrap: 'on', automaticLayout: true }}
          />
        </div>
        <div className="wb-bar">
          <button className="btn primary" onClick={() => void run()} disabled={running}>
            {running ? 'Running…' : <>Run <Icon name="play" size={14} /></>}
          </button>
          <span className="muted">Ctrl/⌘ + Enter</span>
          {passed.map((p) => (
            <span key={p} className="pass"><Icon name="check" size={15} /> {p}</span>
          ))}
          {history.length > 0 && (
            <select
              className="history"
              aria-label="Query history"
              value=""
              onChange={(e) => {
                if (e.target.value) setSql(e.target.value);
              }}
            >
              <option value="">History ({history.length})</option>
              {history.map((h, i) => (
                <option key={i} value={h}>
                  {h.replace(/\s+/g, ' ').slice(0, 70)}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="wb-results">
          {stampKey > 0 && passed.length > 0 && (
            <div className="stamp" key={stampKey} aria-hidden>
              SOLVED
            </div>
          )}
          {error && <p className="error">{error}</p>}
          {result && (
            <>
              <p className="muted">
                {result.rows.length} row{result.rows.length === 1 ? '' : 's'}
              </p>
              <table>
                <thead>
                  <tr>
                    {result.columns.map((c, i) => (
                      <th key={i}>{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.slice(0, 500).map((row, i) => (
                    <tr key={i}>
                      {row.map((v, j) => (
                        <td key={j} className={v === null ? 'null' : ''}>
                          {v ?? 'NULL'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
