# OneTermi

A Windows terminal emulator that combines CMD, PowerShell, PowerShell Core, Git Bash, and WSL in one application. Built with Electron, React, and TypeScript.

---

## Table of contents

- [What is OneTermi?](#what-is-onetermi)
- [Screenshots](#screenshots)
- [Tech stack](#tech-stack)
- [Features](#features)
  - [Multi-tab terminal](#multi-tab-terminal)
  - [Split-pane system](#split-pane-system)
  - [Shell auto-detection](#shell-auto-detection)
  - [Projects panel](#projects-panel)
  - [Command history and favorites](#command-history-and-favorites)
  - [File explorer](#file-explorer)
  - [Git integration](#git-integration)
  - [AI assistant](#ai-assistant)
  - [Theming system](#theming-system)
  - [Settings](#settings)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Getting started](#getting-started)
- [Available scripts](#available-scripts)
- [Configuration](#configuration)
- [Building the installer](#building-the-installer)
- [Roadmap](#roadmap)
- [License](#license)

---

## What is OneTermi?

OneTermi (internally called "TerminalHub") is a desktop terminal wrapper that consolidates multiple Windows command-line shells into one GUI. Instead of juggling separate windows for CMD, PowerShell, Git Bash, and WSL, OneTermi gives you tabs and split panes, project bookmarks to open terminals in specific directories, a file explorer sidebar, Git integration with branch status and commit UI, an AI assistant powered by Google Gemini, OpenRouter, or NVIDIA NIM for command help, and 9 built-in themes including Dracula, One Dark, VS Code, and Vercel-inspired designs.

It is an alternative to Windows Terminal, Hyper, Warp, and Tabby.

---

## Tech stack

| Layer | Technology |
|---|---|
| Desktop shell | Electron v31 (Chromium + Node.js) |
| Frontend UI | React 18 + TypeScript |
| Styling | Tailwind CSS 3.4 with CSS custom properties |
| State management | Zustand v4 |
| Terminal renderer | xterm.js v5.3 with FitAddon + WebGL |
| Native shell bridge | `@lydell/node-pty` (Windows ConPTY) |
| Icons | lucide-react |
| Build tooling | Vite 5 (renderer), TypeScript compiler (main) |
| Packaging | electron-builder + NSIS installer |
| Fonts | Fira Code, JetBrains Mono, Inter |
| AI integration | Google Gemini, OpenRouter, NVIDIA NIM (REST APIs) |

---

## Features

### Multi-tab terminal

Open unlimited tabs, each with its own shell session. Tabs are color-coded by shell type: blue for PowerShell, green for Git Bash, orange for WSL, and gray for CMD.

Tabs support inline renaming, duplication, and a right-click context menu with options to rename, duplicate, split, or close. The window uses a custom frameless title bar.

### Split-pane system

Split any terminal pane vertically or horizontally. The pane system uses a recursive binary tree data structure, so any pane can be split further. Drag dividers to resize panes (ratio clamped between 15% and 85%), and close individual panes with their own close button.

### Shell auto-detection

On startup, OneTermi detects which shells are installed on your system: Command Prompt (`cmd.exe`), Windows PowerShell (`powershell.exe`), PowerShell Core 7 (`pwsh.exe`), Git Bash (checks common install paths), and WSL (`wsl.exe`).

The first tab opens with your configured startup shell.

### Projects panel

Save project bookmarks with a name and directory path. Browse folders via the native OS folder picker dialog. Click a project to open a terminal in that directory. Delete projects you no longer need.

### Command history and favorites

Every command you execute is recorded (up to 200 items) with a timestamp, working directory, and shell name. Save frequently-used commands as "Favorites" with a custom name. Re-run any history item or favorite with a single click; it writes directly to the active terminal.

### File explorer

A browsable directory tree in the sidebar with breadcrumb navigation (click any path segment to jump back), file-type-aware icons (JS/TS, JSON, Markdown, Python, Rust, Go, config files), filter/search for large directories, an "Open Terminal Here" button on any folder, and the ability to open files externally via the OS.

### Git integration

A dedicated Git panel showing the current branch name, modified (M) and untracked (U) files in a changes list, Pull/Push/Fetch buttons, a commit form where you type a message and click "Stage & Commit All" (runs `git add .` then `git commit`), auto-refreshing status every 7 seconds, and an "Initialize Repository" button when not in a git repo.

### AI assistant

An AI chat panel with three provider options: Google Gemini (3.5 Flash, 2.5 Flash, 2.5 Pro, 2.0 Flash), OpenRouter (dynamically fetched free models), and NVIDIA NIM (Llama, Mistral, Gemma).

Features include API key management per provider, vision/multimodal support (image paste into chat), code block parsing with copy-to-clipboard and "insert into terminal" buttons, context-aware quick prompts (Fix error, List files, Git status, Navigate here), a "Caveman mode" toggle for compressed AI responses, and a system prompt scoped to terminal/CLI/command-line assistance.

### Theming system

9 built-in themes implemented as CSS custom properties with HSL values: Cursor Dark, Cursor Light, Vercel Dark, Vercel Light, Standard Dark, Light, Dracula, One Dark, and VS Code.

Dynamic theme switching applies to both the UI and the xterm.js terminal renderer. Custom scrollbars, mesh gradient backgrounds, and xterm overrides create the overall aesthetic.

### Settings

A settings modal with font size (8-32, with +/- buttons), font family (configurable, defaults to Fira Code/JetBrains Mono/Consolas), cursor style (bar, block, underline), theme selection, startup shell and startup directory, and full AI provider configuration (provider, API key, model, endpoint).

All settings are persisted to disk as JSON in `%APPDATA%`.

---

## Architecture

OneTermi follows a classic Electron two-process architecture:

```
┌─────────────────────────────────────────────────────┐
│                  Renderer Process                    │
│  React SPA: Tabs, Panes, Sidebar, AI, Git, Explorer │
│  Zustand Store ←→ xterm.js Terminals                │
└──────────────────────┬──────────────────────────────┘
                       │ IPC (contextBridge)
┌──────────────────────┴──────────────────────────────┐
│                   Main Process                       │
│  Node.js: Window management, PTY spawning, file I/O  │
│  node-pty → Windows ConPTY → CMD/PowerShell/Git/WSL  │
└─────────────────────────────────────────────────────┘
```

1. **Main process** (`src/main/main.ts`) runs in Node.js. It creates a frameless BrowserWindow, spawns shell processes via `node-pty` (using Windows ConPTY), manages PTY lifecycle (spawn, write, resize, kill), handles IPC for window controls, settings persistence, shell detection, file listing, git operations, and OpenRouter model fetching. It cleans up all PTY processes on window close.

2. **Preload** (`src/main/preload.ts`) is a security bridge that exposes `window.electronAPI` via `contextBridge`. All IPC communication goes through typed invoke/on handlers.

3. **Renderer process** (`src/renderer/`) is a React SPA. The Zustand store manages all application state (tabs, panes, projects, favorites, history, settings). Settings are debounced-saved to disk (300ms debounce). Terminal instances use xterm.js with FitAddon for responsive sizing. A `ResizeObserver` plus `requestAnimationFrame` pattern ensures smooth pane resizing. The split pane system uses a recursive binary tree data structure.

---

## Project structure

```
OneTermi/
├── dist/                          # Built output
│   ├── main/                      # Compiled Electron main process JS
│   ├── renderer/                  # Compiled Vite/React bundle
│   └── OneTermi Setup 1.0.0.exe   # NSIS installer
├── src/
│   ├── main/                      # Electron Main Process
│   │   ├── main.ts                # App entry: window creation, IPC, node-pty, Git/file APIs
│   │   └── preload.ts             # Secure context bridge (electronAPI)
│   └── renderer/                  # React UI (Renderer Process)
│       ├── main.tsx               # React root mount
│       ├── App.tsx                # Main layout: title bar, tab bar, split panes, settings modal
│       ├── index.css              # Theme definitions (9 themes), Tailwind directives, xterm styles
│       ├── store.ts               # Zustand store: tabs, panes, projects, favorites, history, settings
│       └── components/
│           ├── AIAssistant.tsx    # AI chat panel (Gemini/OpenRouter/NVIDIA)
│           ├── FileExplorer.tsx   # Browsable file tree with breadcrumb navigation
│           ├── GitPanel.tsx       # Git status, branch info, pull/push/fetch/commit UI
│           ├── Sidebar.tsx        # Activity bar + collapsible sidebar
│           └── TerminalView.tsx   # xterm.js terminal instance with resize observer
├── scripts/
│   └── dev.js                     # Dev orchestrator: compiles main.ts, starts Vite + tsc watch, launches Electron
├── PRD/
│   ├── prd.txt                    # Original Product Requirements Document
│   └── CLAUDEPRD.txt              # Refined PRD with milestones and architecture
├── index.html                     # HTML entry point (loads fonts, mounts React)
├── package.json                   # Dependencies, scripts, electron-builder config
├── tailwind.config.js             # Tailwind theme with HSL CSS variable color system
├── tsconfig.json                  # TypeScript config for renderer
├── tsconfig.main.json             # TypeScript config for main process
├── vite.config.ts                 # Vite config with React plugin and path aliases
└── postcss.config.js              # PostCSS with Tailwind + Autoprefixer
```

---

## Prerequisites

To compile native C++ dependencies (`node-pty` for ConPTY) on Windows, your environment needs:

1. Node.js v18 or later (tested on v24)
2. Python v3.9+ (needed by node-gyp for native module compilation)
3. Visual C++ Build Tools. Install via Visual Studio Installer (check "Desktop development with C++" workload) or `npm install --global windows-build-tools` (run as Administrator).

---

## Getting started

### 1. Install dependencies

```powershell
npm install
```

This triggers `@electron/rebuild` automatically via the `postinstall` script to compile native C++ modules against the active Electron runtime.

### 2. Launch development mode

```powershell
npm run dev
```

This runs the dev orchestrator (`scripts/dev.js`) which compiles the main process TypeScript, starts the Vite dev server with HMR, and launches Electron with developer tools enabled.

### 3. Rebuild native modules (if Electron version changes)

```powershell
npm run rebuild
```

### 4. Build and package the installer

```powershell
npm run package
```

The NSIS installer will be output to `dist/OneTermi Setup 1.0.0.exe`.

---

## Available scripts

| Script | Description |
|---|---|
| `npm run dev` | Start development mode (Vite + tsc watch + Electron) |
| `npm run build` | Compile main process TS + renderer TS + Vite production build |
| `npm run rebuild` | Manually rebuild native modules with electron-rebuild |
| `npm run package` | Full build + create NSIS installer via electron-builder |
| `npm run postinstall` | Automatically runs electron-rebuild after npm install |

---

## Configuration

### Electron Builder

The `package.json` contains the electron-builder configuration:

- App ID: `com.onetermi.app`
- Target: NSIS installer
- ASAR unpacking: `node-pty` is excluded from ASAR for native module compatibility
- Shortcuts: Desktop and Start Menu shortcuts are created during install
- Custom install directory: Users can choose where to install

### Tailwind CSS

The `tailwind.config.js` defines an HSL CSS variable-based color system with custom font families (Geist, JetBrains Mono, Fira Code). All themes are defined as CSS custom properties in `index.css` using `[data-theme='...']` selectors.

### TypeScript

Two TypeScript configs:

- `tsconfig.json` for the renderer process (ESNext, React JSX, bundler module resolution, `@/*` path alias)
- `tsconfig.main.json` for the main process (CommonJS, ES2022, outputs to `dist/main/`)

---

## Building the installer

The full build pipeline:

1. Compiles `src/main/main.ts` to `dist/main/main.js`
2. Compiles `src/renderer/` via Vite to `dist/renderer/`
3. Packages everything with electron-builder
4. Outputs `dist/OneTermi Setup 1.0.0.exe` (NSIS installer)

The installer creates desktop and start menu shortcuts, lets the user choose an installation directory, and is a self-contained executable (~80MB target).

---

## Roadmap

Planned features from the PRD: SSH session management, Docker container integration, Kubernetes cluster management, plugin/extension system, cloud sync for settings and favorites, custom keyboard shortcuts, package manager integration, search across terminal output, notification system, and code signing for the installer.

---

## License

MIT
