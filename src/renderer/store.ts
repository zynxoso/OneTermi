import { create } from 'zustand';

export type PaneNode =
  | { type: 'terminal'; id: string; name: string; shellPath: string; cwd: string; args?: string[] }
  | { type: 'split'; id: string; direction: 'vertical' | 'horizontal'; ratio: number; first: PaneNode; second: PaneNode };

export interface Tab {
  id: string;
  name: string;
  rootPane: PaneNode;
  activePaneId: string;
}

export interface Project {
  id: string;
  name: string;
  path: string;
  shellPath: string;
  args: string[];
  startupCommands?: string;
}

export interface FavoriteCommand {
  id: string;
  name: string;
  command: string;
  description?: string;
  group?: string;
}

export interface HistoryItem {
  id: string;
  command: string;
  timestamp: number;
  cwd: string;
  shellName: string;
}

export interface ShellProfile {
  name: string;
  path: string;
  args: string[];
}

export interface AppSettings {
  theme: 'cursor' | 'cursor-light' | 'vercel' | 'vercel-light' | 'dark' | 'light' | 'dracula' | 'onedark' | 'vscode';
  fontFamily: string;
  fontSize: number;
  cursorStyle: 'block' | 'underline' | 'bar';
  transparency: number; // 0 to 100
  startupShell: string;
  startupDir: string;
  aiProvider: 'gemini' | 'openrouter' | 'nvidia';
  aiModel: string;
  aiApiKey: string;
  aiEndpoint: string;
  openrouterApiKey: string;
  nvidiaApiKey: string;
  aiCaveman: boolean;
}

interface AppState {
  tabs: Tab[];
  activeTabId: string | null;
  projects: Project[];
  favorites: FavoriteCommand[];
  history: HistoryItem[];
  shells: ShellProfile[];
  sidebarOpen: boolean;
  activeSidebarTab: 'projects' | 'history' | 'explorer' | 'git' | 'ai';
  settings: AppSettings;
  currentProjectPath: string; // Current folder path for file explorer & git

  // Tab operations
  addTab: (shellPath?: string, args?: string[], cwd?: string) => void;
  closeTab: (tabId: string) => void;
  setActiveTab: (tabId: string) => void;
  renameTab: (tabId: string, name: string) => void;
  duplicateTab: (tabId: string) => void;
  splitTerminal: (paneId: string, direction: 'vertical' | 'horizontal', shellPath?: string, args?: string[]) => void;
  closePane: (paneId: string) => void;
  updatePaneRatio: (paneId: string, ratio: number) => void;
  setActivePane: (paneId: string) => void;

  // Projects
  addProject: (project: Omit<Project, 'id'>) => void;
  deleteProject: (id: string) => void;
  setProjectPath: (path: string) => void;

  // Favorites & History
  addFavorite: (fav: Omit<FavoriteCommand, 'id'>) => void;
  deleteFavorite: (id: string) => void;
  addHistory: (cmd: string, cwd: string, shellName: string) => void;
  clearHistory: () => void;

  // Shell Profiles
  setShells: (shells: ShellProfile[]) => void;

  // Sidebar & Settings
  setSidebarOpen: (open: boolean) => void;
  setSidebarTab: (tab: 'projects' | 'history' | 'explorer' | 'git' | 'ai') => void;
  updateSettings: (settings: Partial<AppSettings>) => void;
}

// Initial settings
const defaultSettings: AppSettings = {
  theme: 'cursor',
  fontFamily: 'Fira Code, JetBrains Mono, Consolas, monospace',
  fontSize: 14,
  cursorStyle: 'bar',
  transparency: 100,
  startupShell: 'powershell.exe',
  startupDir: '',
  aiProvider: 'gemini',
  aiModel: 'gemini-3.5-flash',
  aiApiKey: '',
  aiEndpoint: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent',
  openrouterApiKey: '',
  nvidiaApiKey: '',
  aiCaveman: false,
};

