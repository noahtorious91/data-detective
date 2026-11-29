import { useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { Shell } from './shell';
import { useGame } from '../engine/store';
import { C } from './format';

export const shell = new Shell();

/** Lets other UI (tutorial "Try it" buttons) type a command at the prompt, ready to run. */
export const terminalApi = { type: (_text: string) => {} };

export function DeckTerminal({ visible }: { visible: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);

  useEffect(() => {
    const term = new Terminal({
      fontFamily: '"JetBrains Mono", ui-monospace, monospace',
      fontSize: 14,
      cursorBlink: true,
      convertEol: false,
      theme: { background: '#060b18', foreground: '#cfe9ff', cursor: '#22e4ff', selectionBackground: '#22e4ff44' },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host.current!);
    termRef.current = term;
    if (import.meta.env.DEV) (window as unknown as { __term: Terminal }).__term = term;

    let buffer = '';
    let busy = false;
    const history: string[] = [];
    let hIdx = 0;

    const writePrompt = () => term.write('\r\n' + shell.prompt());
    const replaceLine = (text: string) => {
      term.write('\x1b[2K\r' + shell.prompt() + text);
      buffer = text;
    };

    terminalApi.type = (text: string) => {
      if (busy) return;
      replaceLine(text);
      term.focus();
    };

    term.writeln(`${C.cyan}DECK OS 0.9${C.reset}  ${C.dim}type \`help\` to start${C.reset}`);
    term.write(shell.prompt());

    const sub = term.onData(async (data) => {
      if (busy) return;
      if (data === '\r') {
        const line = buffer;
        buffer = '';
        if (line.trim() && !shell.masked) history.push(line);
        hIdx = history.length;
        term.write('\r\n');
        busy = true;
        try {
          const before = new Set(useGame.getState().save.current?.done ?? []);
          // Never leave the prompt locked: a stuck command gives the deck back after 30s.
          const out = await Promise.race([
            shell.exec(line),
            new Promise<string>((resolve) => setTimeout(() => resolve(`${C.red}deck timed out. Try again.${C.reset}`), 30_000)),
          ]);
          if (out === 'CLEAR') term.clear();
          else if (out) term.write(out.replace(/(?<!\r)\n/g, '\r\n'));
          // Say so right here when this command finished an objective.
          const g = useGame.getState();
          const finished = (g.caseBundle()?.objectives ?? []).filter((o) => !before.has(o.id) && g.save.current?.done.includes(o.id));
          if (finished.length) {
            const lines = finished.map((o) => `${C.green}✔ Objective complete: ${o.title}${C.reset}`).join('\r\n');
            term.write((out && out !== 'CLEAR' ? '\r\n' : '') + lines);
          }
        } catch (e) {
          term.write(`${C.red}deck fault: ${String(e)}${C.reset}`);
        }
        busy = false;
        writePrompt();
        return;
      }
      if (data === '\x7f') {
        if (buffer.length) {
          buffer = buffer.slice(0, -1);
          term.write('\b \b');
        }
        return;
      }
      if (data === '\x1b[A' || data === '\x1b[B') {
        if (!history.length || shell.masked) return;
        hIdx = Math.max(0, Math.min(history.length, hIdx + (data === '\x1b[A' ? -1 : 1)));
        replaceLine(history[hIdx] ?? '');
        return;
      }
      if (data === '\t') {
        const { line, options } = shell.complete(buffer);
        if (options.length) {
          term.write('\r\n' + options.join('  '));
          term.write('\r\n' + shell.prompt() + line);
        } else if (line !== buffer) {
          term.write(line.slice(buffer.length));
        }
        buffer = line;
        return;
      }
      if (data === '\x0c') {
        term.clear();
        return;
      }
      if (data.startsWith('\x1b')) return; // ignore other escape sequences
      const clean = data.replace(/[\r\n]+/g, ' ');
      buffer += clean;
      term.write(shell.masked ? '*'.repeat(clean.length) : clean);
    });

    // Refit whenever the host changes size. The deck slides open with a CSS transition, so a
    // single fit on open measured a near-zero height and left the terminal one row tall.
    let frame = 0;
    const refit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const el = host.current;
        if (el && el.clientHeight > 20 && el.clientWidth > 20) {
          fit.fit();
          term.scrollToBottom();
        }
      });
    };
    const ro = new ResizeObserver(refit);
    ro.observe(host.current!);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      sub.dispose();
      term.dispose();
    };
  }, []);

  useEffect(() => {
    if (visible) {
      // Focus now and again once the deck's slide-open transition has finished; focusing
      // while the panel is still 0px tall doesn't always stick.
      const focus = () => termRef.current?.focus();
      requestAnimationFrame(focus);
      const t = setTimeout(focus, 320);
      return () => clearTimeout(t);
    } else {
      // Don't keep swallowing keystrokes while the deck is closed.
      termRef.current?.blur();
    }
  }, [visible]);

  return <div className="terminal-host" ref={host} />;
}
