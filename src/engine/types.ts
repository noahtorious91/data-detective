// Shapes of the case YAML files. See docs/CASE_FORMAT.md.

export type Condition =
  | { has_item: string }
  | { objective_done: string }
  | { flag_set: string }
  | { choice_made: string }
  | { favours_at_least: number }
  | { not: Condition };

export type Effect =
  | { give_item: string }
  | { remove_item: string }
  | { set_flag: string }
  | { unlock_location: string }
  | { unlock_machine: string }
  | { add_favour: number }
  | { play_cutscene: string }
  | { start_objective: string }
  | { add_clue_to_board: string }
  | { play_dialogue: string | { id: string; node: string } }
  | { say: string }
  | { add_note: { path: string; content: string } }
  | { complete_case: boolean }
  | { stage: StageDirection };

/** One entry in a hotspot verb list. The first entry whose `when` holds runs. */
export interface Action {
  when?: Condition[];
  say?: string;
  effects?: Effect[];
}

export type Verb = 'look' | 'talk' | 'use' | 'pickup';

export interface Hotspot {
  id: string;
  name: string;
  kind: 'object' | 'npc' | 'exit';
  x: number;
  y: number;
  w: number;
  h: number;
  target?: string;
  rig?: string;
  /** procedural prop drawing (see src/scene/props.ts), or art/props/<prop>.png */
  prop?: string;
  label?: string;
  look?: Action[];
  talk?: Action[];
  use?: Action[];
  pickup?: Action[];
  use_item?: Record<string, Action[]>;
  when_blocked?: Action[];
}

export interface SceneDef {
  id: string;
  name: string;
  location: string;
  width: number;
  palette: { sky: string; far: string; mid: string; floor: string; accent: string };
  walkable: { x_min: number; x_max: number; y_min: number; y_max: number };
  spawn: { x: number; y: number };
  machines?: string[];
  on_enter?: Action[];
  hotspots: Hotspot[];
  /** street | interior | station | waterfront */
  template?: 'street' | 'interior' | 'station' | 'waterfront';
  /** scenery that can't be clicked */
  decor?: Decor[];
  /** one-line art brief used by tools/art/prompts.py */
  art_brief?: string;
  /** interior wall material (src/scene/backdrops.ts); default plaster */
  wall?: 'plaster' | 'brick' | 'block' | 'wood' | 'tile';
  /** interior floor: boards (default), tiles or concrete */
  floor?: 'boards' | 'tiles' | 'concrete';
  /** ceiling light fittings; default from the wall (tile: tube, block: cage, else pendant) */
  fixture?: 'pendant' | 'tube' | 'cage';
  /** lamp colour, ambient shadow colour and the colour of light through the windows */
  lamp?: string;
  ambient?: string;
  window_light?: string;
  /** extra lights on top of the ones the scene works out for itself (src/scene/lighting.ts) */
  /** x positions where water drips from the ceiling into a puddle (src/scene/ambient.ts) */
  drips?: number[];
  lights?: { x: number; y: number; kind?: 'glow' | 'neon' | 'pendant' | 'tube' | 'cage' | 'flood'; color?: string; radius?: number; strength?: number; flicker?: boolean }[];
}

export interface Decor {
  prop: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
  /** draw in front of characters */
  front?: boolean;
  /** give it a name and a line to make it examinable (Look) */
  name?: string;
  look?: string;
}

export interface DialogueNode {
  speaker: string;
  line: string;
  next?: string;
  effects?: Effect[];
  choices?: { text: string; next?: string; when?: Condition[]; effects?: Effect[]; id?: string }[];
}

export interface DialogueDef {
  id: string;
  speaker: string;
  entries: { when?: Condition[]; node: string }[];
  nodes: Record<string, DialogueNode>;
}

/** Stage directions: move characters and the camera inside the live scene. */
export interface StageDirection {
  enter?: { actor: string; from: number; to: number };
  walk?: { actor: string; to: number };
  exit?: { actor: string; to: number };
  face?: { actor: string; dir: 'left' | 'right' };
  camera?: number | null; // world x to centre on; null hands the camera back to the player
}

export interface CutsceneShot extends StageDirection {
  narration?: string;
  speaker?: string;
  line?: string;
  /** seconds to hold a shot with no text before moving on (defaults to its walks' length) */
  wait?: number;
}

export interface CutsceneDef {
  id: string;
  shots: CutsceneShot[];
  on_end?: Effect[];
}