// Find pane helper
const findPane = (node: PaneNode, paneId: string): PaneNode | null => {
  if (node.type === 'terminal') {
    return node.id === paneId ? node : null;
  }
  return findPane(node.first, paneId) || findPane(node.second, paneId);
};

// Remove pane from tree helper
const removePaneFromTree = (node: PaneNode, paneId: string): { newTree: PaneNode | null; removedId: string } | null => {
  if (node.type === 'terminal') {
    return node.id === paneId ? { newTree: null, removedId: paneId } : null;
  }

  if (node.first.type === 'terminal' && node.first.id === paneId) {
    return { newTree: node.second, removedId: paneId };
  }
  if (node.second.type === 'terminal' && node.second.id === paneId) {
    return { newTree: node.first, removedId: paneId };
  }

  const resFirst = removePaneFromTree(node.first, paneId);
  if (resFirst) {
    if (resFirst.newTree === null) return null; // shouldn't happen due to above checks
    return {
      newTree: { ...node, first: resFirst.newTree },
      removedId: resFirst.removedId,
    };
  }

  const resSecond = removePaneFromTree(node.second, paneId);
  if (resSecond) {
    if (resSecond.newTree === null) return null;
    return {
      newTree: { ...node, second: resSecond.newTree },
      removedId: resSecond.removedId,
    };
  }

  return null;
};

// Split pane helper
const splitPaneInTree = (
  node: PaneNode,
  targetId: string,
  newPane: PaneNode,
  direction: 'vertical' | 'horizontal'
): PaneNode => {
  if (node.type === 'terminal') {
    if (node.id === targetId) {
      return {
        type: 'split',
        id: `split-${Math.random().toString(36).substr(2, 9)}`,
        direction,
        ratio: 0.5,
        first: node,
        second: newPane,
      };
    }
    return node;
  }

  return {
    ...node,
    first: splitPaneInTree(node.first, targetId, newPane, direction),
    second: splitPaneInTree(node.second, targetId, newPane, direction),
  };
};

const saveToDisk = (
  settings: AppSettings,
  projects: Project[],
  favorites: FavoriteCommand[],
  history: HistoryItem[]
) => {
  if ((window as any).electronAPI) {
    const { projects: _, favorites: __, history: ___, ...cleanSettings } = settings as any;
    (window as any).electronAPI.saveSettings({
      ...cleanSettings,
      projects,
      favorites,
      history,
    });
  }
};

// Debounced save to avoid writing to disk on every keystroke
let saveTimeout: ReturnType<typeof setTimeout> | null = null;
const debouncedSave = (
  settings: AppSettings,
  projects: Project[],
  favorites: FavoriteCommand[],
  history: HistoryItem[]
) => {
  if (saveTimeout) clearTimeout(saveTimeout);
  saveTimeout = setTimeout(() => saveToDisk(settings, projects, favorites, history), 300);
};

