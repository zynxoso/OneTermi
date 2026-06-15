import { app, BrowserWindow, ipcMain, shell, dialog } from 'electron';
import path from 'path';
import fs from 'fs';
import * as pty from '@lydell/node-pty';
import { exec } from 'child_process';
import https from 'https';

let mainWindow: BrowserWindow | null = null;
const ptyProcesses = new Map<string, pty.IPty>();

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

// Helper to get settings path
const getSettingsPath = () => {
  const userDataPath = app.getPath('userData');
  return path.join(userDataPath, 'settings.json');
};

// Auto-detect Windows Shells
const detectShells = () => {
  const shellsList = [
    { name: 'Command Prompt', path: 'cmd.exe', args: [] },
    { name: 'Windows PowerShell', path: 'powershell.exe', args: ['-NoLogo'] },
  ];

  // PowerShell Core
  const pwshPath = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'PowerShell\\7\\pwsh.exe');
  if (fs.existsSync(pwshPath)) {
    shellsList.push({ name: 'PowerShell Core', path: pwshPath, args: ['-NoLogo'] });
  }

  // Git Bash paths
  const gitBashPaths = [
    'C:\\Program Files\\Git\\bin\\bash.exe',
    'C:\\Program Files\\Git\\git-bash.exe',
    path.join(process.env.LocalAppData || '', 'Programs\\Git\\bin\\bash.exe'),
  ];
  for (const bashPath of gitBashPaths) {
    if (fs.existsSync(bashPath)) {
      shellsList.push({ name: 'Git Bash', path: bashPath, args: ['--login'] });
      break;
    }
  }

  // WSL
  const wslPath = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32\\wsl.exe');
  if (fs.existsSync(wslPath)) {
    shellsList.push({ name: 'WSL', path: wslPath, args: [] });
  }

  return shellsList;
};

// Create main window
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    title: 'OneTermi',
    frame: false, // Frameless for modern custom titlebar UI
    backgroundColor: '#1e1e24',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
    // Clean up all pty processes
    for (const proc of ptyProcesses.values()) {
      try {
        proc.kill();
      } catch (e) {}
    }
    ptyProcesses.clear();
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// IPC Window Controls
ipcMain.handle('window:minimize', () => {
  mainWindow?.minimize();
});

ipcMain.handle('window:maximize', () => {
  if (mainWindow?.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow?.maximize();
  }
});

ipcMain.handle('window:close', () => {
  mainWindow?.close();
});

// IPC Settings Store
ipcMain.handle('settings:load', () => {
  const p = getSettingsPath();
  if (fs.existsSync(p)) {
    try {
      return JSON.parse(fs.readFileSync(p, 'utf-8'));
    } catch (e) {
      return {};
    }
  }
  return {};
});

ipcMain.handle('settings:save', (_, settings) => {
  const p = getSettingsPath();
  const dir = path.dirname(p);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(p, JSON.stringify(settings, null, 2), 'utf-8');
  return true;
});

// IPC Shell Auto-detect
ipcMain.handle('shells:detect', () => {
  return detectShells();
});

ipcMain.handle('app:get-home-dir', () => {
  return app.getPath('home');
});

ipcMain.handle('folder:pick', async () => {
  const result = await dialog.showOpenDialog(mainWindow!, {
    properties: ['openDirectory'],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
});

ipcMain.handle('openrouter:models', async () => {
  return new Promise((resolve) => {
    https.get('https://openrouter.ai/api/v1/models', (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          const models = (parsed.data || [])
            .filter((m: any) => {
              const prompt = parseFloat(m.pricing?.prompt || '1');
              const completion = parseFloat(m.pricing?.completion || '1');
              return prompt === 0 && completion === 0;
            })
            .map((m: any) => ({
              id: m.id,
              name: m.name,
              contextLength: m.context_length,
            }))
            .sort((a: any, b: any) => a.name.localeCompare(b.name));
          resolve(models);
        } catch {
          resolve([]);
        }
      });
    }).on('error', () => resolve([]));
  });
});

// IPC Terminal node-pty management
ipcMain.handle('terminal:spawn', (_, { id, shellPath, args, cwd, env }) => {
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
  } catch (err: any) {
    console.error('Failed to spawn terminal process:', err);
    throw new Error(err.message || String(err));
  }
});

ipcMain.handle('terminal:write', (_, { id, data }) => {
  const proc = ptyProcesses.get(id);
  if (proc) {
    proc.write(data);
    return true;
  }
  return false;
});

ipcMain.handle('terminal:resize', (_, { id, cols, rows }) => {
  const proc = ptyProcesses.get(id);
  if (proc) {
    try {
      proc.resize(cols, rows);
      return true;
    } catch (e) {
      console.error('Resize failed', e);
    }
  }
  return false;
});

ipcMain.handle('terminal:kill', (_, id) => {
  const proc = ptyProcesses.get(id);
  if (proc) {
    try {
      proc.kill();
    } catch (e) {}
    ptyProcesses.delete(id);
    return true;
  }
  return false;
});

// File Explorer Handlers
ipcMain.handle('file:list', async (_, dirPath) => {
  try {
    const items = await fs.promises.readdir(dirPath, { withFileTypes: true });
    return items.map((item) => ({
      name: item.name,
      path: path.join(dirPath, item.name),
      isDir: item.isDirectory(),
    }));
  } catch (err: any) {
    throw new Error(`Failed listing files: ${err.message}`);
  }
});

ipcMain.handle('file:open-external', async (_, itemPath) => {
  try {
    await shell.openPath(itemPath);
    return true;
  } catch (err: any) {
    throw new Error(`Failed to open path: ${err.message}`);
  }
});

// Git Integration via Simple CLI commands
const execPromise = (cmd: string, cwd: string): Promise<string> => {
  return new Promise((resolve, reject) => {
    exec(cmd, { cwd }, (err, stdout, stderr) => {
      if (err) {
        reject(stderr || err.message);
      } else {
        resolve(stdout.trim());
      }
    });
  });
};

ipcMain.handle('git:status', async (_, dirPath) => {
  try {
    // Check if Git repo
    const isRepo = await execPromise('git rev-parse --is-inside-work-tree', dirPath).catch(() => 'false');
    if (isRepo !== 'true') return { isRepo: false };

    const branch = await execPromise('git branch --show-current', dirPath);
    const statusOutput = await execPromise('git status --porcelain', dirPath);

    const modified: string[] = [];
    const untracked: string[] = [];

    statusOutput.split('\n').forEach((line) => {
      if (!line) return;
      const mode = line.substring(0, 2);
      const filePath = line.substring(3);
      if (mode.includes('?') || mode.includes('U')) {
        untracked.push(filePath);
      } else {
        modified.push(filePath);
      }
    });

    return {
      isRepo: true,
      branch,
      modified,
      untracked,
    };
  } catch (e) {
    return { isRepo: false };
  }
});

ipcMain.handle('git:action', async (_, { dirPath, action, args }) => {
  let cmd = `git ${action}`;
  if (args && args.length > 0) {
    cmd += ` ${args.join(' ')}`;
  }
  try {
    const res = await execPromise(cmd, dirPath);
    return { success: true, output: res };
  } catch (err: any) {
    return { success: false, error: err.toString() };
  }
});
