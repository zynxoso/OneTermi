"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
electron_1.contextBridge.exposeInMainWorld('electronAPI', {
    // Window controls
    minimize: () => electron_1.ipcRenderer.invoke('window:minimize'),
    maximize: () => electron_1.ipcRenderer.invoke('window:maximize'),
    close: () => electron_1.ipcRenderer.invoke('window:close'),
    // Settings
    loadSettings: () => electron_1.ipcRenderer.invoke('settings:load'),
    saveSettings: (settings) => electron_1.ipcRenderer.invoke('settings:save', settings),
    // Shell detection
    detectShells: () => electron_1.ipcRenderer.invoke('shells:detect'),
    // Terminal PTY
    spawnTerminal: (options) => electron_1.ipcRenderer.invoke('terminal:spawn', options),
    writeTerminal: (id, data) => electron_1.ipcRenderer.invoke('terminal:write', { id, data }),
    resizeTerminal: (id, cols, rows) => electron_1.ipcRenderer.invoke('terminal:resize', { id, cols, rows }),
    killTerminal: (id) => electron_1.ipcRenderer.invoke('terminal:kill', id),
    // PTY events listeners
    onTerminalData: (id, callback) => {
        const channel = `terminal:data-${id}`;
        const listener = (_event, data) => callback(data);
        electron_1.ipcRenderer.on(channel, listener);
        return () => electron_1.ipcRenderer.removeListener(channel, listener);
    },
    onTerminalExit: (id, callback) => {
        const channel = `terminal:exit-${id}`;
        const listener = (_event, result) => callback(result);
        electron_1.ipcRenderer.on(channel, listener);
        return () => electron_1.ipcRenderer.removeListener(channel, listener);
    },
    // File explorer
    listDirectory: (dirPath) => electron_1.ipcRenderer.invoke('file:list', dirPath),
    openExternal: (itemPath) => electron_1.ipcRenderer.invoke('file:open-external', itemPath),
    // Git integration
    gitStatus: (dirPath) => electron_1.ipcRenderer.invoke('git:status', dirPath),
    gitAction: (dirPath, action, args) => electron_1.ipcRenderer.invoke('git:action', { dirPath, action, args }),
    // App details
    getHomeDir: () => electron_1.ipcRenderer.invoke('app:get-home-dir'),
    // Folder picker
    pickFolder: () => electron_1.ipcRenderer.invoke('folder:pick'),
    // OpenRouter free models
    fetchOpenRouterModels: () => electron_1.ipcRenderer.invoke('openrouter:models'),
});