export const useStore = create<AppState>((set, get) => ({
  tabs: [],
  activeTabId: null,
  projects: [],
  favorites: [],
  history: [],
  shells: [],
  sidebarOpen: true,
  activeSidebarTab: 'projects',
  settings: defaultSettings,
  currentProjectPath: 'C:\\',

  addTab: (shellPath, args, cwd) => {
    const { settings, shells } = get();
    const finalShellPath = shellPath || settings.startupShell || 'powershell.exe';
    const finalArgs = args || shells.find((s) => s.path === finalShellPath)?.args || [];
    const finalCwd = cwd || settings.startupDir || get().currentProjectPath;

    const terminalId = `term-${Math.random().toString(36).substr(2, 9)}`;
    const newTab: Tab = {
      id: `tab-${Math.random().toString(36).substr(2, 9)}`,
      name: shells.find((s) => s.path === finalShellPath)?.name || 'Terminal',
      activePaneId: terminalId,
      rootPane: {
        type: 'terminal',
        id: terminalId,
        name: shells.find((s) => s.path === finalShellPath)?.name || 'Terminal',
        shellPath: finalShellPath,
        args: finalArgs,
        cwd: finalCwd,
      },
    };

    set((state) => ({
      tabs: [...state.tabs, newTab],
      activeTabId: newTab.id,
    }));
  },

  closeTab: (tabId) => {
    const { tabs, activeTabId } = get();
    const tabIndex = tabs.findIndex((t) => t.id === tabId);
    if (tabIndex === -1) return;

    // Helper function to find all terminal ids recursively to kill PTY processes
    const collectPids = (node: PaneNode): string[] => {
      if (node.type === 'terminal') return [node.id];
      return [...collectPids(node.first), ...collectPids(node.second)];
    };

    const targetTab = tabs[tabIndex];
    const termIds = collectPids(targetTab.rootPane);
    termIds.forEach((id) => {
      if ((window as any).electronAPI) {
        (window as any).electronAPI.killTerminal(id);
      }
    });

    const newTabs = tabs.filter((t) => t.id !== tabId);
    let newActiveTabId = activeTabId;

    if (activeTabId === tabId) {
      if (newTabs.length > 0) {
        newActiveTabId = newTabs[Math.max(0, tabIndex - 1)].id;
      } else {
        newActiveTabId = null;
      }
    }

    set({ tabs: newTabs, activeTabId: newActiveTabId });
  },

  setActiveTab: (tabId) => set({ activeTabId: tabId }),

  renameTab: (tabId, name) => {
    set((state) => ({
      tabs: state.tabs.map((t) => (t.id === tabId ? { ...t, name } : t)),
    }));
  },

  duplicateTab: (tabId) => {
    const { tabs } = get();
    const target = tabs.find((t) => t.id === tabId);
    if (!target) return;

    // Duplicates root terminal settings in a new tab
    const getFirstTerminalDetails = (node: PaneNode): { shellPath: string; args?: string[]; cwd: string } => {
      if (node.type === 'terminal') {
        return { shellPath: node.shellPath, args: node.args, cwd: node.cwd };
      }
      return getFirstTerminalDetails(node.first);
    };

    const details = getFirstTerminalDetails(target.rootPane);
    get().addTab(details.shellPath, details.args, details.cwd);
  },

  splitTerminal: (paneId, direction, shellPath, args) => {
    const { tabs, activeTabId, settings, shells } = get();
    const activeTab = tabs.find((t) => t.id === activeTabId);
    if (!activeTab) return;

    const sourcePane = findPane(activeTab.rootPane, paneId);
    if (!sourcePane || sourcePane.type !== 'terminal') return;

    const finalShellPath = shellPath || sourcePane.shellPath || settings.startupShell;
    const finalArgs = args || shells.find((s) => s.path === finalShellPath)?.args || [];
    const finalCwd = sourcePane.cwd;

    const newTerminalId = `term-${Math.random().toString(36).substr(2, 9)}`;
    const newPane: PaneNode = {
      type: 'terminal',
      id: newTerminalId,
      name: shells.find((s) => s.path === finalShellPath)?.name || 'Terminal',
      shellPath: finalShellPath,
      args: finalArgs,
      cwd: finalCwd,
    };

    const newRoot = splitPaneInTree(activeTab.rootPane, paneId, newPane, direction);
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === activeTabId
          ? {
              ...t,
              rootPane: newRoot,
              activePaneId: newTerminalId,
            }
          : t
      ),
    }));
  },

  closePane: (paneId) => {
    const { tabs, activeTabId } = get();
    const activeTab = tabs.find((t) => t.id === activeTabId);
    if (!activeTab) return;

    if (activeTab.rootPane.type === 'terminal') {
      // Only one pane in the tab, close the entire tab
      get().closeTab(activeTab.id);
      return;
    }

    if ((window as any).electronAPI) {
      (window as any).electronAPI.killTerminal(paneId);
    }

    const res = removePaneFromTree(activeTab.rootPane, paneId);
    if (!res || !res.newTree) return;

    // Determine new active pane
    const getActivePane = (node: PaneNode): string => {
      if (node.type === 'terminal') return node.id;
      return getActivePane(node.first);
    };

    const newActiveId = getActivePane(res.newTree);

    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === activeTabId
          ? {
              ...t,
              rootPane: res.newTree!,
              activePaneId: newActiveId,
            }
          : t
      ),
    }));
  },

  updatePaneRatio: (paneId, ratio) => {
    const { tabs, activeTabId } = get();
    const activeTab = tabs.find((t) => t.id === activeTabId);
    if (!activeTab) return;

    const updateRatio = (node: PaneNode): PaneNode => {
      if (node.type === 'terminal') return node;
      if (node.first.type === 'terminal' && node.first.id === paneId) {
        return { ...node, ratio: Math.max(0.15, Math.min(0.85, ratio)) };
      }
      if (node.second.type === 'terminal' && node.second.id === paneId) {
        return { ...node, ratio: Math.max(0.15, Math.min(0.85, 1 - ratio)) };
      }
      return {
        ...node,
        first: updateRatio(node.first),
        second: updateRatio(node.second),
      };
    };

    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === activeTabId
          ? { ...t, rootPane: updateRatio(t.rootPane) }
          : t
      ),
    }));
  },

  setActivePane: (paneId) => {
    const { activeTabId } = get();
    if (!activeTabId) return;
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === activeTabId ? { ...t, activePaneId: paneId } : t
      ),
    }));
  },

  addProject: (proj) => {
    const newProj = { ...proj, id: `proj-${Date.now()}` };
    set((state) => {
      const updated = [...state.projects, newProj];
      saveToDisk(state.settings, updated, state.favorites, state.history);
      return { projects: updated };
    });
  },

  deleteProject: (id) => {
    set((state) => {
      const updated = state.projects.filter((p) => p.id !== id);
      saveToDisk(state.settings, updated, state.favorites, state.history);
      return { projects: updated };
    });
  },

  setProjectPath: (path) => set({ currentProjectPath: path }),

  addFavorite: (fav) => {
    const newFav = { ...fav, id: `fav-${Date.now()}` };
    set((state) => {
      const updated = [...state.favorites, newFav];
      saveToDisk(state.settings, state.projects, updated, state.history);
      return { favorites: updated };
    });
  },

  deleteFavorite: (id) => {
    set((state) => {
      const updated = state.favorites.filter((f) => f.id !== id);
      saveToDisk(state.settings, state.projects, updated, state.history);
      return { favorites: updated };
    });
  },

  addHistory: (command, cwd, shellName) => {
    const newItem: HistoryItem = {
      id: `hist-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      command,
      timestamp: Date.now(),
      cwd,
      shellName,
    };
    set((state) => {
      const updated = [newItem, ...state.history].slice(0, 200); // Keep max 200 items
      debouncedSave(state.settings, state.projects, state.favorites, updated);
      return { history: updated };
    });
  },

  clearHistory: () => {
    set((state) => {
      saveToDisk(state.settings, state.projects, state.favorites, []);
      return { history: [] };
    });
  },

  setShells: (shells) => set({ shells }),

  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  setSidebarTab: (tab) => set({ activeSidebarTab: tab }),

  updateSettings: (newSettings) => {
    set((state) => {
      const { projects: _, favorites: __, history: ___, ...restSettings } = newSettings as any;
      const updated = { ...state.settings, ...restSettings };
      saveToDisk(updated, state.projects, state.favorites, state.history);
      // Apply theme class to body/root html
      const root = document.documentElement;
      root.setAttribute('data-theme', updated.theme);
      return { settings: updated };
    });
  },
}));
