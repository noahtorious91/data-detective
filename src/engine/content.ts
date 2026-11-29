// Loads every case folder at build time. New cases are picked up without code changes:
// drop a folder in /cases and Vite bundles its YAML and data files.
import { parse } from 'yaml';
import type {
  CaseBundle, CaseMeta, CastMember, ClueDef, CutsceneDef, DialogueDef, HintDef, ItemDef,
  MachineDef, ObjectiveDef, SceneDef, SkillNode, SkillTree, WorldLocation,
} from './types';

const yamlFiles = import.meta.glob('/cases/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const dataFiles = import.meta.glob('/cases/*/data/*', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
// AI-generated art, picked up automatically when it lands in a case's art/ folder.
const artFiles = import.meta.glob('/cases/*/art/**/*.{png,webp,jpg}', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

function doc<T>(path: string): T | undefined {
  const raw = yamlFiles[path];
  return raw === undefined ? undefined : (parse(raw) as T);
}

function folderDocs<T extends { id: string }>(prefix: string): Record<string, T> {
  const out: Record<string, T> = {};
  for (const path of Object.keys(yamlFiles)) {
    if (path.startsWith(prefix) && !path.slice(prefix.length).includes('/')) {
      const d = doc<T>(path)!;
      out[d.id] = d;
    }
  }
  return out;
}

function loadCase(folder: string): CaseBundle {
  const base = `/cases/${folder}`;
  const meta = doc<CaseMeta>(`${base}/case.yaml`)!;
  const items = doc<{ items: ItemDef[] }>(`${base}/items.yaml`)?.items ?? [];
  const machines = doc<{ machines: MachineDef[] }>(`${base}/machines.yaml`)?.machines ?? [];
  const clues = doc<{ clues: ClueDef[] }>(`${base}/clue_manifest.yaml`)?.clues ?? [];
  const dataUrls: Record<string, string> = {};
  for (const [path, url] of Object.entries(dataFiles)) {
    if (path.startsWith(`${base}/data/`)) dataUrls[path.slice(`${base}/data/`.length)] = url;
  }
  const artUrls: Record<string, string> = {};
  for (const [path, url] of Object.entries(artFiles)) {
    if (path.startsWith(`${base}/art/`)) artUrls[path.slice(`${base}/art/`.length).replace(/\.[^.]+$/, '')] = url;
  }
  return {
    meta,
    artUrls,
    scenes: folderDocs<SceneDef>(`${base}/scenes/`),
    dialogues: folderDocs<DialogueDef>(`${base}/dialogue/`),
    cutscenes: folderDocs<CutsceneDef>(`${base}/cutscenes/`),
    items: Object.fromEntries(items.map((i) => [i.id, i])),
    machines: Object.fromEntries(machines.map((m) => [m.host, m])),
    objectives: doc<{ objectives: ObjectiveDef[] }>(`${base}/objectives.yaml`)?.objectives ?? [],
    clues: Object.fromEntries(clues.map((c) => [c.id, c])),
    hints: doc<{ hints: Record<string, HintDef> }>(`${base}/hints.yaml`)?.hints ?? {},
    dataUrls,
  };
}

export const CASES: CaseBundle[] = Object.keys(yamlFiles)
  .filter((p) => /^\/cases\/case-[^/]+\/case\.yaml$/.test(p))
  .map((p) => loadCase(p.split('/')[2]))
  .sort((a, b) => a.meta.number - b.meta.number);

export const WORLD = doc<{ city: string; locations: WorldLocation[]; districts: { id: string; name: string }[] }>(
  '/cases/_world/locations.yaml',
)!;
export const CAST = doc<{ cast: Record<string, CastMember> }>('/cases/_world/cast.yaml')!.cast;

export function getCase(id: string): CaseBundle {
  const c = CASES.find((x) => x.meta.id === id);
  if (!c) throw new Error(`Unknown case ${id}`);
  return c;
}

export const SKILLS = doc<{ trees: SkillTree[]; nodes: SkillNode[] }>('/cases/_world/skills.yaml')!;
