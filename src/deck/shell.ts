// The cyberdeck shell: an emulated filesystem, nearby machines and a SQL session.
import { useGame } from '../engine/store';
import { allHold } from '../engine/progress';
import type { MachineDef } from '../engine/types';
import { friendlyError, loadedTables, runSql } from '../exec/duckdb';
import { asciiTable, C } from './format';
import { displayPath, findFile, isDir, listDir, resolvePath } from './fs';

const HELP = `${C.cyan}DECK OS commands${C.reset}
  ${C.bold}ls${C.reset} [dir]        list files            ${C.bold}cd${C.reset} <dir>      change folder
  ${C.bold}cat${C.reset} <file>      print a file          ${C.bold}head${C.reset} <file>   first 10 lines
  ${C.bold}pwd${C.reset}             where am I            ${C.bold}clear${C.reset}         clear the screen
  ${C.bold}scan${C.reset}            machines nearby       ${C.bold}connect${C.reset} <host> open a remote shell
  ${C.bold}download${C.reset} <file> copy a remote file    ${C.bold}exit${C.reset}          back to the deck
  ${C.bold}sql${C.reset} [query]     run SQL, or open the workbench with no query
  ${C.bold}tables${C.reset}          SQL tables on the deck ${C.bold}inv${C.reset}           inventory
  ${C.bold}hint${C.reset}            ask for help (tiers 3 and 4 cost favours)`;

const COMMANDS = ['help', 'ls', 'cd', 'cat', 'head', 'pwd', 'clear', 'scan', 'connect', 'download', 'exit', 'sql', 'tables', 'inv', 'hint', 'whoami'];

const textCache = new Map<string, string>();
async function fetchText(url: string): Promise<string> {
  if (!textCache.has(url)) textCache.set(url, await (await fetch(url)).text());
  return textCache.get(url)!;
}

export class Shell {
  connected: MachineDef | null = null;
  awaitingPasscode: MachineDef | null = null;

  get store() {
    return useGame.getState();
  }

  prompt(): string {
    if (this.awaitingPasscode) return 'passcode: ';
    if (this.connected) return `${C.magenta}juno@${this.connected.host}${C.reset}:/$ `;
    const p = this.store.progress();
    return `${C.cyan}juno@deck${C.reset}:${displayPath(p?.cwd ?? '')}$ `;
  }

  /** Whether the next line should be masked (passcodes). */
  get masked() {
    return this.awaitingPasscode !== null;
  }

  private nearby(): MachineDef[] {
    const c = this.store.caseBundle();
    const p = this.store.progress();
    if (!c || !p) return [];
    return Object.values(c.machines).filter(
      (m) => (m.scene === '*' || m.scene === p.sceneId) && (allHold(m.when, p) || p.flags.includes(`machine:${m.host}`)),
    );
  }

  /**
   * Tab completion: commands first, then file names, folders, hosts or remote files depending
   * on the command. Returns the completed line and, when ambiguous, the candidates.
   */
  complete(line: string): { line: string; options: string[] } {
    if (this.awaitingPasscode) return { line, options: [] };
    const p = this.store.progress();
    const parts = line.split(' ');
    const word = parts[parts.length - 1];
    let pool: string[] = [];
    if (parts.length === 1) pool = COMMANDS;
    else {
      const cmd = parts[0];
      if (cmd === 'connect') pool = this.nearby().map((m) => m.host);
      else if (cmd === 'download' || (this.connected && (cmd === 'cat' || cmd === 'head'))) pool = this.connected?.files.map((f) => f.path) ?? [];
      else if (['cat', 'head', 'cd', 'ls'].includes(cmd) && p) {
        const slash = word.lastIndexOf('/');
        const dirPart = slash >= 0 ? word.slice(0, slash + 1) : '';
        const dir = resolvePath(p.cwd, dirPart || '.');
        if (dir !== null) {
          pool = listDir(p.files, dir)
            .filter((e) => cmd !== 'cd' || e.dir)
            .map((e) => dirPart + e.name + (e.dir ? '/' : ''));
        }
      }
    }
    const matches = pool.filter((x) => x.startsWith(word));
    if (!matches.length) return { line, options: [] };
    let common = matches[0];
    for (const m of matches) while (!m.startsWith(common)) common = common.slice(0, -1);
    const done = matches.length === 1 && !common.endsWith('/') ? common + ' ' : common;
    return { line: [...parts.slice(0, -1), done].join(' '), options: matches.length > 1 ? matches : [] };
  }

