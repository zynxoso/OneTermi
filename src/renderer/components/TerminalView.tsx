import React, { useEffect, useRef } from 'react';
import { Terminal } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';

import { useStore } from '../store';
import { X } from 'lucide-react';
import 'xterm/css/xterm.css';

interface TerminalViewProps {
  id: string;
  shellPath: string;
  args?: string[];
  cwd: string;
  isActive?: boolean;
  onFocus?: () => void;
}

// Xterm theme colors based on selected app theme and mapped HSL variables
const getXtermTheme = (themeName: string) => {
  const isDark = themeName !== 'light';
  return {
    background: isDark ? '#080808' : '#fafafa',
    foreground: isDark ? '#f4f4f7' : '#171717',
    cursor: isDark ? '#ffffff' : '#0070f3',
    cursorAccent: isDark ? '#000000' : '#ffffff',
    selectionBackground: isDark ? '#2f2f2f' : '#d3e5ff',
    black: '#000000',
    red: '#ee0000',
    green: '#0070f3',
    yellow: '#f5a623',
    blue: '#0070f3',
    magenta: '#ff0080',
    cyan: '#50e3c2',
    white: isDark ? '#d4d4d8' : '#4d4d4d',
  };
};

export const TerminalView: React.FC<TerminalViewProps> = React.memo(({ id, shellPath, args, cwd, isActive, onFocus }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const xtermRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const rafIdRef = useRef(0);

  // Select only what we need — avoids re-render on unrelated state changes
  const addHistory = useStore((s) => s.addHistory);
  const closePane = useStore((s) => s.closePane);
  const fontSize = useStore((s) => s.settings.fontSize);
  const fontFamily = useStore((s) => s.settings.fontFamily);
  const cursorStyle = useStore((s) => s.settings.cursorStyle);
  const theme = useStore((s) => s.settings.theme);

  // Monitor terminal data
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !(window as any).electronAPI) return;

    let isCleanedUp = false;
    let cleanupFn: (() => void) | null = null;
    let rafId = 0;

    const term = new Terminal({
      cols: 80,
      rows: 24,
      fontFamily,
      fontSize,
      cursorStyle,
      cursorBlink: true,
      theme: getXtermTheme(theme),
      windowsMode: true,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);

    // attempt open
    const openOk = (): boolean => {
      try { term.open(el); return true; } catch { return false; }
    };
    if (!openOk()) { return; }

    // Patch Viewport._refresh to no-op when _renderService undefined
    // Prevents async crash: syncScrollArea → _refresh → rAF → _innerRefresh → _renderService.dimensions
    const core = (term as any)._core;
    if (core?.viewport) {
      const vp = core.viewport;
      const origRefresh = vp._refresh.bind(vp);
      vp._refresh = function () {
        if (!this._renderService) return;
        return origRefresh();
      };
    }

    xtermRef.current = term;
    fitAddonRef.current = fitAddon;

    function run() {
      if (isCleanedUp) return;
      const cols = term.cols;
      const rows = term.rows;

      (window as any).electronAPI
        .spawnTerminal({ id, shellPath, args, cwd })
        .then(() => {
          if (isCleanedUp) {
            (window as any).electronAPI.killTerminal(id);
            return;
          }

          const cleanupData = (window as any).electronAPI.onTerminalData(id, (data: string) => {
            if (!isCleanedUp) term.write(data);
          });

          const cleanupExit = (window as any).electronAPI.onTerminalExit(id, ({ exitCode }: any) => {
            if (!isCleanedUp) term.write(`\r\n\x1b[31m[Process exited with code ${exitCode}]\x1b[0m\r\n`);
          });

          const onDataDisposable = term.onData((data) => {
            if (!isCleanedUp) (window as any).electronAPI.writeTerminal(id, data);
          });

          let currentCommand = '';
          const onKeyDisposable = term.onKey(({ key, domEvent }) => {
            if (isCleanedUp) return;
            if (domEvent.key === 'Enter') {
              const trimmed = currentCommand.trim();
              if (trimmed) {
                const shellName = shellPath.split('\\').pop() || shellPath;
                addHistory(trimmed, cwd, shellName);
              }
              currentCommand = '';
            } else if (domEvent.key === 'Backspace') {
              currentCommand = currentCommand.slice(0, -1);
            } else if (key.length === 1 && domEvent.key !== 'ArrowUp' && domEvent.key !== 'ArrowDown') {
              currentCommand += key;
            }
          });

          (window as any).electronAPI.resizeTerminal(id, cols, rows);

          const resizeObserver = new ResizeObserver(() => {
            if (isCleanedUp) return;
            rafId = requestAnimationFrame(() => {
              try { fitAddon.fit(); } catch {}
              (window as any).electronAPI.resizeTerminal(id, term.cols, term.rows);
            });
          });
          resizeObserver.observe(el!);

          cleanupFn = () => {
            try { cleanupData(); } catch {}
            try { cleanupExit(); } catch {}
            try { onDataDisposable.dispose(); } catch {}
            try { onKeyDisposable.dispose(); } catch {}
            try { resizeObserver.disconnect(); } catch {}
          };
        })
        .catch((err: any) => {
          if (!isCleanedUp) {
            term.write(`\r\n\x1b[31m[Failed to spawn terminal: ${err.message || err}]\x1b[0m\r\n`);
          }
        });
    }

    rafId = requestAnimationFrame(run);

    return () => {
      isCleanedUp = true;
      cancelAnimationFrame(rafId);
      if (cleanupFn) { try { cleanupFn(); } catch {} }
      try { term.dispose(); } catch {}
    };
  }, [id, shellPath, args, cwd]);

  // Update theme/settings on change — only re-runs when specific values change
  useEffect(() => {
    if (xtermRef.current) {
      xtermRef.current.options.fontSize = fontSize;
      xtermRef.current.options.fontFamily = fontFamily;
      xtermRef.current.options.cursorStyle = cursorStyle;
      xtermRef.current.options.theme = getXtermTheme(theme);
      rafIdRef.current = requestAnimationFrame(() => {
        try { fitAddonRef.current?.fit(); } catch {}
      });
    }
    return () => cancelAnimationFrame(rafIdRef.current);
  }, [fontSize, fontFamily, cursorStyle, theme]);

  return (
    <div
      className={`relative w-full h-full flex flex-col bg-background border overflow-hidden rounded-md group transition-colors ${
        isActive ? 'border-accent/50' : 'border-border'
      }`}
      onClick={onFocus}
    >
      {/* Pane title bar / actions */}
      <div className={`flex items-center justify-between px-3 py-1.5 border-b text-[10px] font-mono uppercase tracking-wider text-muted-foreground ${
        isActive ? 'bg-accent/5 border-accent/20' : 'bg-card border-border'
      }`}>
        <span className="truncate max-w-[60%] flex items-center gap-1.5 font-medium">
          <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-accent' : 'bg-emerald-500'}`}></span>
          {shellPath.split('\\').pop() || 'Terminal'}
        </span>
        <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
          <button
            onClick={(e) => { e.stopPropagation(); closePane(id); }}
            title="Close Pane"
            className="p-0.5 hover:bg-muted rounded text-muted-foreground hover:text-destructive transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Actual terminal host */}
      <div ref={containerRef} className="flex-1 w-full h-full bg-background overflow-hidden min-h-0" />
    </div>
  );
});

TerminalView.displayName = 'TerminalView';
