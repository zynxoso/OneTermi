import React, { useEffect, useState, useMemo } from 'react';
import { useStore } from '../store';
import { Folder, File, ArrowLeft, Terminal, Search, ChevronRight, FileCode, FileJson, FileText, Settings } from 'lucide-react';

interface FileItem {
  name: string;
  path: string;
  isDir: boolean;
}

const fileIcon = (name: string) => {
  const ext = name.split('.').pop()?.toLowerCase();
  if (['js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs'].includes(ext || '')) return <FileCode className="w-3.5 h-3.5 text-yellow-400/70" />;
  if (['json'].includes(ext || '')) return <FileJson className="w-3.5 h-3.5 text-yellow-300/70" />;
  if (['md', 'txt', 'log'].includes(ext || '')) return <FileText className="w-3.5 h-3.5 text-blue-300/70" />;
  if (['yaml', 'yml', 'toml', 'ini', 'env'].includes(ext || '')) return <Settings className="w-3.5 h-3.5 text-muted-foreground/60" />;
  if (['py'].includes(ext || '')) return <FileCode className="w-3.5 h-3.5 text-green-400/70" />;
  if (['rs'].includes(ext || '')) return <FileCode className="w-3.5 h-3.5 text-orange-400/70" />;
  if (['go'].includes(ext || '')) return <FileCode className="w-3.5 h-3.5 text-cyan-400/70" />;
  return <File className="w-3.5 h-3.5 text-muted-foreground/50" />;
};

export const FileExplorer: React.FC = () => {
  const { currentProjectPath, setProjectPath, addTab } = useStore();
  const [items, setItems] = useState<FileItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState('');

  const loadDirectory = async (dirPath: string) => {
    if (!(window as any).electronAPI) return;
    try {
      setError(null);
      const res = await (window as any).electronAPI.listDirectory(dirPath);
      const sorted = res.sort((a: any, b: any) => {
        if (a.isDir && !b.isDir) return -1;
        if (!a.isDir && b.isDir) return 1;
        return a.name.localeCompare(b.name);
      });
      setItems(sorted);
    } catch (e: any) {
      setError(e.message || 'Failed to read directory');
    }
  };

  useEffect(() => {
    loadDirectory(currentProjectPath);
    setFilter('');
  }, [currentProjectPath]);

  const filtered = useMemo(() => {
    if (!filter) return items;
    const q = filter.toLowerCase();
    return items.filter((i) => i.name.toLowerCase().includes(q));
  }, [items, filter]);

  const dirs = filtered.filter((i) => i.isDir);
  const files = filtered.filter((i) => !i.isDir);

  const handleItemClick = (item: FileItem) => {
    if (item.isDir) {
      setProjectPath(item.path);
    } else if ((window as any).electronAPI) {
      (window as any).electronAPI.openExternal(item.path);
    }
  };

  const handleGoBack = () => {
    const normalized = currentProjectPath.replace(/\//g, '\\');
    const parts = normalized.split('\\').filter(Boolean);
    if (parts.length > 1) {
      parts.pop();
      let parentPath = parts.join('\\');
      if (parentPath.endsWith(':')) parentPath += '\\';
      setProjectPath(parentPath);
    } else if (parts.length === 1 && parts[0].endsWith(':')) {
      setProjectPath(parts[0] + '\\');
    }
  };

  const openTerminalHere = (dirPath: string, e: React.MouseEvent) => {
    e.stopPropagation();
    addTab(undefined, undefined, dirPath);
  };

  // Breadcrumbs
  const breadcrumbs = currentProjectPath.replace(/\//g, '\\').split('\\').filter(Boolean);

  return (
    <div className="flex flex-col h-full gap-2 text-xs select-none font-sans">
      {/* Breadcrumb bar */}
      <div className="flex items-center gap-1 px-1 py-1.5 bg-card border border-border rounded-md overflow-x-auto scrollbar-none">
        <button onClick={handleGoBack} className="p-1 text-muted-foreground hover:text-foreground hover:bg-muted rounded transition flex-shrink-0" title="Go back">
          <ArrowLeft className="w-3 h-3" />
        </button>
        <div className="flex items-center gap-0.5 text-[10px] font-mono min-w-0">
          {breadcrumbs.map((part, i) => (
            <React.Fragment key={i}>
              {i > 0 && <ChevronRight className="w-2.5 h-2.5 text-muted-foreground/40 flex-shrink-0" />}
              <button
                onClick={() => {
                  const path = breadcrumbs.slice(0, i + 1).join('\\') + (breadcrumbs.length === 1 && part.endsWith(':') ? '\\' : '');
                  setProjectPath(path);
                }}
                className="truncate text-muted-foreground hover:text-foreground transition flex-shrink-0 max-w-[80px]"
                title={breadcrumbs.slice(0, i + 1).join('\\')}
              >
                {part}
              </button>
            </React.Fragment>
          ))}
        </div>
        <button
          onClick={(e) => openTerminalHere(currentProjectPath, e)}
          className="ml-auto flex items-center gap-1 px-2 py-1 bg-accent text-accent-foreground text-[10px] font-medium rounded hover:opacity-90 transition flex-shrink-0"
          title="Open terminal here"
        >
          <Terminal className="w-3 h-3" />
        </button>
      </div>

      {/* Search filter */}
      {items.length > 8 && (
        <div className="relative px-1">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground/50" />
          <input
            type="text"
            placeholder="Filter..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="w-full pl-7 pr-2 py-1.5 bg-background border border-border rounded text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>
      )}

      {/* File list */}
      <div className="flex-1 overflow-y-auto border border-border rounded-md bg-card min-h-[160px] scrollbar-none">
        {error && <div className="p-3 text-destructive text-[11px]">{error}</div>}
        {!error && filtered.length === 0 && (
          <div className="p-3 text-muted-foreground text-[11px] text-center">{filter ? 'No matches.' : 'Empty directory.'}</div>
        )}

        {/* Directories */}
        {dirs.map((item) => (
          <div
            key={item.path}
            onClick={() => handleItemClick(item)}
            onDoubleClick={() => handleItemClick(item)}
            className="flex items-center gap-2 px-3 py-2 border-b border-border/30 hover:bg-muted/60 cursor-pointer transition group"
          >
            <Folder className={`w-4 h-4 flex-shrink-0 ${item.name.startsWith('.') ? 'text-muted-foreground/40' : 'text-accent/70'}`} />
            <span className={`truncate text-[11px] font-medium ${item.name.startsWith('.') ? 'text-muted-foreground/60' : 'text-foreground'}`}>
              {item.name}
            </span>
            <button
              onClick={(e) => openTerminalHere(item.path, e)}
              className="ml-auto p-0.5 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-accent rounded transition"
              title="Terminal here"
            >
              <Terminal className="w-3 h-3" />
            </button>
          </div>
        ))}

        {/* Files */}
        {files.map((item) => (
          <div
            key={item.path}
            onClick={() => handleItemClick(item)}
            className="flex items-center gap-2 px-3 py-1.5 border-b border-border/30 hover:bg-muted/60 cursor-pointer transition"
          >
            {fileIcon(item.name)}
            <span className="truncate text-[11px] text-muted-foreground">{item.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
