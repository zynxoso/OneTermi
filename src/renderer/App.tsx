import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useStore, PaneNode } from './store';
import { Sidebar } from './components/Sidebar';
import { TerminalView } from './components/TerminalView';
import {
  Plus,
  Minimize2,
  Square,
  X,
  Columns,
  Rows,
  Terminal,
  Settings as SettingsIcon,
  Copy,
  Pencil,
  SplitSquareVertical
} from 'lucide-react';

// Resizable Divider Component
const ResizableDivider: React.FC<{
  direction: 'vertical' | 'horizontal';
  onDrag: (delta: number, containerSize: number) => void;
}> = ({ direction, onDrag }) => {
  const isVertical = direction === 'vertical';
  const [dragging, setDragging] = useState(false);
  const startPos = useRef(0);
  const containerSizeRef = useRef(800);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setDragging(true);
    startPos.current = isVertical ? e.clientX : e.clientY;
    // Measure the parent container (the flex parent of the divider)
    const parent = (e.target as HTMLElement).parentElement;
    if (parent) {
      containerSizeRef.current = isVertical ? parent.clientWidth : parent.clientHeight;
    }

    const handleMouseMove = (ev: MouseEvent) => {
      const currentPos = isVertical ? ev.clientX : ev.clientY;
      onDrag(currentPos - startPos.current, containerSizeRef.current);
      startPos.current = currentPos;
    };

    const handleMouseUp = () => {
      setDragging(false);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.body.style.cursor = isVertical ? 'col-resize' : 'row-resize';
    document.body.style.userSelect = 'none';
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  }, [isVertical, onDrag]);

  return (
    <div
      onMouseDown={handleMouseDown}
      className={`flex-shrink-0 flex items-center justify-center z-10 transition-colors ${
        isVertical ? 'w-[5px] h-full cursor-col-resize' : 'h-[5px] w-full cursor-row-resize'
      } ${dragging ? 'bg-accent/30' : 'bg-transparent hover:bg-accent/20'}`}
    >
      <div className={`rounded-full transition-colors ${
        isVertical ? 'w-[1px] h-6' : 'h-[1px] w-6'
      } ${dragging ? 'bg-accent' : 'bg-border'}`} />
    </div>
  );
};

