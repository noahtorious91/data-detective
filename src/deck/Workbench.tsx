import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '../ui/Icon';
import Editor, { type OnMount } from '@monaco-editor/react';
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
    try {
      const r = await runSql(sqlRef.current);
      setResult(r);
      setPassed(await notifyQuery(r));
    } catch (e) {
      setResult(null);
      setError(friendlyError(e));
    }
    setRunning(false);
  }, [notifyQuery]);

  const onMount: OnMount = (editor, monaco) => {
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => void run());
  };

  const tables = Object.keys(schema);

  return (
    <div className="workbench">
      <aside className="wb-tables">
        <h4>Tables on deck</h4>
        {!tables.length && <p className="muted">Nothing yet. Download a CSV with the terminal.</p>}
        {tables.map((t) => (
          <details key={t} open>
            <summary>{t}</summary>
            <ul>
              {schema[t].map((col) => (
                <li key={col}>{col}</li>
              ))}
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
        </div>
        <div className="wb-results">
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
