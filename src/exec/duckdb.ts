// DuckDB-WASM backend. DuckDB runs in its own Web Worker, so heavy queries never block the UI.
// The editor and terminal talk to the ExecBackend interface, not to DuckDB directly, so
// Pyodide and the mini-dbt engine can slot in later.
import * as duckdb from '@duckdb/duckdb-wasm';
import mvpWasm from '@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm?url';
import mvpWorker from '@duckdb/duckdb-wasm/dist/duckdb-browser-mvp.worker.js?url';
import ehWasm from '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url';
import ehWorker from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url';
import type { ResultSet } from '../engine/grader';

export interface ExecBackend {
  id: 'duckdb' | 'pyodide' | 'dbt';
  run(code: string): Promise<ResultSet>;
}

let dbPromise: Promise<{ db: duckdb.AsyncDuckDB; conn: duckdb.AsyncDuckDBConnection }> | null = null;
const loaded = new Map<string, string>(); // table -> url

function init() {
  dbPromise ??= (async () => {
    const bundle = await duckdb.selectBundle({
      mvp: { mainModule: mvpWasm, mainWorker: mvpWorker },
      eh: { mainModule: ehWasm, mainWorker: ehWorker },
    });
    const worker = new Worker(bundle.mainWorker!);
    const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
    await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
    const conn = await db.connect();
    return { db, conn };
  })();
  return dbPromise;
}

export const isReady = () => dbPromise !== null;

const tableName = (file: string) => file.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_]/g, '_');

// Table loads are serialised, and queries wait for them, so a query sent while a resumed
// save is still reloading its CSVs doesn't fail with "no such table".
let pending: Promise<unknown> = Promise.resolve();

/** Register a CSV as a table named after its file (deliveries.csv -> deliveries). */
export function loadCsvTable(file: string, url: string): Promise<string> {
  const job = pending.then(() => loadNow(file, url));
  pending = job.catch(() => undefined);
  return job;
}

async function loadNow(file: string, url: string): Promise<string> {
  const name = tableName(file);
  if (loaded.get(name) === url) return name;
  const { db, conn } = await init();
  const text = await (await fetch(url)).text();
  await db.registerFileText(file, text);
  await conn.query(`CREATE OR REPLACE TABLE "${name}" AS SELECT * FROM read_csv_auto('${file}', header = true)`);
  loaded.set(name, url);
  return name;
}

export async function dropAllTables(): Promise<void> {
  if (!dbPromise) return;
  const { conn } = await init();
  for (const name of loaded.keys()) await conn.query(`DROP TABLE IF EXISTS "${name}"`);
  loaded.clear();
}

export const loadedTables = () => [...loaded.keys()].sort();

export async function describe(table: string): Promise<string[]> {
  const r = await runSql(`DESCRIBE "${table}"`);
  return r.rows.map((row) => `${row[0]} ${row[1]}`);
}

function cell(v: unknown, typeName: string): string | null {
  if (v === null || v === undefined) return null;
  if (typeName.startsWith('Timestamp') || typeName.startsWith('Date')) {
    const d = new Date(Number(v));
    const iso = d.toISOString().replace('T', ' ');
    return typeName.startsWith('Date') && !typeName.includes('Millisecond') ? iso.slice(0, 10) : iso.slice(0, 19);
  }
  if (typeof v === 'bigint') return v.toString();
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Math.round(v * 1e6) / 1e6);
  return String(v);
}

export async function runSql(sql: string): Promise<ResultSet> {
  await pending;
  const { conn } = await init();
  const table = await conn.query(sql);
  const fields = table.schema.fields;
  const columns = fields.map((f) => f.name);
  const types = fields.map((f) => String(f.type));
  const rows: (string | null)[][] = [];
  for (const row of table.toArray()) {
    const obj = row.toJSON() as Record<string, unknown>;
    rows.push(columns.map((c, i) => cell(obj[c], types[i])));
  }
  return { columns, rows };
}

export const duckdbBackend: ExecBackend = { id: 'duckdb', run: runSql };

/** Rewrite DuckDB errors in Juno's voice. */
export function friendlyError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  let m;
  if ((m = msg.match(/Table with name (\S+) does not exist/i)))
    return `No table called ${m[1]} on my deck. Did I download it? Check with \`ls ~/data\`.`;
  if ((m = msg.match(/Referenced column "?([^"\s]+)"? not found/i)) || (m = msg.match(/column "?([^"\s]+)"? (?:does not exist|not found)/i)))
    return `No column called ${m[1]} here. Check the headers with \`head\`.`;
  if ((m = msg.match(/syntax error at or near "?([^"]*)"?/i)))
    return `That query's got a typo near "${m[1]}". Read it back slowly.`;
  if (/must appear in the GROUP BY clause/i.test(msg))
    return 'Every column I select has to be in the GROUP BY, or inside COUNT/SUM/etc.';
  if (/Could not convert string/i.test(msg))
    return `Types don't line up: ${msg.split('\n')[0]}. Quote text, leave numbers bare.`;
  return `The query fell over: ${msg.split('\n')[0]}`;
}
