// Game store: saved progress plus transient UI state, and the effect interpreter that
// turns the shared YAML vocabulary (conditions + effects) into state changes.
import { create } from 'zustand';
import { getCase } from './content';
import { resultMatches, type ResultSet } from './grader';
import { activeObjectives, allHold, grade, newProgress, pickAction, type CaseProgress, type DeckFile } from './progress';
import { emptySave, writeAutosave, type SaveData } from './save';
import type { Action, CaseBundle, Effect, Hotspot, ObjectiveDef, StageDirection, Verb } from './types';
import { dropAllTables, loadCsvTable, runSql } from '../exec/duckdb';
import { play } from '../audio/sound';
import { commandMatches, type CommandEvent } from './commands';
export type { CommandEvent };
import { useSettings } from './settings';

export interface Caption {
  speaker?: string; // cast id; omitted = Juno's inner voice
  label?: string;
  text: string;
}

export type Screen = 'select' | 'game' | 'complete';



/** A character placed by a cutscene or effect, walking toward `target`. */
export interface StageActor {
  x: number;
  target: number;
  face: 1 | -1;
  leaving: boolean;
}
export interface Stage {
  actors: Record<string, StageActor>;
  camera: number | null;
}
export const STAGE_WALK_SPEED = 320; // px per second, shared with the scene renderer

export type ToastKind = 'objective' | 'item' | 'clue' | 'location' | 'favour' | 'info';
export interface Toast {
  id: number;
  kind: ToastKind;
  text: string;
  count: number;
}

const MAX_TOASTS = 3;
const TOAST_MS = 3200;
const GROUPED: Partial<Record<ToastKind, (n: number) => string>> = {
  clue: (n) => `${n} clues pinned to the board`,
  item: (n) => `${n} new items in your pockets`,
  objective: (n) => `${n} objectives complete`,
};

interface UiState {
  screen: Screen;
  dialogue: { id: string; node: string } | null;
  cutscene: { id: string; index: number } | null;
  stage: Stage;
  travelFrom: string | null;
  captions: Caption[];
  toasts: Toast[];
  deckOpen: boolean;
  deckTab: 'terminal' | 'sql';
  selectedItem: string | null;
  boardOpen: boolean;
  travelling: string | null;
  lastActivity: number;
  workbenchSql: string;
  settingsOpen: boolean;
  /** open tutorial page (skill node id), or 'trees' for the full skill-tree browser */
  tutorial: string | null;
}

interface Store extends UiState {
  save: SaveData;
  caseBundle: () => CaseBundle | null;
  progress: () => CaseProgress | null;

  hydrate(save: SaveData): Promise<void>;
  startCase(id: string, fresh?: boolean): Promise<void>;
  quitToSelect(): void;

  run(effects: Effect[] | undefined): void;
  say(text: string, speaker?: string, label?: string): void;
  dismissCaption(): void;
  toast(text: string, kind?: ToastKind): void;

  enterScene(sceneId: string): void;
  goToMap(): void;
  travelTo(locationId: string): void;
  setPlayerX(x: number): void;
  interact(h: Hotspot, verb: Verb): void;
  useSelectedItemOn(h: Hotspot): void;
  selectItem(id: string | null): void;

  openDialogue(id: string, node?: string): void;
  chooseOption(index: number): void;
  advanceDialogue(): void;
  advanceCutscene(): void;
  direct(d: StageDirection): number;
  actorArrived(id: string): void;

  setDeck(open: boolean, tab?: UiState['deckTab']): void;
  setBoard(open: boolean): void;
  setWorkbenchSql(sql: string): void;
  setSettingsOpen(open: boolean): void;
  openTutorial(id: string | null): void;
  touch(): void;

  addFile(file: DeckFile): Promise<void>;
  setCwd(cwd: string): void;
  notifyCommand(e: CommandEvent): void;
  notifyQuery(result: ResultSet): Promise<string[]>;
  submitDeduction(answers: string[]): boolean;
  hint(): string;
}

let toastId = 0;
const toastTimers = new Map<number, ReturnType<typeof setTimeout>>();
const expectedCache = new Map<string, ResultSet>();
/** The last query result, so an objective that starts later can count a query already run. */
let lastResult: ResultSet | null = null;

function clone<T>(x: T): T {
  return structuredClone(x);
}