export interface ItemDef {
  id: string;
  name: string;
  icon: string;
  description: string;
}

export interface MachineFile {
  path: string;
  data?: string;
  content?: string;
}

export interface MachineDef {
  host: string;
  scene: string;
  when?: Condition[];
  passcode?: string;
  banner?: string;
  files: MachineFile[];
}

export type Check =
  | {
      type: 'command_run';
      /** the command name (ls, cd, cat, ...) */
      command?: string;
      /** the deck path it must resolve to, e.g. notes/welcome.txt ('' is home) */
      path?: string;
      /** optional regex on the typed line */
      pattern?: string;
    }
  | { type: 'file_exists'; paths: string[] }
  | {
      type: 'result_match';
      solution: string;
      key_columns?: string[];
      ordered?: boolean;
      first_row_only?: boolean;
      row_count?: number;
      requires_columns?: string[];
    }
  | {
      type: 'deduction';
      questions: { prompt: string; options: string[]; answer: string }[];
      wrong_line?: string;
    };

export interface ObjectiveDef {
  id: string;
  title: string;
  prompt: string;
  skill?: string;
  optional?: boolean;
  /** map location the lead points to */
  where?: string;
  /** skill-tree node ids learned by finishing this objective */
  teaches?: string[];
  check: Check;
  rewards?: Effect[];
}

export interface ClueDef {
  id: string;
  title: string;
  text: string;
  /** the evidence row, shown in monospace on the card */
  snippet?: string;
  /** clues this one leads to; the board draws a string between them */
  connects?: string[];
  /** objective, dialogue or hotspot that reveals it */
  revealed_by?: string;
}

export interface HintDef {
  nudge: string;
  concept: string;
  tip: string;
  solution: string;
}

export interface CaseMeta {
  id: string;
  number: number;
  title: string;
  tier: string;
  status: 'playable' | 'planned';
  skills?: string[];
  skills_summary?: string;
  summary?: string;
  prerequisites?: string[];
  unlocks?: string[];
  intro_cutscene?: string;
  outro_cutscene?: string;
  starting_scene?: string;
  starting_favours?: number;
  locations?: { id: string; scene: string; unlocked?: boolean }[];
  deck_files?: { path: string; content: string }[];
}

export interface CaseBundle {
  meta: CaseMeta;
  scenes: Record<string, SceneDef>;
  dialogues: Record<string, DialogueDef>;
  cutscenes: Record<string, CutsceneDef>;
  items: Record<string, ItemDef>;
  machines: Record<string, MachineDef>;
  objectives: ObjectiveDef[];
  clues: Record<string, ClueDef>;
  hints: Record<string, HintDef>;
  /** data file name -> served asset URL */
  dataUrls: Record<string, string>;
  /** 'backgrounds/<scene>/<layer>' or 'props/<prop>' -> served image URL */
  artUrls: Record<string, string>;
  /** joints for the generated figures, by character (art/characters/<id>/rig.yaml) */
  figureRigs: Record<string, FigureRig>;
}

export interface District {
  id: string;
  name: string;
  /** polygon on the 0-100 map grid */
  shape?: [number, number][];
  underground?: boolean;
}

export interface WorldLocation {
  id: string;
  name: string;
  district: string;
  x: number;
  y: number;
}

export interface CastMember {
  name: string;
  color: string;
}

export type TreeId = 'cli' | 'sql' | 'python' | 'dbt' | 'modeling';

export interface SkillTree {
  id: TreeId;
  name: string;
  icon: string;
  blurb: string;
}

export interface SkillExample {
  title: string;
  code: string;
  explain?: string;
  /** SQL the validator runs against the chapter's data */
  run?: boolean;
  /** where the "Try it" button sends the code */
  try?: 'terminal' | 'sql';
}

export interface SkillNode {
  id: string;
  tree: TreeId;
  /** chapter (case number) that teaches it */
  case: number;
  name: string;
  keywords?: string[];
  requires?: string[];
  summary: string;
  tutorial: {
    intro: string;
    syntax?: string;
    examples: SkillExample[];
    pitfall?: string;
  };
}

/** Joint positions on a character's generated figure, in image pixels (src/scene/figure.ts). */
export interface FigureRig {
  kind: 'biped' | 'rigid';
  neck?: [number, number];
  hip?: [number, number];
  knee?: number;
  hem?: number; // below this the legs come apart (a coat's hem, or the crotch)
  feet?: [number, number];
  arms?: { shoulder: [number, number]; hand: [number, number]; width: number }[];
}
