import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  // Window controls
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximize: () => ipcRenderer.invoke('window:maximize'),
  close: () => ipcRenderer.invoke('window:close'),

  // Settings
  loadSettings: () => ipcRenderer.invoke('settings:load'),
  saveSettings: (settings: any) => ipcRenderer.invoke('settings:save', settings),

  // Shell detection
  detectShells: () => ipcRenderer.invoke('shells:detect'),

  // Terminal PTY
  spawnTerminal: (options: { id: string; shellPath?: string; args?: string[]; cwd?: string; env?: any }) =>
    ipcRenderer.invoke('terminal:spawn', options),
  writeTerminal: (id: string, data: string) =>
    ipcRenderer.invoke('terminal:write', { id, data }),
  resizeTerminal: (id: string, cols: number, rows: number) =>
    ipcRenderer.invoke('terminal:resize', { id, cols, rows }),
  killTerminal: (id: string) =>
    ipcRenderer.invoke('terminal:kill', id),

  // PTY events listeners
  onTerminalData: (id: string, callback: (data: string) => void) => {
    const channel = `terminal:data-${id}`;
    const listener = (_event: any, data: string) => callback(data);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
  onTerminalExit: (id: string, callback: (result: { exitCode: number; signal?: number }) => void) => {
    const channel = `terminal:exit-${id}`;
    const listener = (_event: any, result: any) => callback(result);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },

  // File explorer
  listDirectory: (dirPath: string) => ipcRenderer.invoke('file:list', dirPath),
  openExternal: (itemPath: string) => ipcRenderer.invoke('file:open-external', itemPath),

  // Git integration
  gitStatus: (dirPath: string) => ipcRenderer.invoke('git:status', dirPath),
  gitAction: (dirPath: string, action: string, args?: string[]) =>
    ipcRenderer.invoke('git:action', { dirPath, action, args }),

  // App details
  getHomeDir: () => ipcRenderer.invoke('app:get-home-dir'),

  // Folder picker
  pickFolder: () => ipcRenderer.invoke('folder:pick'),

  // OpenRouter free models
  fetchOpenRouterModels: () => ipcRenderer.invoke('openrouter:models'),
});
