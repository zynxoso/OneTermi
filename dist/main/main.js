"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const pty = __importStar(require("@lydell/node-pty"));
const child_process_1 = require("child_process");
const https_1 = __importDefault(require("https"));
let mainWindow = null;
const ptyProcesses = new Map();
const isDev = process.env.NODE_ENV === 'development' || !electron_1.app.isPackaged;
// Helper to get settings path
const getSettingsPath = () => {
    const userDataPath = electron_1.app.getPath('userData');
    return path_1.default.join(userDataPath, 'settings.json');
};
// Auto-detect Windows Shells
const detectShells = () => {
    const shellsList = [
        { name: 'Command Prompt', path: 'cmd.exe', args: [] },
        { name: 'Windows PowerShell', path: 'powershell.exe', args: ['-NoLogo'] },
    ];
    // PowerShell Core
    const pwshPath = path_1.default.join(process.env.ProgramFiles || 'C:\\Program Files', 'PowerShell\\7\\pwsh.exe');
    if (fs_1.default.existsSync(pwshPath)) {
        shellsList.push({ name: 'PowerShell Core', path: pwshPath, args: ['-NoLogo'] });
    }
    // Git Bash paths
    const gitBashPaths = [
        'C:\\Program Files\\Git\\bin\\bash.exe',
        'C:\\Program Files\\Git\\git-bash.exe',
        path_1.default.join(process.env.LocalAppData || '', 'Programs\\Git\\bin\\bash.exe'),
    ];
    for (const bashPath of gitBashPaths) {
        if (fs_1.default.existsSync(bashPath)) {
            shellsList.push({ name: 'Git Bash', path: bashPath, args: ['--login'] });
            break;
        }
    }
    // WSL
    const wslPath = path_1.default.join(process.env.SystemRoot || 'C:\\Windows', 'System32\\wsl.exe');
    if (fs_1.default.existsSync(wslPath)) {
        shellsList.push({ name: 'WSL', path: wslPath, args: [] });
    }
    return shellsList;
};
// Create main window
function createWindow() {
    mainWindow = new electron_1.BrowserWindow({
        width: 1200,
        height: 800,
        minWidth: 800,
        minHeight: 600,
        title: 'OneTermi',
        frame: false, // Frameless for modern custom titlebar UI
        backgroundColor: '#1e1e24',
        webPreferences: {
            preload: path_1.default.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
        },
    });
    if (isDev) {
        mainWindow.loadURL('http://localhost:5173');
        mainWindow.webContents.openDevTools();
    }
    else {
        mainWindow.loadFile(path_1.default.join(__dirname, '../renderer/index.html'));
    }
    mainWindow.on('closed', () => {
        mainWindow = null;
        // Clean up all pty processes
        for (const proc of ptyProcesses.values()) {
            try {
                proc.kill();
            }
            catch (e) { }
        }
        ptyProcesses.clear();
    });
}
electron_1.app.whenReady().then(() => {
    createWindow();
    electron_1.app.on('activate', () => {
        if (electron_1.BrowserWindow.getAllWindows().length === 0)
            createWindow();
    });
});
electron_1.app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        electron_1.app.quit();
    }
});
// IPC Window Controls
electron_1.ipcMain.handle('window:minimize', () => {
    mainWindow?.minimize();
});
electron_1.ipcMain.handle('window:maximize', () => {
    if (mainWindow?.isMaximized()) {
        mainWindow.unmaximize();
    }
    else {
        mainWindow?.maximize();
    }
});
electron_1.ipcMain.handle('window:close', () => {
    mainWindow?.close();
});
// IPC Settings Store
electron_1.ipcMain.handle('settings:load', () => {
    const p = getSettingsPath();
    if (fs_1.default.existsSync(p)) {
        try {
            return JSON.parse(fs_1.default.readFileSync(p, 'utf-8'));
        }
        catch (e) {
            return {};
        }
    }
    return {};
});
electron_1.ipcMain.handle('settings:save', (_, settings) => {
    const p = getSettingsPath();
    const dir = path_1.default.dirname(p);
    if (!fs_1.default.existsSync(dir)) {
        fs_1.default.mkdirSync(dir, { recursive: true });
    }
    fs_1.default.writeFileSync(p, JSON.stringify(settings, null, 2), 'utf-8');
    return true;
});
// IPC Shell Auto-detect
electron_1.ipcMain.handle('shells:detect', () => {
    return detectShells();
});
electron_1.ipcMain.handle('app:get-home-dir', () => {
    return electron_1.app.getPath('home');
});
electron_1.ipcMain.handle('folder:pick', async () => {
    const result = await electron_1.dialog.showOpenDialog(mainWindow, {
        properties: ['openDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0)
        return null;
    return result.filePaths[0];
});
electron_1.ipcMain.handle('openrouter:models', async () => {
    return new Promise((resolve) => {
        https_1.default.get('https://openrouter.ai/api/v1/models', (res) => {
            let data = '';
            res.on('data', (chunk) => (data += chunk));
            res.on('end', () => {
                try {
                    const parsed = JSON.parse(data);
                    const models = (parsed.data || [])
                        .filter((m) => {
                        const prompt = parseFloat(m.pricing?.prompt || '1');
                        const completion = parseFloat(m.pricing?.completion || '1');
                        return prompt === 0 && completion === 0;
                    })
                        .map((m) => ({
                        id: m.id,
                        name: m.name,
                        contextLength: m.context_length,
                    }))
                        .sort((a, b) => a.name.localeCompare(b.name));
                    resolve(models);
                }
                catch {
                    resolve([]);
                }
            });
        }).on('error', () => resolve([]));
    });
});
// IPC Terminal node-pty management
electron_1.ipcMain.handle('terminal:spawn', (_, { id, shellPath, args, cwd, env }) => {
    const shellExec = shellPath || 'powershell.exe';
    const defaultEnv = {
        ...process.env,
        COLORTERM: 'truecolor',
        TERM: 'xterm-256color',
        ...env,
    };
    try {
        const ptyProcess = pty.spawn(shellExec, args || [], {
            name: 'xterm-color',
            cols: 80,
            rows: 24,
            cwd: cwd || process.env.USERPROFILE || 'C:\\',
            env: defaultEnv,
            useConpty: true, // Native Windows ConPTY support
        });
        ptyProcesses.set(id, ptyProcess);
        ptyProcess.onData((data) => {
            mainWindow?.webContents.send(`terminal:data-${id}`, data);
        });
        ptyProcess.onExit(({ exitCode, signal }) => {
            mainWindow?.webContents.send(`terminal:exit-${id}`, { exitCode, signal });
            ptyProcesses.delete(id);
        });
        return true;
    }
    catch (err) {
        console.error('Failed to spawn terminal process:', err);
        throw new Error(err.message || String(err));
    }
});
electron_1.ipcMain.handle('terminal:write', (_, { id, data }) => {
    const proc = ptyProcesses.get(id);
    if (proc) {
        proc.write(data);
        return true;
    }
    return false;
});
electron_1.ipcMain.handle('terminal:resize', (_, { id, cols, rows }) => {
    const proc = ptyProcesses.get(id);
    if (proc) {
        try {
            proc.resize(cols, rows);
            return true;
        }
        catch (e) {
            console.error('Resize failed', e);
        }
    }
    return false;
});
electron_1.ipcMain.handle('terminal:kill', (_, id) => {
    const proc = ptyProcesses.get(id);
    if (proc) {
        try {
            proc.kill();
        }
        catch (e) { }
        ptyProcesses.delete(id);
        return true;
    }
    return false;
});
// File Explorer Handlers
electron_1.ipcMain.handle('file:list', async (_, dirPath) => {
    try {
        const items = await fs_1.default.promises.readdir(dirPath, { withFileTypes: true });
        return items.map((item) => ({
            name: item.name,
            path: path_1.default.join(dirPath, item.name),
            isDir: item.isDirectory(),
        }));
    }
    catch (err) {
        throw new Error(`Failed listing files: ${err.message}`);
    }
});
electron_1.ipcMain.handle('file:open-external', async (_, itemPath) => {
    try {
        await electron_1.shell.openPath(itemPath);
        return true;
    }
    catch (err) {
        throw new Error(`Failed to open path: ${err.message}`);
    }
});
// Git Integration via Simple CLI commands
const execPromise = (cmd, cwd) => {
    return new Promise((resolve, reject) => {
        (0, child_process_1.exec)(cmd, { cwd }, (err, stdout, stderr) => {
            if (err) {
                reject(stderr || err.message);
            }
            else {
                resolve(stdout.trim());
            }
        });
    });
};
electron_1.ipcMain.handle('git:status', async (_, dirPath) => {
    try {
        // Check if Git repo
        const isRepo = await execPromise('git rev-parse --is-inside-work-tree', dirPath).catch(() => 'false');
        if (isRepo !== 'true')
            return { isRepo: false };
        const branch = await execPromise('git branch --show-current', dirPath);
        const statusOutput = await execPromise('git status --porcelain', dirPath);
        const modified = [];
        const untracked = [];
        statusOutput.split('\n').forEach((line) => {
            if (!line)
                return;
            const mode = line.substring(0, 2);
            const filePath = line.substring(3);
            if (mode.includes('?') || mode.includes('U')) {
                untracked.push(filePath);
            }
            else {
                modified.push(filePath);
            }
        });
        return {
            isRepo: true,
            branch,
            modified,
            untracked,
        };
    }
    catch (e) {
        return { isRepo: false };
    }
});
electron_1.ipcMain.handle('git:action', async (_, { dirPath, action, args }) => {
    let cmd = `git ${action}`;
    if (args && args.length > 0) {
        cmd += ` ${args.join(' ')}`;
    }
    try {
        const res = await execPromise(cmd, dirPath);
        return { success: true, output: res };
    }
    catch (err) {
        return { success: false, error: err.toString() };
    }
});
