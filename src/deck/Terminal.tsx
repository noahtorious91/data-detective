import { useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { Shell } from './shell';
import { C } from './format';

export const shell = new Shell();

export function DeckTerminal({ visible }: { visible: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const fitRef = useRef<FitAddon | null>(null);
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
    fitRef.current = fit;
    termRef.current = term;
    requestAnimationFrame(() => fit.fit());

    let buffer = '';
    let busy = false;
    const history: string[] = [];
    let hIdx = 0;

    const writePrompt = () => term.write('\r\n' + shell.prompt());
    const replaceLine = (text: string) => {
      term.write('\x1b[2K\r' + shell.prompt() + text);
      buffer = text;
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
          const out = await shell.exec(line);
          if (out === 'CLEAR') term.clear();
          else if (out) term.write(out.replace(/(?<!\r)\n/g, '\r\n'));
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
      if (data === '\x0c') {
        term.clear();
        return;
      }
      if (data.startsWith('\x1b')) return; // ignore other escape sequences
      const clean = data.replace(/[\r\n]+/g, ' ');
      buffer += clean;
      term.write(shell.masked ? '*'.repeat(clean.length) : clean);
    });

    const onResize = () => fit.fit();
    window.addEventListener('resize', onResize);
    return () => {
      sub.dispose();
      window.removeEventListener('resize', onResize);
      term.dispose();
    };
  }, []);

  useEffect(() => {
    if (visible) {
      requestAnimationFrame(() => {
        fitRef.current?.fit();
        termRef.current?.focus();
      });
    }
  }, [visible]);

  return <div className="terminal-host" ref={host} />;
}
