// Save manager: IndexedDB autosave plus versioned JSON export/import. No accounts, no server.
import type { CaseProgress } from './progress';

export const SAVE_SCHEMA_VERSION = 1;

export interface SaveData {
  schemaVersion: number;
  savedAt: string;
  completedCases: string[];
  grades: Record<string, string>;
  current: CaseProgress | null;
}

export function emptySave(): SaveData {
  return { schemaVersion: SAVE_SCHEMA_VERSION, savedAt: new Date().toISOString(), completedCases: [], grades: {}, current: null };
}

/** Migrations keyed by the version they upgrade *from*. Add one per schema bump. */
const MIGRATIONS: Record<number, (s: any) => any> = {
  // 1: (s) => ({ ...s, schemaVersion: 2, newField: default }),
};

export function migrate(raw: any): SaveData {
  if (!raw || typeof raw !== 'object' || typeof raw.schemaVersion !== 'number') {
    throw new Error('Not a Data Detective save file.');
  }
  let s = raw;
  while (s.schemaVersion < SAVE_SCHEMA_VERSION) {
    const step = MIGRATIONS[s.schemaVersion];
    if (!step) throw new Error(`No migration from save version ${s.schemaVersion}.`);
    s = step(s);
  }
  if (s.schemaVersion > SAVE_SCHEMA_VERSION) {
    throw new Error('This save comes from a newer version of the game.');
  }
  return s as SaveData;
}

const DB = 'data-detective';
const STORE = 'saves';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function readAutosave(): Promise<SaveData | null> {
  try {
    const db = await openDb();
    const raw = await new Promise<any>((resolve, reject) => {
      const req = db.transaction(STORE).objectStore(STORE).get('autosave');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return raw ? migrate(raw) : null;
  } catch (e) {
    console.warn('Autosave unavailable', e);
    return null;
  }
}

export async function writeAutosave(save: SaveData): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put({ ...save, savedAt: new Date().toISOString() }, 'autosave');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {
    console.warn('Autosave failed', e);
  }
}

export function exportSave(save: SaveData): void {
  const blob = new Blob([JSON.stringify({ ...save, savedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `data-detective-save-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function importSave(file: File): Promise<SaveData> {
  return migrate(JSON.parse(await file.text()));
}