export default function App() {
  const tabs = useStore((s) => s.tabs);
  const activeTabId = useStore((s) => s.activeTabId);
  const shells = useStore((s) => s.shells);
  const addTab = useStore((s) => s.addTab);
  const closeTab = useStore((s) => s.closeTab);
  const setActiveTab = useStore((s) => s.setActiveTab);
  const renameTab = useStore((s) => s.renameTab);
  const duplicateTab = useStore((s) => s.duplicateTab);
  const splitTerminal = useStore((s) => s.splitTerminal);
  const updatePaneRatio = useStore((s) => s.updatePaneRatio);
  const setActivePane = useStore((s) => s.setActivePane);
  const setShells = useStore((s) => s.setShells);
  const updateSettings = useStore((s) => s.updateSettings);
  const settings = useStore((s) => s.settings);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<{ tabId: string; x: number; y: number } | null>(null);
  const [renamingTab, setRenamingTab] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const ctxRef = useRef<HTMLDivElement>(null);

  // Settings local edit states
  const [fontSizeInput, setFontSizeInput] = useState(settings.fontSize);
  const [fontFamilyInput, setFontFamilyInput] = useState(settings.fontFamily);
  const [cursorStyleInput, setCursorStyleInput] = useState(settings.cursorStyle);
  const [themeInput, setThemeInput] = useState(settings.theme);
  const [startupShellInput, setStartupShellInput] = useState(settings.startupShell);
  const [startupDirInput, setStartupDirInput] = useState(settings.startupDir);
  const [aiProviderInput, setAiProviderInput] = useState(settings.aiProvider);
  const [aiModelInput, setAiModelInput] = useState(settings.aiModel);
  const [aiEndpointInput, setAiEndpointInput] = useState(settings.aiEndpoint);
  const [aiApiKeyInput, setAiApiKeyInput] = useState(settings.aiApiKey);
  const [openrouterApiKeyInput, setOpenrouterApiKeyInput] = useState(settings.openrouterApiKey);
  const [nvidiaApiKeyInput, setNvidiaApiKeyInput] = useState(settings.nvidiaApiKey);
  const [aiCavemanInput, setAiCavemanInput] = useState(settings.aiCaveman);
  const [orModels, setOrModels] = useState<{ id: string; name: string; contextLength: number }[]>([]);
  const [orModelsLoading, setOrModelsLoading] = useState(false);

  // Auto-fetch OpenRouter models when settings modal opens with openrouter provider
  React.useEffect(() => {
    if (settingsOpen && aiProviderInput === 'openrouter' && openrouterApiKeyInput) {
      fetchOrModels(openrouterApiKeyInput);
    }
  }, [settingsOpen, aiProviderInput, openrouterApiKeyInput]);

  // Load configuration and shells on mount
  useEffect(() => {
    if (!(window as any).electronAPI) return;

    // Load home directory safely from main process
    (window as any).electronAPI.getHomeDir().then((homeDir: string) => {
      if (homeDir) {
        useStore.setState({ currentProjectPath: homeDir });
      }
    });

    // Load saved settings, then detect shells (ordered to avoid race)
    (window as any).electronAPI.loadSettings().then((saved: any) => {
      if (saved && Object.keys(saved).length > 0) {
        const { projects, history, favorites, ...settingsOnly } = saved;
        // Migrate old model names to gemini-3.5-flash
        if (settingsOnly.aiEndpoint) {
          settingsOnly.aiEndpoint = settingsOnly.aiEndpoint.replace(
            /models\/gemini-(1\.5|2\.0|2\.5)-(flash|pro)(-lite)?/,
            'models/gemini-3.5-flash'
          );
        }
        const mergedSettings = { ...useStore.getState().settings, ...settingsOnly };

        // Set state directly to avoid triggering redundant saveToDisk on startup
        useStore.setState({
          settings: mergedSettings,
          projects: projects || [],
          history: history || [],
          favorites: favorites || [],
        });

        setFontSizeInput(mergedSettings.fontSize);
        setFontFamilyInput(mergedSettings.fontFamily);
        setCursorStyleInput(mergedSettings.cursorStyle);
        setThemeInput(mergedSettings.theme);
        setStartupShellInput(mergedSettings.startupShell);
        setStartupDirInput(mergedSettings.startupDir);
        setAiProviderInput(mergedSettings.aiProvider || 'gemini');
        setAiModelInput(mergedSettings.aiModel || 'gemini-3.5-flash');
        setAiEndpointInput(mergedSettings.aiEndpoint);
        setAiApiKeyInput(mergedSettings.aiApiKey || '');
        setOpenrouterApiKeyInput(mergedSettings.openrouterApiKey || '');
        setNvidiaApiKeyInput(mergedSettings.nvidiaApiKey || '');
        setAiCavemanInput(mergedSettings.aiCaveman ?? false);

        // Apply startup theme
        document.documentElement.setAttribute('data-theme', mergedSettings.theme);
      }

      // Detect shells AFTER settings are loaded so startupShell is correct
      (window as any).electronAPI.detectShells().then((detected: any) => {
        setShells(detected);
        if (useStore.getState().tabs.length === 0 && detected.length > 0) {
          const startupShell = useStore.getState().settings.startupShell;
          const matchingProfile = detected.find((s: any) => s.path === startupShell) || detected[0];
          addTab(matchingProfile.path, matchingProfile.args);
        }
      });
    });

    // Apply startup theme
    document.documentElement.setAttribute('data-theme', settings.theme);
  }, []);

  const handleWindowMinimize = () => (window as any).electronAPI?.minimize();
  const handleWindowMaximize = () => (window as any).electronAPI?.maximize();
  const handleWindowClose = () => (window as any).electronAPI?.close();

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      fontSize: Number(fontSizeInput),
      fontFamily: fontFamilyInput,
      cursorStyle: cursorStyleInput as any,
      theme: themeInput as any,
      startupShell: startupShellInput,
      startupDir: startupDirInput,
      aiProvider: aiProviderInput,
      aiModel: aiModelInput,
      aiEndpoint: aiEndpointInput,
      aiApiKey: aiApiKeyInput,
      openrouterApiKey: openrouterApiKeyInput,
      nvidiaApiKey: nvidiaApiKeyInput,
      aiCaveman: aiCavemanInput,
    });
    setSettingsOpen(false);
  };

  const handleAddDefaultTab = () => {
    const defaultShell = settings.startupShell || (shells[0]?.path);
    const args = shells.find((s) => s.path === defaultShell)?.args || [];
    addTab(defaultShell, args);
  };

  const fetchOrModels = async (key: string) => {
    if (!key) { setOrModels([]); return; }
    setOrModelsLoading(true);
    try {
      const api = (window as any).electronAPI;
      if (api?.fetchOpenRouterModels) {
        const models = await api.fetchOpenRouterModels();
        setOrModels(models);
      }
    } catch { setOrModels([]); }
    setOrModelsLoading(false);
  };

  const activeTab = tabs.find((t) => t.id === activeTabId);

  // Close context menu on outside click
  React.useEffect(() => {
    if (!ctxMenu) return;
    const handler = (e: MouseEvent) => {
      if (ctxRef.current && !ctxRef.current.contains(e.target as Node)) setCtxMenu(null);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [ctxMenu]);

  const shellIcon = (shellPath: string) => {
    const p = shellPath.toLowerCase();
    if (p.includes('powershell') || p.includes('pwsh')) return <Terminal className="w-3 h-3 text-blue-400" />;
    if (p.includes('bash') || p.includes('git')) return <Terminal className="w-3 h-3 text-green-400" />;
    if (p.includes('wsl')) return <Terminal className="w-3 h-3 text-orange-400" />;
    return <Terminal className="w-3 h-3 text-muted-foreground" />;
  };

  const startRename = (tabId: string, currentName: string) => {
    setRenamingTab(tabId);
    setRenameValue(currentName);
    setCtxMenu(null);
  };

  const finishRename = () => {
    if (renamingTab && renameValue.trim()) {
      renameTab(renamingTab, renameValue.trim());
    }
    setRenamingTab(null);
  };

  // Recursive pane renderer
  const renderPane = (node: PaneNode): React.ReactNode => {
    if (node.type === 'terminal') {
      return (
        <TerminalView
          key={node.id}
          id={node.id}
          shellPath={node.shellPath}
          args={node.args}
          cwd={node.cwd}
          isActive={node.id === activeTab?.activePaneId}
          onFocus={() => setActivePane(node.id)}
        />
      );
    }

    const directionClass = node.direction === 'vertical' ? 'flex-row' : 'flex-col';

    return (
      <div className={`flex flex-1 w-full h-full min-h-0 min-w-0 ${directionClass}`}>
        <div style={{ flexGrow: node.ratio * 100, flexShrink: 1, flexBasis: 0 }} className="min-h-0 min-w-0">
          {renderPane(node.first)}
        </div>
        {/* Resizable Divider */}
        <ResizableDivider
          direction={node.direction}
          onDrag={(delta, containerSize) => {
            const currentRatio = node.ratio;
            const ratioDelta = delta / containerSize;
            const newRatio = currentRatio + ratioDelta;
            updatePaneRatio(node.first.type === 'terminal' ? node.first.id : node.first.id, newRatio);
          }}
        />
        <div style={{ flexGrow: (1 - node.ratio) * 100, flexShrink: 1, flexBasis: 0 }} className="min-h-0 min-w-0">
          {renderPane(node.second)}
        </div>
      </div>
    );
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden text-foreground bg-background font-sans select-none border border-border/80">
      {/* Dynamic Title Bar */}
      <div className="h-10 bg-card flex items-center justify-between border-b border-border drag-zone">
        <div className="flex items-center gap-2 px-4 no-drag-zone">
          <Terminal className="w-3.5 h-3.5 text-primary" />
          <span className="text-xs font-semibold tracking-tight font-sans">OneTermi</span>
        </div>

        {/* Tab List */}
        <div className="flex-1 h-full flex items-end overflow-x-auto no-drag-zone scrollbar-none max-w-[calc(100vw-300px)]">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            const isRenaming = renamingTab === tab.id;
            const shell = tab.rootPane.type === 'terminal' ? tab.rootPane.shellPath : '';
            return (
              <div
                key={tab.id}
                onClick={() => !isRenaming && setActiveTab(tab.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setCtxMenu({ tabId: tab.id, x: e.clientX, y: e.clientY });
                }}
                className={`group h-8 px-3 flex items-center gap-1.5 border-r border-border text-xs cursor-pointer select-none transition-all duration-150 relative ${
                  isActive
                    ? 'bg-background text-foreground font-medium'
                    : 'bg-card/40 text-muted-foreground hover:bg-card/80 hover:text-foreground'
                }`}
              >
                {isActive && <span className="absolute bottom-0 left-0 w-full h-0.5 bg-accent rounded-full" />}
                {shellIcon(shell)}
                {isRenaming ? (
                  <input
                    type="text"
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onBlur={finishRename}
                    onKeyDown={(e) => { if (e.key === 'Enter') finishRename(); if (e.key === 'Escape') setRenamingTab(null); }}
                    autoFocus
                    className="w-20 px-1 py-0.5 text-[11px] bg-background border border-accent rounded text-foreground focus:outline-none"
                    onClick={(e) => e.stopPropagation()}
                  />
                ) : (
                  <span className="truncate max-w-[100px] text-[11px]">{tab.name}</span>
                )}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(tab.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-muted rounded text-muted-foreground hover:text-foreground transition"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
          <button
            onClick={handleAddDefaultTab}
            className="h-8 w-8 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-card transition border-r border-border"
            title="New tab"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Context Menu */}
        {ctxMenu && (
          <div
            ref={ctxRef}
            className="fixed z-50 bg-card border border-border rounded-md shadow-lg py-1 min-w-[140px]"
            style={{ left: ctxMenu.x, top: ctxMenu.y }}
          >
            <button
              onClick={() => {
                const tab = tabs.find((t) => t.id === ctxMenu.tabId);
                if (tab) startRename(ctxMenu.tabId, tab.name);
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-[11px] text-foreground hover:bg-muted transition"
            >
              <Pencil className="w-3 h-3 text-muted-foreground" /> Rename
            </button>
            <button
              onClick={() => {
                duplicateTab(ctxMenu.tabId);
                setCtxMenu(null);
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-[11px] text-foreground hover:bg-muted transition"
            >
              <Copy className="w-3 h-3 text-muted-foreground" /> Duplicate
            </button>
            <button
              onClick={() => {
                const tab = tabs.find((t) => t.id === ctxMenu.tabId);
                if (tab) splitTerminal(tab.activePaneId, 'vertical');
                setCtxMenu(null);
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-[11px] text-foreground hover:bg-muted transition"
            >
              <SplitSquareVertical className="w-3 h-3 text-muted-foreground" /> Split Right
            </button>
            <div className="border-t border-border my-0.5" />
            <button
              onClick={() => {
                closeTab(ctxMenu.tabId);
                setCtxMenu(null);
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-[11px] text-destructive hover:bg-muted transition"
            >
              <X className="w-3 h-3" /> Close
            </button>
          </div>
        )}

        {/* Window controls */}
        <div className="flex items-center h-full no-drag-zone">
          <button
            onClick={handleWindowMinimize}
            className="w-10 h-full flex items-center justify-center hover:bg-muted text-muted-foreground hover:text-foreground transition no-drag-zone"
          >
            <Minimize2 className="w-3 h-3" />
          </button>
          <button
            onClick={handleWindowMaximize}
            className="w-10 h-full flex items-center justify-center hover:bg-muted text-muted-foreground hover:text-foreground transition no-drag-zone"
          >
            <Square className="w-2.5 h-2.5" />
          </button>
          <button
            onClick={handleWindowClose}
            className="w-10 h-full flex items-center justify-center hover:bg-destructive hover:text-destructive-foreground text-muted-foreground transition no-drag-zone"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Workspace (Sidebar + Terminals) */}
      <div className="flex-1 flex overflow-hidden min-h-0 w-full">
        {/* Sidebar */}
        <Sidebar onOpenSettings={() => setSettingsOpen(true)} />

        {/* Terminals Split View Area */}
        <div className="flex-1 flex flex-col p-4 bg-background min-w-0 min-h-0 overflow-hidden relative">
          {activeTab ? (
            <div className="flex-1 w-full h-full flex flex-col min-h-0 min-w-0 relative">
              {/* Terminal Panel Toolbar */}
              <div className="flex justify-between items-center mb-3 flex-shrink-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-muted-foreground font-mono font-semibold tracking-wider uppercase">Active Workspace</span>
                </div>
                <div className="flex items-center gap-0.5 bg-card border border-border rounded-md p-0.5">
                  <button
                    onClick={() => splitTerminal(activeTab.activePaneId, 'vertical')}
                    title="Split Vertically"
                    className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-sm transition"
                  >
                    <Columns className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => splitTerminal(activeTab.activePaneId, 'horizontal')}
                    title="Split Horizontally"
                    className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-sm transition"
                  >
                    <Rows className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Recurse panes inside tab */}
              <div className="flex-1 w-full h-full min-h-0 min-w-0">
                {renderPane(activeTab.rootPane)}
              </div>
            </div>
          ) : (
            <div className="flex-grow flex flex-col items-center justify-center bg-mesh-gradient border border-border border-dashed rounded-lg p-6 text-center select-none gap-4">
              <div className="p-4 bg-card/60 backdrop-blur border border-border/60 rounded-full shadow-lg">
                <Terminal className="w-8 h-8 text-foreground animate-pulse" />
              </div>
              <div className="max-w-md">
                <h2 className="text-xl font-bold tracking-tight text-foreground font-sans">Welcome to OneTermi.</h2>
                <p className="text-sm text-muted-foreground mt-2 max-w-[280px] mx-auto">
                  A high performance multi-shell interface designed for speed and clarity.
                </p>
              </div>
              <button
                onClick={handleAddDefaultTab}
                className="px-6 py-2 bg-primary text-primary-foreground font-medium text-sm rounded-full hover:opacity-90 shadow-md transition-all active:scale-95 duration-100"
              >
                Launch new shell
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Settings Modal */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/60 backdrop-blur-sm p-4">
          <div className="bg-card border border-border rounded-lg w-full max-w-md flex flex-col animate-in fade-in duration-200 max-h-[85vh]">
            {/* Header */}
            <div className="flex justify-between items-center px-5 py-3.5 border-b border-border flex-shrink-0">
              <span className="font-semibold text-sm flex items-center gap-2">
                <SettingsIcon className="w-4 h-4 text-foreground" />
                Settings
              </span>
              <button
                onClick={() => setSettingsOpen(false)}
                className="text-muted-foreground hover:text-foreground p-1 hover:bg-muted rounded transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable content */}
            <form onSubmit={handleSaveSettings} className="flex-1 overflow-y-auto scrollbar-none">
              <div className="p-5 flex flex-col gap-6 text-xs">

                {/* === APPEARANCE === */}
                <div className="flex flex-col gap-3">
                  <span className="text-[10px] font-semibold font-mono tracking-wider text-muted-foreground uppercase flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent"></span> Appearance
                  </span>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-mono text-muted-foreground uppercase">Theme</label>
                    <select
                      value={themeInput}
                      onChange={(e) => setThemeInput(e.target.value as any)}
                      className="px-3 py-2 bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-accent font-sans"
                    >
                      <optgroup label="Cursor">
                        <option value="cursor">Cursor Dark</option>
                        <option value="cursor-light">Cursor Light</option>
                      </optgroup>
                      <optgroup label="Vercel">
                        <option value="vercel">Vercel Dark</option>
                        <option value="vercel-light">Vercel Light</option>
                      </optgroup>
                      <optgroup label="Standard">
                        <option value="dark">Standard Dark</option>
                        <option value="light">Light</option>
                        <option value="dracula">Dracula</option>
                        <option value="onedark">One Dark</option>
                        <option value="vscode">VS Code</option>
                      </optgroup>
                    </select>
                  </div>
                </div>

                {/* === TERMINAL === */}
                <div className="flex flex-col gap-3">
                  <span className="text-[10px] font-semibold font-mono tracking-wider text-muted-foreground uppercase flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Terminal
                  </span>

                  {/* Font Size with +/- */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-mono text-muted-foreground uppercase">Font Size</label>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => setFontSizeInput(Math.max(8, fontSizeInput - 1))}
                        className="w-8 h-8 flex items-center justify-center bg-background border border-border rounded-md text-foreground hover:bg-muted transition text-sm font-mono">-</button>
                      <input type="number" value={fontSizeInput} onChange={(e) => setFontSizeInput(Number(e.target.value))} min={8} max={32}
                        className="flex-1 px-2 py-1.5 bg-background border border-border rounded-md text-foreground text-center focus:outline-none focus:ring-1 focus:ring-accent font-mono" />
                      <button type="button" onClick={() => setFontSizeInput(Math.min(32, fontSizeInput + 1))}
                        className="w-8 h-8 flex items-center justify-center bg-background border border-border rounded-md text-foreground hover:bg-muted transition text-sm font-mono">+</button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-mono text-muted-foreground uppercase">Cursor</label>
                      <select value={cursorStyleInput} onChange={(e) => setCursorStyleInput(e.target.value as any)}
                        className="px-3 py-2 bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-accent font-sans">
                        <option value="bar">Bar ( | )</option>
                        <option value="block">Block ( █ )</option>
                        <option value="underline">Underline ( _ )</option>
                      </select>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-mono text-muted-foreground uppercase">Shell</label>
                      <select value={startupShellInput} onChange={(e) => setStartupShellInput(e.target.value)}
                        className="px-3 py-2 bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-accent font-sans">
                        {shells.map((sh) => (
                          <option key={sh.path} value={sh.path}>{sh.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-mono text-muted-foreground uppercase">Font Family</label>
                    <input type="text" value={fontFamilyInput} onChange={(e) => setFontFamilyInput(e.target.value)}
                      className="px-3 py-2 bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-accent font-mono" />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-mono text-muted-foreground uppercase">Startup Directory</label>
                    <input type="text" value={startupDirInput} onChange={(e) => setStartupDirInput(e.target.value)}
                      placeholder="e.g. C:\Projects"
                      className="px-3 py-2 bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-accent font-mono text-[11px]" />
                  </div>
                </div>

                {/* === AI CONFIGURATION === */}
                <div className="flex flex-col gap-3">
                  <span className="text-[10px] font-semibold font-mono tracking-wider text-muted-foreground uppercase flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span> AI Configuration
                  </span>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-mono text-muted-foreground uppercase">Provider</label>
                    <select value={aiProviderInput} onChange={(e) => {
                      const p = e.target.value as any;
                      setAiProviderInput(p);
                      if (p === 'gemini') { setAiModelInput('gemini-3.5-flash'); setAiEndpointInput('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent'); }
                      else if (p === 'openrouter') { setAiModelInput(''); setAiEndpointInput('https://openrouter.ai/api/v1/chat/completions'); if (openrouterApiKeyInput) fetchOrModels(openrouterApiKeyInput); }
                      else if (p === 'nvidia') { setAiModelInput('meta/llama-3.1-8b-instruct'); setAiEndpointInput('https://integrate.api.nvidia.com/v1/chat/completions'); }
                    }}
                      className="px-3 py-2 bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-accent font-sans">
                      <option value="gemini">Google Gemini</option>
                      <option value="openrouter">OpenRouter (Free Models)</option>
                      <option value="nvidia">NVIDIA NIM</option>
                    </select>
                  </div>

                  {aiProviderInput === 'gemini' && (
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-mono text-muted-foreground uppercase">Gemini API Key</label>
                      <input type="password" value={aiApiKeyInput} onChange={(e) => setAiApiKeyInput(e.target.value)} placeholder="AIza..."
                        className="px-3 py-2 bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-accent font-mono" />
                    </div>
                  )}
                  {aiProviderInput === 'openrouter' && (
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-mono text-muted-foreground uppercase">OpenRouter API Key</label>
                      <div className="flex gap-2">
                        <input type="password" value={openrouterApiKeyInput} onChange={(e) => { setOpenrouterApiKeyInput(e.target.value); if (e.target.value) fetchOrModels(e.target.value); }}
                          placeholder="sk-or-..." className="flex-1 px-3 py-2 bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-accent font-mono" />
                        <button type="button" onClick={() => fetchOrModels(openrouterApiKeyInput)}
                          className="px-3 py-2 bg-muted border border-border rounded-md text-xs text-muted-foreground hover:text-foreground hover:border-accent/40 transition">Refresh</button>
                      </div>
                    </div>
                  )}
                  {aiProviderInput === 'nvidia' && (
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-mono text-muted-foreground uppercase">NVIDIA API Key</label>
                      <input type="password" value={nvidiaApiKeyInput} onChange={(e) => setNvidiaApiKeyInput(e.target.value)} placeholder="nvapi-..."
                        className="px-3 py-2 bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-accent font-mono" />
                    </div>
                  )}

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-mono text-muted-foreground uppercase">Model</label>
                    {aiProviderInput === 'gemini' && (
                      <select value={aiModelInput} onChange={(e) => { setAiModelInput(e.target.value); setAiEndpointInput(`https://generativelanguage.googleapis.com/v1beta/models/${e.target.value}:generateContent`); }}
                        className="px-3 py-2 bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-accent font-sans">
                        <option value="gemini-3.5-flash">Gemini 3.5 Flash</option>
                        <option value="gemini-2.5-flash">Gemini 2.5 Flash</option>
                        <option value="gemini-2.5-pro">Gemini 2.5 Pro</option>
                        <option value="gemini-2.0-flash">Gemini 2.0 Flash</option>
                      </select>
                    )}
                    {aiProviderInput === 'openrouter' && (
                      <div className="flex flex-col gap-1.5">
                        {orModelsLoading && <span className="text-[10px] text-muted-foreground animate-pulse">Fetching free models...</span>}
                        {orModels.length > 0 ? (
                          <select value={aiModelInput} onChange={(e) => setAiModelInput(e.target.value)}
                            className="px-3 py-2 bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-accent font-sans max-h-[120px]">
                            <option value="">Select a free model</option>
                            {orModels.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                          </select>
                        ) : (
                          <input type="text" value={aiModelInput} onChange={(e) => setAiModelInput(e.target.value)}
                            placeholder="e.g. meta-llama/llama-3-8b-instruct"
                            className="px-3 py-2 bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-accent font-mono" />
                        )}
                      </div>
                    )}
                    {aiProviderInput === 'nvidia' && (
                      <select value={aiModelInput} onChange={(e) => setAiModelInput(e.target.value)}
                        className="px-3 py-2 bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-accent font-sans">
                        <option value="meta/llama-3.1-8b-instruct">Llama 3.1 8B Instruct</option>
                        <option value="meta/llama-3.1-70b-instruct">Llama 3.1 70B Instruct</option>
                        <option value="mistralai/mistral-7b-instruct-v0.3">Mistral 7B Instruct v0.3</option>
                        <option value="google/gemma-2-9b-it">Gemma 2 9B IT</option>
                      </select>
                    )}
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-mono text-muted-foreground uppercase">Endpoint</label>
                    <input type="text" value={aiEndpointInput} onChange={(e) => setAiEndpointInput(e.target.value)}
                      className="px-3 py-2 bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-accent font-mono text-[10px]" />
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input type="checkbox" checked={aiCavemanInput} onChange={(e) => setAiCavemanInput(e.target.checked)}
                      className="w-4 h-4 rounded border-border bg-background text-accent focus:ring-accent" />
                    <span className="text-[11px] text-muted-foreground">Caveman mode — compressed AI responses</span>
                  </label>
                </div>
              </div>

              {/* Sticky save footer */}
              <div className="border-t border-border px-5 py-3.5 flex-shrink-0 bg-card">
                <button type="submit"
                  className="w-full py-2.5 bg-accent text-accent-foreground font-medium text-sm rounded-md hover:opacity-90 transition active:scale-[0.98] duration-100">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
