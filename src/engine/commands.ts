// Terminal command events and how command_run objectives match them. Pure, so it's unit-tested.

/** What a terminal command did, reported after it ran. */
export interface CommandEvent {
  line: string;
  cmd: string;
  /** deck path it resolved to (e.g. notes/welcome.txt), or host / host:file when remote */
  path?: string;
  ok: boolean;
}

/** A command_run check passes when the command worked and did what the objective asks. */
export function commandMatches(check: { pattern?: string; command?: string; path?: string }, e: CommandEvent): boolean {
  if (!e.ok) return false;
  if (check.command && check.command !== e.cmd) return false;
  if (check.path !== undefined && check.path !== e.path) return false;
  if (check.pattern && !new RegExp(check.pattern).test(e.line)) return false;
  return Boolean(check.command || check.pattern);
}
