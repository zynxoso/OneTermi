# TerminalHub

TerminalHub is a modern, high-performance, and production-ready Windows terminal wrapper that merges command-line shells (CMD, PowerShell, Git Bash, WSL) into a single installable desktop GUI.

Designed for developers, system administrators, and power users, TerminalHub delivers tabs, split-pane configurations, project workspace loading, favorite command utilities, local shell history tracking, Git branch integration, and an inline AI assistant.

---

## Technical Stack

* **Shell Engine**: `node-pty` (hooks native Windows ConPTY)
* **Terminal Renderer**: `xterm.js` + WebGL hardware acceleration
* **App Wrapper**: `Electron` (Main process + Preload + Sandboxed React UI)
* **Frontend**: `React` + `TypeScript` + `Tailwind CSS`
* **State Management**: `Zustand` (minimal, reactive store)
* **Package/Installer**: `electron-builder` + NSIS (.exe installer)

---

## Key Features

1. **Multi-Tab & Splits**: Open unlimited tabs; split panels horizontally and vertically recursively.
2. **Project Launcher**: Load specific directories with default shells and startup profiles.
3. **Workspace File Explorer**: View and browse active project workspace directories, launch terminal instances on selected sub-paths.
4. **Git Panel**: Visualise branch heads, diff counts, stage files, and run commits.
5. **AI Assistant Panel**: Built-in support for Gemini 1.5 Flash to write script sequences or explain shell errors.
6. **Themes & customisation**: Swap dark/light modes, Dracula, One Dark, or VS Code settings dynamically.

---

## Directory Structure

```
OneTermi/
├── dist/                     # Compiled JS outputs (main & renderer)
├── src/
│   ├── main/
│   │   ├── main.ts           # Electron main process (spawns node-pty & processes)
│   │   └── preload.ts        # Secure IPC context-bridge
│   └── renderer/
│       ├── components/
│       │   ├── AIAssistant.tsx   # AI Panel integrations
│       │   ├── FileExplorer.tsx  # Workspace navigation list
│       │   ├── GitPanel.tsx      # Git status / commit actions
│       │   ├── Sidebar.tsx       # Activites sidebar navigator
│       │   └── TerminalView.tsx  # xterm.js instance mount
│       ├── App.tsx           # Layout, Tab list, & Title bar
│       ├── index.css         # Theme styles & Tailwind directives
│       ├── main.tsx          # React renderer entrypoint
│       └── store.ts          # Zustand state management
├── index.html                # App window root template
├── package.json              # Project script runs and dependencies
├── tailwind.config.js        # Design customization mappings
├── tsconfig.json             # Global TS configuration
└── tsconfig.main.json        # Main process compiler config
```

---

## Prerequisites

To compile native C++ dependencies (`node-pty` for ConPTY) on Windows, your environment needs:
1. **Node.js**: v18 or later (tested on v24)
2. **Python**: v3.9+ (needed by node-gyp)
3. **Visual C++ Build Tools**: Can be installed via:
   - Visual Studio Installer (check "Desktop development with C++" workload).
   - Alternatively run `npm install --global windows-build-tools` (run as Administrator).

---

## Getting Started

### 1. Install dependencies
Run standard install. It will trigger `@electron/rebuild` to compile native C++ modules against the active Electron runtime:
```powershell
npm install
```

### 2. Launch Development Mode
Runs Vite compiler server in background and executes Electron:
```powershell
npm run dev
```

### 3. Rebuild Native Modules manually (If Node/Electron version updates)
If you update your Electron dependency, execute:
```powershell
npm run rebuild
```

### 4. Build and Package Installable `.exe`
Compiles both backend and frontend layers, and executes `electron-builder` to write a self-signed setup executable inside `dist/`:
```powershell
npm run package
```
The output installer file will be located at: `dist/TerminalHub-Setup.exe` (or similar).