export const useGame = create<Store>((set, get) => {
  /** Apply a change to the current case's progress immutably. */
  const mutate = (fn: (p: CaseProgress) => void) => {
    const cur = get().save.current;
    if (!cur) return;
    const next = clone(cur);
    fn(next);
    set({ save: { ...get().save, current: next } });
  };

  const objective = (id: string): ObjectiveDef | undefined => get().caseBundle()?.objectives.find((o) => o.id === id);

  const complete = (o: ObjectiveDef) => {
    const p = get().progress();
    if (!p || p.done.includes(o.id)) return;
    mutate((p) => p.done.push(o.id));
    get().toast(`Objective complete: ${o.title}`, 'objective');
    play('success');
    get().run(o.rewards);
  };

  const checkFiles = () => {
    const c = get().caseBundle();
    const p = get().progress();
    if (!c || !p) return;
    for (const o of activeObjectives(c, p)) {
      if (o.check.type === 'file_exists' && o.check.paths.every((path) => p.files.some((f) => f.path === path))) complete(o);
    }
  };

  /** When an objective starts, count what the player has already done. */
  const recheck = (o: ObjectiveDef) => {
    const p = get().progress();
    if (!p || p.done.includes(o.id)) return;
    const ch = o.check;
    if (ch.type === 'command_run' && ch.command === 'cd' && ch.path !== undefined && p.cwd === ch.path) complete(o);
    if (ch.type === 'result_match' && lastResult) {
      const result = lastResult;
      void runSql(ch.solution)
        .then((expected) => {
          expectedCache.set(o.id, expected);
          if (resultMatches(ch, result, expected)) complete(o);
        })
        .catch(() => {});
    }
  };

  const runAction = (a: Action | undefined, fallback: string) => {
    if (!a) return get().say(fallback);
    if (a.say) get().say(a.say);
    get().run(a.effects);
  };

  const completeCase = () => {
    const c = get().caseBundle();
    const p = get().progress();
    if (!c || !p) return;
    mutate((p) => {
      p.completed = true;
    });
    const s = get().save;
    set({
      save: {
        ...s,
        completedCases: [...new Set([...s.completedCases, c.meta.id])],
        grades: { ...s.grades, [c.meta.id]: grade(c, p) },
      },
      screen: 'complete',
    });
  };

  /** Run a shot's stage directions; shots with no text move on by themselves. */
  const enterShot = (id: string, index: number) => {
    const shot = get().caseBundle()?.cutscenes[id]?.shots[index];
    if (!shot) return;
    const ms = get().direct(shot);
    if (!shot.line && !shot.narration) {
      const hold = shot.wait !== undefined ? shot.wait * 1000 : ms + 150;
      setTimeout(() => {
        const cs = get().cutscene;
        if (cs && cs.id === id && cs.index === index) get().advanceCutscene();
      }, hold);
    }
  };

  return {
    screen: 'select',
    dialogue: null,
    cutscene: null,
    stage: { actors: {}, camera: null },
    travelFrom: null,
    captions: [],
    toasts: [],
    deckOpen: false,
    deckTab: 'terminal',
    selectedItem: null,
    boardOpen: false,
    travelling: null,
    lastActivity: Date.now(),
    workbenchSql: 'SELECT * FROM deliveries LIMIT 10;',
    settingsOpen: false,
    tutorial: null,
    save: emptySave(),

    caseBundle: () => {
      const id = get().save.current?.caseId;
      return id ? getCase(id) : null;
    },
    progress: () => get().save.current,

    async hydrate(save) {
      set({ save });
    },

    async startCase(id, fresh = false) {
      const c = getCase(id);
      const existing = get().save.current;
      const progress = !fresh && existing?.caseId === id && !existing.completed ? existing : newProgress(c);
      await dropAllTables();
      expectedCache.clear();
      set({
        save: { ...get().save, current: progress },
        screen: 'game',
        dialogue: null,
        cutscene: null,
        captions: [],
        deckOpen: false,
        boardOpen: false,
        selectedItem: null,
      });
      // Reload every CSV already on the deck (resumed saves). Loads are queued synchronously,
      // and queries wait for the queue, so nothing can run against a half-loaded deck.
      for (const f of progress.files) {
        if (f.data && f.path.startsWith('data/') && c.dataUrls[f.data]) void loadCsvTable(f.data, c.dataUrls[f.data]);
      }
      if (progress.sceneId) get().enterScene(progress.sceneId);
    },

    quitToSelect() {
      set({ screen: 'select', dialogue: null, cutscene: null, captions: [], deckOpen: false, boardOpen: false });
    },

    run(effects) {
      for (const e of effects ?? []) {
        const [name, val] = Object.entries(e)[0] as [string, any];
        switch (name) {
          case 'give_item':
            mutate((p) => void (!p.items.includes(val) && p.items.push(val)));
            get().toast(`Got: ${get().caseBundle()?.items[val]?.name ?? val}`, 'item');
            play('item');
            break;
          case 'remove_item':
            mutate((p) => void (p.items = p.items.filter((i) => i !== val)));
            if (get().selectedItem === val) set({ selectedItem: null });
            break;
          case 'set_flag':
            mutate((p) => void (!p.flags.includes(val) && p.flags.push(val)));
            break;
          case 'unlock_location':
            mutate((p) => void (!p.unlockedLocations.includes(val) && p.unlockedLocations.push(val)));
            get().toast('New location on the map', 'location');
            break;
          case 'unlock_machine':
            mutate((p) => void p.flags.push(`machine:${val}`));
            break;
          case 'add_favour':
            mutate((p) => void (p.favours = Math.max(0, p.favours + Number(val))));
            get().toast(Number(val) > 0 ? `Favour earned (+${val})` : `Favour spent (${val})`, 'favour');
            break;
          case 'play_cutscene':
            set({ cutscene: { id: val, index: 0 }, dialogue: null });
            enterShot(val, 0);
            break;
          case 'stage':
            get().direct(val);
            break;
          case 'start_objective': {
            const o = objective(val);
            if (!o) break;
            mutate((p) => void (!p.started.includes(val) && p.started.push(val)));
            checkFiles();
            recheck(o);
            break;
          }
          case 'add_clue_to_board':
            if (!get().progress()?.clues.includes(val)) {
              mutate((p) => void p.clues.push(val));
              get().toast(`Clue pinned: ${get().caseBundle()?.clues[val]?.title ?? val}`, 'clue');
              play('clue');
            }
            break;
          case 'play_dialogue':
            typeof val === 'string' ? get().openDialogue(val) : get().openDialogue(val.id, val.node);
            break;
          case 'say':
            get().say(val);
            break;
          case 'add_note':
            void get().addFile({ path: val.path, content: val.content });
            break;
          case 'complete_case':
            completeCase();
            break;
          default:
            console.warn('Unknown effect', e);
        }
      }
    },

    say(text, speaker, label) {
      set({ captions: [...get().captions, { text, speaker, label }] });
    },
    dismissCaption() {
      set({ captions: get().captions.slice(1) });
    },
    toast(text, kind = 'info') {
      // Same-kind toasts that arrive together merge into one ("3 clues pinned"), and at most
      // three show at once, so a burst never covers the screen.
      const list = get().toasts;
      const same = GROUPED[kind] ? list.find((t) => t.kind === kind) : undefined;
      let id: number;
      if (same) {
        id = same.id;
        const count = same.count + 1;
        set({ toasts: list.map((t) => (t.id === id ? { ...t, count, text: GROUPED[kind]!(count) } : t)) });
      } else {
        id = ++toastId;
        set({ toasts: [...list, { id, kind, text, count: 1 }].slice(-MAX_TOASTS) });
      }
      clearTimeout(toastTimers.get(id));
      toastTimers.set(id, setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), TOAST_MS));
    },

    enterScene(sceneId) {
      const c = get().caseBundle();
      const scene = c?.scenes[sceneId];
      if (!c || !scene) return;
      set({ dialogue: null, stage: { actors: {}, camera: null } });
      mutate((p) => {
        if (p.sceneId !== sceneId) p.playerX = null;
        p.sceneId = sceneId;
        if (!p.visitedLocations.includes(scene.location)) p.visitedLocations.push(scene.location);
      });
      const onEnter = pickAction(scene.on_enter, get().progress()!);
      if (onEnter) runAction(onEnter, '');
    },

    goToMap() {
      const from = get().caseBundle()?.scenes[get().progress()?.sceneId ?? '']?.location ?? null;
      set({ dialogue: null, travelFrom: from });
      mutate((p) => {
        p.sceneId = null;
        p.playerX = null;
      });
    },

    travelTo(locationId) {
      const c = get().caseBundle();
      const loc = c?.meta.locations?.find((l) => l.id === locationId);
      if (!loc) return;
      set({ travelling: locationId, dialogue: null });
      play('travel');
      setTimeout(
        () => {
          set({ travelling: null });
          get().enterScene(loc.scene);
        },
        useSettings.getState().reducedMotion ? 300 : 1500,
      );
    },

    setPlayerX(x) {
      const cur = get().save.current;
      if (cur) set({ save: { ...get().save, current: { ...cur, playerX: x } } });
    },

    interact(h, verb) {
      const p = get().progress()!;
      get().touch();
      if (h.kind === 'exit' && verb === 'use') {
        const blocked = pickAction(h.when_blocked, p);
        if (blocked) return runAction(blocked, "Can't go that way yet.");
        if (h.target === 'map') get().goToMap();
        else if (h.target) get().enterScene(h.target);
        return;
      }
      const fallback: Record<Verb, string> = {
        look: `It's ${h.name.toLowerCase()}. Nothing more to say.`,
        talk: h.kind === 'npc' ? '"..."' : "It doesn't talk back. Most things don't.",
        use: "I can't use that.",
        pickup: h.kind === 'npc' ? 'Not without a very different kind of case.' : "I can't take that.",
      };
      runAction(pickAction(h[verb], p), fallback[verb]);
    },

    useSelectedItemOn(h) {
      const item = get().selectedItem;
      if (!item) return;
      set({ selectedItem: null });
      const actions = h.use_item?.[item];
      runAction(pickAction(actions, get().progress()!), "That doesn't work on that.");
    },

    selectItem(id) {
      set({ selectedItem: id });
    },

    openDialogue(id, node) {
      const c = get().caseBundle();
      const d = c?.dialogues[id];
      if (!d) return;
      const p = get().progress()!;
      const start = node ?? d.entries.find((e) => allHold(e.when, p))?.node;
      if (!start) return;
      set({ dialogue: { id, node: start } });
      get().run(d.nodes[start].effects);
    },

    chooseOption(index) {
      const dlg = get().dialogue;
      const c = get().caseBundle();
      if (!dlg || !c) return;
      const node = c.dialogues[dlg.id].nodes[dlg.node];
      const p = get().progress()!;
      const choice = (node.choices ?? []).filter((ch) => allHold(ch.when, p))[index];
      if (!choice) return;
      if (choice.id) get().run([{ set_flag: `choice:${choice.id}` }]);
      get().run(choice.effects);
      if (get().dialogue !== dlg) return; // an effect replaced the dialogue
      if (choice.next) {
        set({ dialogue: { id: dlg.id, node: choice.next } });
        get().run(c.dialogues[dlg.id].nodes[choice.next].effects);
      } else set({ dialogue: null });
    },

    advanceDialogue() {
      const dlg = get().dialogue;
      const c = get().caseBundle();
      if (!dlg || !c) return;
      const node = c.dialogues[dlg.id].nodes[dlg.node];
      const p = get().progress()!;
      if ((node.choices ?? []).some((ch) => allHold(ch.when, p))) return; // must pick
      if (node.next) {
        set({ dialogue: { id: dlg.id, node: node.next } });
        get().run(c.dialogues[dlg.id].nodes[node.next].effects);
      } else set({ dialogue: null });
    },

    advanceCutscene() {
      const cs = get().cutscene;
      const c = get().caseBundle();
      if (!cs || !c) return;
      const def = c.cutscenes[cs.id];
      if (cs.index + 1 < def.shots.length) {
        set({ cutscene: { ...cs, index: cs.index + 1 } });
        enterShot(cs.id, cs.index + 1);
        return;
      }
      set({ cutscene: null, stage: { ...get().stage, camera: null } });
      mutate((p) => void (!p.cutscenesSeen.includes(cs.id) && p.cutscenesSeen.push(cs.id)));
      get().run(def.on_end);
    },

    direct(d) {
      const actors = { ...get().stage.actors };
      let camera = get().stage.camera;
      let longest = 0;
      const walk = (id: string, to: number, leaving: boolean, from?: number) => {
        const a = actors[id] ?? { x: from ?? to, target: to, face: 1, leaving: false };
        const x = from ?? a.x;
        actors[id] = { x, target: to, face: to >= x ? 1 : -1, leaving };
        longest = Math.max(longest, (Math.abs(to - x) / STAGE_WALK_SPEED) * 1000);
      };
      if (d.enter) walk(d.enter.actor, d.enter.to, false, d.enter.from);
      if (d.walk) walk(d.walk.actor, d.walk.to, false);
      if (d.exit) walk(d.exit.actor, d.exit.to, true);
      if (d.face && actors[d.face.actor]) actors[d.face.actor] = { ...actors[d.face.actor], face: d.face.dir === 'left' ? -1 : 1 };
      if (d.camera !== undefined) camera = d.camera;
      set({ stage: { actors, camera } });
      return longest;
    },

    actorArrived(id) {
      const a = get().stage.actors[id];
      if (!a) return;
      const actors = { ...get().stage.actors };
      if (a.leaving) delete actors[id];
      else actors[id] = { ...a, x: a.target };
      set({ stage: { ...get().stage, actors } });
    },

    setDeck(open, tab) {
      const p = get().progress();
      if (open && !p?.flags.includes('has_deck')) {
        get().say("My deck's on the desk. I should pick it up first.");
        return;
      }
      if (open !== get().deckOpen) play(open ? 'open' : 'close');
      set({ deckOpen: open, ...(tab ? { deckTab: tab } : {}) });
    },
    setBoard(open) {
      set({ boardOpen: open });
    },
    setWorkbenchSql(sql) {
      set({ workbenchSql: sql });
    },
    setSettingsOpen(open) {
      set({ settingsOpen: open });
    },
    openTutorial(id) {
      set({ tutorial: id });
    },
    touch() {
      set({ lastActivity: Date.now() });
    },

    async addFile(file) {
      const c = get().caseBundle();
      mutate((p) => {
        p.files = p.files.filter((f) => f.path !== file.path);
        p.files.push(file);
      });
      if (c && file.data && file.path.startsWith('data/') && c.dataUrls[file.data]) {
        await loadCsvTable(file.data, c.dataUrls[file.data]);
      }
      checkFiles();
    },

    setCwd(cwd) {
      mutate((p) => void (p.cwd = cwd));
    },

    notifyCommand(e) {
      const c = get().caseBundle();
      const p = get().progress();
      if (!c || !p) return;
      get().touch();
      for (const o of activeObjectives(c, p)) {
        if (o.check.type === 'command_run' && commandMatches(o.check, e)) complete(o);
      }
    },

    async notifyQuery(result) {
      const c = get().caseBundle();
      const p = get().progress();
      if (!c || !p) return [];
      get().touch();
      lastResult = result;
      const passed: string[] = [];
      for (const o of activeObjectives(c, p)) {
        if (o.check.type !== 'result_match') continue;
        try {
          let expected = expectedCache.get(o.id);
          if (!expected) {
            expected = await runSql(o.check.solution);
            expectedCache.set(o.id, expected);
          }
          if (resultMatches(o.check, result, expected)) {
            complete(o);
            passed.push(o.title);
          }
        } catch {
          // The solution's tables aren't on the deck yet; this objective can't be graded now.
        }
      }
      return passed;
    },

    submitDeduction(answers) {
      const c = get().caseBundle();
      const p = get().progress();
      if (!c || !p) return false;
      const o = activeObjectives(c, p).find((x) => x.check.type === 'deduction');
      if (!o || o.check.type !== 'deduction') return false;
      const ok = o.check.questions.every((q, i) => q.answer === answers[i]);
      if (ok) {
        set({ boardOpen: false });
        complete(o);
      } else {
        play('error');
        get().say(o.check.wrong_line ?? "That doesn't fit. Look again.");
      }
      return ok;
    },

    hint() {
      const c = get().caseBundle();
      const p = get().progress();
      if (!c || !p) return 'No case open.';
      const active = activeObjectives(c, p);
      const o = active.find((x) => !x.optional) ?? active[0];
      if (!o) return "Nothing open right now. Look around, talk to people, check the map.";
      const h = c.hints[o.id];
      const tier = p.hintTiers[o.id] ?? 0;
      if (!h) {
        get().say(o.prompt);
        return o.prompt;
      }
      const tiers: { text: string; cost: number; label: string; speaker?: string }[] = [
        { text: h.nudge, cost: 0, label: 'Nudge' },
        { text: h.concept, cost: 0, label: 'Concept' },
        { text: h.tip, cost: 1, label: "Tully's tip", speaker: 'tully' },
        { text: h.solution, cost: 2, label: 'Solution', speaker: 'tully' },
      ];
      const t = tiers[Math.min(tier, 3)];
      if (tier <= 3 && t.cost > p.favours) {
        const msg = `${t.label} costs ${t.cost} favour${t.cost > 1 ? 's' : ''}. I have ${p.favours}. Side jobs earn favours.`;
        get().say(msg);
        return msg;
      }
      if (tier <= 3) {
        mutate((p) => {
          p.hintTiers[o.id] = tier + 1;
          p.favours -= t.cost;
          if (tier === 2) p.tipsUsed++;
          if (tier === 3) p.solutionsUsed++;
        });
      }
      get().say(t.text, t.speaker, t.label);
      return `[${t.label}] ${t.text}`;
    },
  };
});

// Autosave whenever saved state changes (debounced).
let saveTimer: ReturnType<typeof setTimeout> | undefined;
useGame.subscribe((s, prev) => {
  if (s.save === prev.save) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void writeAutosave(s.save), 500);
});
