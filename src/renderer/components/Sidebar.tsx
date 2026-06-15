import React from 'react';
import { useStore } from '../store';
import {
  FolderKanban,
  History,
  FolderOpen,
  GitBranch,
  Bot,
  Settings,
  ChevronLeft,
  Plus,
  Play,
  Trash2,
  X,
  Clock,
  Star,
  TerminalSquare
} from 'lucide-react';
import { FileExplorer } from './FileExplorer';
import { GitPanel } from './GitPanel';
import { AIAssistant } from './AIAssistant';

interface SidebarProps {
  onOpenSettings: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ onOpenSettings }) => {
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  const activeSidebarTab = useStore((s) => s.activeSidebarTab);
  const setSidebarOpen = useStore((s) => s.setSidebarOpen);
  const setSidebarTab = useStore((s) => s.setSidebarTab);
  const projects = useStore((s) => s.projects);
  const addProject = useStore((s) => s.addProject);
  const deleteProject = useStore((s) => s.deleteProject);
  const addTab = useStore((s) => s.addTab);
  const history = useStore((s) => s.history);
  const clearHistory = useStore((s) => s.clearHistory);
  const favorites = useStore((s) => s.favorites);
  const addFavorite = useStore((s) => s.addFavorite);
  const deleteFavorite = useStore((s) => s.deleteFavorite);

  const [newProjName, setNewProjName] = React.useState('');
  const [newProjPath, setNewProjPath] = React.useState('');
  const [newFavName, setNewFavName] = React.useState('');
  const [newFavCmd, setNewFavCmd] = React.useState('');
  const [showAddForm, setShowAddForm] = React.useState(false);

  const handleBrowseFolder = async () => {
    const api = (window as any).electronAPI;
    if (!api?.pickFolder) return;
    const folder = await api.pickFolder();
    if (!folder) return;
    setNewProjPath(folder);
    // Auto-fill name from folder basename if empty
    if (!newProjName) {
      const folderName = folder.split(/[/\\]/).pop() || '';
      setNewProjName(folderName);
    }
  };

  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName || !newProjPath) return;
    addProject({
      name: newProjName,
      path: newProjPath,
      shellPath: 'powershell.exe',
      args: [],
    });
    setNewProjName('');
    setNewProjPath('');
  };

  const handleAddFavorite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFavName || !newFavCmd) return;
    addFavorite({
      name: newFavName,
      command: newFavCmd,
    });
    setNewFavName('');
    setNewFavCmd('');
    setShowAddForm(false);
  };

  const runCommandInActiveTab = (cmd: string) => {
    const activeTab = useStore.getState().tabs.find(
      (t) => t.id === useStore.getState().activeTabId
    );
    if (activeTab && (window as any).electronAPI) {
      (window as any).electronAPI.writeTerminal(activeTab.activePaneId, `${cmd}\n`);
    }
  };

  const menuItems = [
    { id: 'projects', icon: FolderKanban, label: 'Projects' },
    { id: 'history', icon: History, label: 'History & Favorites' },
    { id: 'explorer', icon: FolderOpen, label: 'Explorer' },
    { id: 'git', icon: GitBranch, label: 'Git Control' },
    { id: 'ai', icon: Bot, label: 'AI Helper' },
  ] as const;

  return (
    <div className="flex h-full border-r border-border bg-card select-none">
      {/* Activity Bar (Far Left Icon strip) */}
      <div className="w-14 h-full flex flex-col items-center justify-between py-4 border-r border-border bg-card/60">
        <div className="flex flex-col gap-3 w-full px-2">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSidebarTab === item.id && sidebarOpen;
            return (
              <button
                key={item.id}
                onClick={() => {
                  if (activeSidebarTab === item.id && sidebarOpen) {
                    setSidebarOpen(false);
                  } else {
                    setSidebarTab(item.id);
                    setSidebarOpen(true);
                  }
                }}
                title={item.label}
                className={`relative p-3 rounded-lg flex items-center justify-center transition-all duration-200 ${
                  isActive
                    ? 'text-accent bg-accent/10'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                {isActive && <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 bg-accent rounded-full" />}
                <Icon className="w-4 h-4" />
              </button>
            );
          })}
        </div>

        {/* Settings button */}
        <div className="w-full px-2">
          <button
            onClick={onOpenSettings}
            title="Settings"
            className="p-3 w-full rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Sidebar Panel Content (Collapsible) */}
      <div
        className={`h-full bg-card flex flex-col transition-all duration-300 ease-in-out border-r border-border overflow-hidden ${
          sidebarOpen ? 'w-64' : 'w-0 border-r-0'
        }`}
      >
        <div className="flex-1 flex flex-col h-full min-w-[256px]">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-card/40">
            <span className="font-semibold font-mono text-[10px] tracking-wider uppercase text-muted-foreground">
              {activeSidebarTab === 'projects' && 'Projects'}
              {activeSidebarTab === 'history' && 'History & Favs'}
              {activeSidebarTab === 'explorer' && 'File Explorer'}
              {activeSidebarTab === 'git' && 'Git Integration'}
              {activeSidebarTab === 'ai' && 'AI Assistant'}
            </span>
            <button
              onClick={() => setSidebarOpen(false)}
              className="p-1 text-muted-foreground hover:text-foreground hover:bg-muted rounded transition"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Body Content */}
          <div className="flex-1 overflow-y-auto p-4 scrollbar-none">
            {/* PROJECTS VIEW */}
            {activeSidebarTab === 'projects' && (
              <div className="flex flex-col gap-5 h-full">
                {/* Add project header */}
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold font-mono tracking-wider text-muted-foreground uppercase flex items-center gap-1.5">
                    <FolderKanban className="w-3 h-3" /> Projects
                  </span>
                  <button
                    onClick={() => setShowAddForm(!showAddForm)}
                    className={`p-1 rounded transition ${showAddForm ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-muted'}`}
                  >
                    {showAddForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {showAddForm && (
                  <form onSubmit={handleAddProject} className="flex flex-col gap-2 bg-card border border-border rounded-md p-2.5">
                    <input
                      type="text"
                      placeholder="Project Name"
                      value={newProjName}
                      onChange={(e) => setNewProjName(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-[11px] bg-background border border-border rounded text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleBrowseFolder}
                      className="w-full px-2.5 py-1.5 text-[11px] bg-background border border-border rounded text-left font-mono truncate transition hover:border-accent/40"
                    >
                      {newProjPath ? <span className="text-foreground">{newProjPath.split(/[/\\]/).pop()}</span> : <span className="text-muted-foreground">+ Browse Folder...</span>}
                    </button>
                    {newProjPath && (
                      <span className="text-[9px] font-mono text-muted-foreground/60 truncate -mt-1">{newProjPath}</span>
                    )}
                    <button
                      type="submit"
                      disabled={!newProjName || !newProjPath}
                      className="w-full py-1.5 text-[11px] bg-accent text-accent-foreground rounded font-medium hover:opacity-90 transition disabled:opacity-30"
                    >
                      Add Project
                    </button>
                  </form>
                )}

                {/* Project list */}
                <div className="flex flex-col gap-1">
                  {projects.length === 0 ? (
                    <span className="text-[11px] text-muted-foreground/60 italic pl-1">No projects saved.</span>
                  ) : (
                    projects.map((proj) => {
                      return (
                        <div
                          key={proj.id}
                          className="group flex items-center gap-2 p-2 bg-card border border-border rounded hover:border-accent/30 transition cursor-pointer"
                          onClick={() => {
                            useStore.getState().setProjectPath(proj.path);
                            addTab(proj.shellPath, proj.args, proj.path);
                          }}
                        >
                          <div className="flex-shrink-0 p-1.5 bg-accent/10 text-accent rounded">
                            <FolderOpen className="w-3.5 h-3.5" />
                          </div>
                          <div className="flex flex-col overflow-hidden flex-1 min-w-0">
                            <span className="text-[11px] font-medium text-foreground truncate">{proj.name}</span>
                            <span className="text-[9px] text-muted-foreground font-mono truncate">{proj.path}</span>
                          </div>
                          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition flex-shrink-0">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                useStore.getState().setProjectPath(proj.path);
                                addTab(proj.shellPath, proj.args, proj.path);
                              }}
                              className="p-0.5 text-muted-foreground hover:text-accent rounded transition"
                              title="Open terminal"
                            >
                              <TerminalSquare className="w-3 h-3" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteProject(proj.id);
                              }}
                              className="p-0.5 text-muted-foreground hover:text-destructive rounded transition"
                              title="Remove project"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* HISTORY & FAVORITES VIEW */}
            {activeSidebarTab === 'history' && (
              <div className="flex flex-col gap-5">
                {/* Favorites */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold font-mono tracking-wider text-muted-foreground uppercase flex items-center gap-1.5">
                      <Star className="w-3 h-3" /> Favorites
                    </span>
                    <button
                      onClick={() => setShowAddForm(!showAddForm)}
                      className={`p-1 rounded transition ${showAddForm ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-muted'}`}
                      title={showAddForm ? 'Cancel' : 'Add favorite'}
                    >
                      {showAddForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  {showAddForm && (
                    <form onSubmit={handleAddFavorite} className="flex flex-col gap-2 bg-card border border-border rounded-md p-2.5">
                      <input
                        type="text"
                        placeholder="Name / Alias"
                        value={newFavName}
                        onChange={(e) => setNewFavName(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-[11px] bg-background border border-border rounded text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
                        autoFocus
                      />
                      <input
                        type="text"
                        placeholder="Command (e.g. npm run dev)"
                        value={newFavCmd}
                        onChange={(e) => setNewFavCmd(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-[11px] bg-background border border-border rounded text-foreground focus:outline-none focus:ring-1 focus:ring-accent font-mono"
                      />
                      <button
                        type="submit"
                        disabled={!newFavName || !newFavCmd}
                        className="w-full py-1.5 text-[11px] bg-accent text-accent-foreground rounded font-medium hover:opacity-90 transition disabled:opacity-30"
                      >
                        Save
                      </button>
                    </form>
                  )}

                  <div className="flex flex-col gap-1">
                    {favorites.length === 0 && !showAddForm ? (
                      <span className="text-[11px] text-muted-foreground/60 italic pl-1">No favorites yet.</span>
                    ) : (
                      favorites.map((fav) => (
                        <div
                          key={fav.id}
                          className="group flex items-center gap-2 p-2 bg-card border border-border rounded hover:border-accent/30 transition"
                        >
                          <button
                            onClick={() => runCommandInActiveTab(fav.command)}
                            className="flex-shrink-0 p-1 bg-accent/10 text-accent rounded hover:bg-accent/20 transition"
                            title="Run in terminal"
                          >
                            <Play className="w-3 h-3" />
                          </button>
                          <div className="flex flex-col overflow-hidden flex-1 min-w-0 cursor-pointer" onClick={() => runCommandInActiveTab(fav.command)}>
                            <span className="text-[11px] font-medium text-foreground truncate">{fav.name}</span>
                            <span className="text-[10px] text-muted-foreground font-mono truncate">{fav.command}</span>
                          </div>
                          <button
                            onClick={(e) => { e.stopPropagation(); deleteFavorite(fav.id); }}
                            className="opacity-0 group-hover:opacity-100 p-0.5 text-muted-foreground hover:text-destructive rounded transition flex-shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* History */}
                <div className="flex flex-col gap-2 border-t border-border pt-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold font-mono tracking-wider text-muted-foreground uppercase flex items-center gap-1.5">
                      <Clock className="w-3 h-3" /> History
                    </span>
                    {history.length > 0 && (
                      <button
                        onClick={clearHistory}
                        className="text-[10px] px-1.5 py-0.5 text-muted-foreground hover:text-destructive hover:bg-muted rounded transition font-mono"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="flex flex-col gap-1 max-h-[300px] overflow-y-auto scrollbar-none">
                    {history.length === 0 ? (
                      <span className="text-[11px] text-muted-foreground/60 italic pl-1">No commands run yet.</span>
                    ) : (
                      history.map((hist) => {
                        const time = new Date(hist.timestamp);
                        const timeStr = time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                        return (
                          <div
                            key={hist.id}
                            className="group flex items-center gap-2 p-2 bg-card border border-border rounded hover:border-accent/30 cursor-pointer transition"
                            onClick={() => runCommandInActiveTab(hist.command)}
                            title={`${hist.cwd} — ${time.toLocaleString()}`}
                          >
                            <span className="text-[9px] font-mono text-muted-foreground/50 flex-shrink-0 w-10 text-right">{timeStr}</span>
                            <span className="text-[11px] font-mono text-foreground truncate flex-1">{hist.command}</span>
                            <button
                              onClick={(e) => { e.stopPropagation(); runCommandInActiveTab(hist.command); }}
                              className="opacity-0 group-hover:opacity-100 flex-shrink-0 p-0.5 text-accent hover:text-accent-foreground hover:bg-accent rounded transition"
                              title="Re-run"
                            >
                              <Play className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* FILE EXPLORER VIEW */}
            {activeSidebarTab === 'explorer' && <FileExplorer />}

            {/* GIT INTEGRATION VIEW */}
            {activeSidebarTab === 'git' && <GitPanel />}

            {/* AI ASSISTANT VIEW */}
            {activeSidebarTab === 'ai' && <AIAssistant />}
          </div>
        </div>
      </div>
    </div>
  );
};