  /** Execute one line; returns text to print (\r\n separated) or the special 'CLEAR'. */
  async exec(line: string): Promise<string> {
    const s = this.store;
    const c = s.caseBundle();
    const p = s.progress();
    if (!c || !p) return 'No case loaded.';
    s.touch();

    if (this.awaitingPasscode) {
      const m = this.awaitingPasscode;
      this.awaitingPasscode = null;
      if (line.trim() === m.passcode) {
        this.connected = m;
        s.notifyCommand({ line: `connect ${m.host}`, cmd: 'connect', path: m.host, ok: true });
        return `${C.green}ACCESS GRANTED${C.reset}\r\n${m.banner ?? ''}`;
      }
      return `${C.red}ACCESS DENIED.${C.reset} Somebody around here knows the code.`;
    }

    const trimmed = line.trim();
    if (!trimmed) return '';
    const [cmd, ...args] = trimmed.split(/\s+/);
    const rest = trimmed.slice(cmd.length).trim();

    // Objectives are checked only after a command has run, and only if it worked, against
    // what it resolved to (so `cat welcome.txt` from notes/ and `cat notes/welcome.txt`
    // from home both count, and a failed command never does).
    let ok = true;
    let path: string | undefined;
    const fail = (msg: string) => {
      ok = false;
      return msg;
    };
    const out = await (async (): Promise<string> => {
      switch (cmd) {
        case 'help':
          return HELP;
        case 'clear':
          return 'CLEAR';
        case 'whoami':
          return 'juno. rookie data detective. behind on rent.';
        case 'pwd':
          return this.connected ? '/' : `/home/juno${p.cwd ? '/' + p.cwd : ''}`;
        case 'ls': {
          if (this.connected) {
            path = `${this.connected.host}:/`;
            return this.connected.files.map((f) => f.path).join('  ');
          }
          const dir = resolvePath(p.cwd, args[0]);
          if (dir === null || !isDir(p.files, dir)) return fail(`ls: no such folder: ${args[0]}`);
          path = dir;
          const entries = listDir(p.files, dir);
          if (!entries.length) return C.dim + '(empty)' + C.reset;
          return entries.map((e) => (e.dir ? `${C.blue}${e.name}/${C.reset}` : e.name)).join('  ');
        }
        case 'cd': {
          if (this.connected) return fail("Remote shells here are flat. There's only /.");
          const dir = resolvePath(p.cwd, args[0]);
          if (dir === null) return fail("Can't leave the deck's home folder.");
          if (!isDir(p.files, dir)) return fail(`cd: no such folder: ${args[0]}`);
          s.setCwd(dir);
          path = dir;
          return '';
        }
        case 'cat':
        case 'head': {
          const nFlag = args.indexOf('-n');
          const n = nFlag >= 0 ? Number(args[nFlag + 1]) || 10 : 10;
          const name = args.find((a, i) => a !== '-n' && !(nFlag >= 0 && i === nFlag + 1));
          if (!name) return fail(`${cmd}: which file?`);
          let file: { path: string; content?: string; data?: string } | undefined;
          if (this.connected) {
            file = this.connected.files.find((f) => f.path === name);
            path = `${this.connected.host}:${name}`;
          } else {
            const resolved = resolvePath(p.cwd, name);
            file = resolved === null ? undefined : findFile(p.files, resolved);
            path = resolved ?? undefined;
          }
          if (!file) {
            const hint = !this.connected && p.files.some((f) => f.path.endsWith('/' + name)) ? ` (it's in another folder: try \`ls\` and \`cd\`)` : '';
            return fail(`${cmd}: ${name}: no such file here${hint}`);
          }
          const text = file.content ?? (file.data && c.dataUrls[file.data] ? await fetchText(c.dataUrls[file.data]) : '');
          const lines = text.replace(/\n$/, '').split('\n');
          const limit = cmd === 'head' ? n : 40;
          const shown = lines.slice(0, limit).join('\r\n');
          return lines.length > limit
            ? `${shown}\r\n${C.dim}... ${lines.length - limit} more lines${file.data ? '. This is a table: query it with sql.' : ''}${C.reset}`
            : shown;
        }
        case 'scan': {
          const found = this.nearby();
          if (!found.length) return 'Scanning... nothing in range.';
          return ['Scanning...', ...found.map((m) => `  ${C.magenta}${m.host}${C.reset}${m.passcode ? C.dim + '  (locked)' + C.reset : ''}`)].join('\r\n');
        }
        case 'connect': {
          if (this.connected) return fail(`Already connected to ${this.connected.host}. \`exit\` first.`);
          const m = this.nearby().find((x) => x.host === args[0]);
          if (!m) return fail(`connect: no machine called ${args[0] ?? '?'} in range. Try \`scan\`.`);
          if (m.passcode) {
            this.awaitingPasscode = m;
            ok = false; // not connected until the passcode is right
            return `${m.host} wants a maintenance passcode.`;
          }
          this.connected = m;
          path = m.host;
          return `${C.green}Connected.${C.reset}\r\n${m.banner ?? ''}`;
        }
        case 'exit':
          if (!this.connected) return fail('Already on the deck.');
          this.connected = null;
          return 'Back on the deck.';
        case 'download': {
          if (!this.connected) return fail('download: connect to a machine first.');
          const f = this.connected.files.find((x) => x.path === args[0]);
          if (!f) return fail(`download: ${args[0] ?? '?'}: no such file on ${this.connected.host}`);
          await s.addFile({ path: `data/${f.path}`, data: f.data, content: f.content });
          path = `data/${f.path}`;
          const table = f.data?.endsWith('.csv') ? ` Table ${C.cyan}${f.path.replace(/\.csv$/, '')}${C.reset} is ready for SQL.` : '';
          return `${C.green}Saved to ~/data/${f.path}.${C.reset}${table}`;
        }
        case 'tables': {
          const t = loadedTables();
          return t.length ? t.join('  ') : 'No tables yet. Download a CSV into ~/data.';
        }
        case 'inv': {
          if (!p.items.length) return 'Pockets: lint.';
          return p.items.map((i) => `• ${c.items[i]?.name ?? i}: ${c.items[i]?.description ?? ''}`).join('\r\n');
        }
        case 'hint':
          return `${C.amber}${s.hint()}${C.reset}`;
        case 'sql': {
          if (!rest) {
            s.setDeck(true, 'sql');
            return 'Opening the workbench...';
          }
          try {
            const result = await runSql(rest);
            await s.notifyQuery(result);
            return asciiTable(result);
          } catch (e) {
            return fail(`${C.red}${friendlyError(e)}${C.reset}`);
          }
        }
        default:
          if (/^(select|with)\b/i.test(trimmed)) return fail('Prefix queries with `sql`, e.g. sql SELECT * FROM deliveries LIMIT 5');
          return fail(`${cmd}: not a deck command. Type \`help\`.`);
      }
    })();
    s.notifyCommand({ line: trimmed, cmd, path, ok });
    return out;
  }
}
