import React, { useEffect, useState } from 'react';
import { useStore } from '../store';
import { GitBranch, RefreshCw, ArrowDown, ArrowUp, Check } from 'lucide-react';

export const GitPanel: React.FC = () => {
  const { currentProjectPath } = useStore();
  const [gitData, setGitData] = useState<{
    isRepo: boolean;
    branch?: string;
    modified?: string[];
    untracked?: string[];
  }>({ isRepo: false });

  const [commitMessage, setCommitMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [gitOutput, setGitOutput] = useState<string | null>(null);

  const fetchGitStatus = async () => {
    if (!(window as any).electronAPI) return;
    try {
      const status = await (window as any).electronAPI.gitStatus(currentProjectPath);
      setGitData(status);
    } catch (e) {
      setGitData({ isRepo: false });
    }
  };

  useEffect(() => {
    fetchGitStatus();
    const interval = setInterval(fetchGitStatus, 7000);
    return () => clearInterval(interval);
  }, [currentProjectPath]);

  const handleGitAction = async (action: string, args: string[] = []) => {
    if (!(window as any).electronAPI || loading) return;
    setLoading(true);
    setGitOutput(null);
    try {
      const res = await (window as any).electronAPI.gitAction(currentProjectPath, action, args);
      if (res.success) {
        setGitOutput(`Success: ${res.output}`);
        fetchGitStatus();
      } else {
        setGitOutput(`Error: ${res.error}`);
      }
    } catch (err: any) {
      setGitOutput(`Exception: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleCommit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commitMessage.trim()) return;
    setLoading(true);
    try {
      const addRes = await (window as any).electronAPI.gitAction(currentProjectPath, 'add', ['.']);
      if (!addRes.success) {
        setGitOutput(`Add failed: ${addRes.error}`);
        setLoading(false);
        return;
      }

      const commitRes = await (window as any).electronAPI.gitAction(currentProjectPath, 'commit', [
        '-m',
        `"${commitMessage}"`,
      ]);

      if (commitRes.success) {
        setCommitMessage('');
        setGitOutput(`Committed successfully!`);
        fetchGitStatus();
      } else {
        setGitOutput(`Commit failed: ${commitRes.error}`);
      }
    } catch (err: any) {
      setGitOutput(`Exception: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  if (!gitData.isRepo) {
    return (
      <div className="flex flex-col items-center justify-center p-6 text-center text-xs text-muted-foreground gap-3.5 h-full font-sans">
        <GitBranch className="w-8 h-8 text-muted-foreground/40 animate-pulse" />
        <span className="max-w-[180px] leading-snug">Not a git repository.</span>
        <button
          onClick={() => handleGitAction('init')}
          className="px-5 py-2 bg-primary text-primary-foreground font-semibold rounded-full mt-1 hover:opacity-90 shadow transition"
        >
          Initialize Repository
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 text-xs h-full font-sans">
      {/* Branch Header */}
      <div className="flex items-center justify-between bg-card p-3 border border-border rounded-md">
        <div className="flex items-center gap-1.5 min-w-0">
          <GitBranch className="w-4 h-4 text-primary flex-shrink-0" />
          <span className="font-mono font-semibold truncate text-foreground">{gitData.branch}</span>
        </div>
        <button
          onClick={fetchGitStatus}
          disabled={loading}
          className="p-1 hover:bg-muted rounded text-muted-foreground hover:text-foreground transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Sync Buttons */}
      <div className="grid grid-cols-3 gap-2">
        <button
          onClick={() => handleGitAction('pull')}
          disabled={loading}
          className="flex items-center justify-center gap-1 py-2 bg-card border border-border rounded-md hover:bg-muted transition text-foreground font-medium"
        >
          <ArrowDown className="w-3.5 h-3.5 text-blue-500" />
          <span>Pull</span>
        </button>
        <button
          onClick={() => handleGitAction('push')}
          disabled={loading}
          className="flex items-center justify-center gap-1 py-2 bg-card border border-border rounded-md hover:bg-muted transition text-foreground font-medium"
        >
          <ArrowUp className="w-3.5 h-3.5 text-purple-500" />
          <span>Push</span>
        </button>
        <button
          onClick={() => handleGitAction('fetch')}
          disabled={loading}
          className="flex items-center justify-center gap-1 py-2 bg-card border border-border rounded-md hover:bg-muted transition text-foreground font-medium"
        >
          <RefreshCw className="w-3.5 h-3.5 text-emerald-500" />
          <span>Fetch</span>
        </button>
      </div>

      {/* Changes list */}
      <div className="flex-1 flex flex-col min-h-[150px] gap-2.5">
        <span className="font-semibold font-mono text-[9px] tracking-wider text-muted-foreground uppercase">CHANGES ({((gitData.modified?.length || 0) + (gitData.untracked?.length || 0))})</span>
        <div className="flex-1 overflow-y-auto border border-border bg-card rounded-md p-2 max-h-[200px] scrollbar-none flex flex-col gap-1.5">
          {gitData.modified?.map((file) => (
            <div key={file} className="flex items-center justify-between text-foreground font-mono text-[10px] bg-muted/30 px-2 py-1 rounded">
              <span className="truncate mr-2">{file}</span>
              <span className="text-amber-500 font-semibold flex-shrink-0">M</span>
            </div>
          ))}
          {gitData.untracked?.map((file) => (
            <div key={file} className="flex items-center justify-between text-foreground font-mono text-[10px] bg-muted/30 px-2 py-1 rounded">
              <span className="truncate mr-2">{file}</span>
              <span className="text-emerald-500 font-semibold flex-shrink-0">U</span>
            </div>
          ))}
          {(!gitData.modified?.length && !gitData.untracked?.length) && (
            <span className="text-xs text-muted-foreground italic p-2 text-center my-auto">Workspace clean.</span>
          )}
        </div>
      </div>

      {/* Commit Form */}
      <form onSubmit={handleCommit} className="flex flex-col gap-2 border-t border-border pt-3">
        <textarea
          placeholder="Commit message..."
          value={commitMessage}
          onChange={(e) => setCommitMessage(e.target.value)}
          rows={2}
          className="w-full px-3 py-2 bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring text-xs resize-none scrollbar-none"
        />
        <button
          type="submit"
          disabled={loading || !commitMessage.trim()}
          className="w-full flex items-center justify-center gap-1.5 py-2 bg-primary text-primary-foreground font-semibold rounded-full hover:opacity-90 disabled:opacity-40 shadow transition active:scale-95 duration-100"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Stage & Commit All</span>
        </button>
      </form>

      {/* Action logs output */}
      {gitOutput && (
        <div className="p-3 border border-border bg-muted/40 text-[10px] font-mono rounded-md max-h-[80px] overflow-y-auto scrollbar-none break-all text-muted-foreground">
          {gitOutput}
        </div>
      )}
    </div>
  );
};
