import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useStore } from '../store';
import { Send, Bot, User, Trash2, Copy, TerminalSquare, Zap } from 'lucide-react';

interface ChatMessage {
  sender: 'user' | 'ai';
  text: string;
  image?: string;
  timestamp: number;
}

interface ParsedBlock {
  type: 'text' | 'code';
  content: string;
  lang?: string;
}

const parseResponse = (text: string): ParsedBlock[] => {
  const blocks: ParsedBlock[] = [];
  const regex = /```(\w*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      blocks.push({ type: 'text', content: text.slice(lastIndex, match.index) });
    }
    blocks.push({ type: 'code', content: match[2].trim(), lang: match[1] || undefined });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    blocks.push({ type: 'text', content: text.slice(lastIndex) });
  }
  return blocks.length ? blocks : [{ type: 'text', content: text }];
};

const providerLabel = (p: string) => {
  if (p === 'openrouter') return 'OpenRouter';
  if (p === 'nvidia') return 'NVIDIA';
  return 'Gemini';
};

const providerColor = (p: string) => {
  if (p === 'openrouter') return 'text-purple-400';
  if (p === 'nvidia') return 'text-green-400';
  return 'text-blue-400';
};

export const AIAssistant: React.FC = () => {
  const settings = useStore((s) => s.settings);
  const tabs = useStore((s) => s.tabs);
  const activeTabId = useStore((s) => s.activeTabId);
  const updateSettings = useStore((s) => s.updateSettings);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [keyInput, setKeyInput] = useState(settings.aiApiKey);
  const [pastedImage, setPastedImage] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    const items = e.clipboardData.items;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        e.preventDefault();
        const file = item.getAsFile();
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => setPastedImage(ev.target?.result as string);
        reader.readAsDataURL(file);
        return;
      }
    }
  }, []);

  const visionModels = ['gemini-3.5-flash', 'gemini-3.5-pro', 'gemini-1.5-pro', 'gemini-1.5-flash', 'gemini-2.0-flash', 'gemini-2.0-flash-lite', 'gemini-2.5-pro', 'gemini-2.5-flash', 'gpt-4o', 'gpt-4o-mini', 'gpt-4-vision', 'claude-3', 'claude-3.5', 'claude-4'];

  const modelSupportsImages = (): boolean => {
    const endpoint = settings.aiEndpoint.toLowerCase();
    if (endpoint.includes('googleapis.com')) {
      const modelMatch = endpoint.match(/models\/([^:?/]+)/);
      if (modelMatch) return visionModels.some((m) => modelMatch[1].toLowerCase().startsWith(m));
      return true;
    }
    if (endpoint.includes('gpt-4o') || endpoint.includes('gpt-4-vision') || endpoint.includes('claude-3')) return true;
    return false;
  };

  const systemBase = 'You are a terminal and command-line assistant in OneTermi, a Windows terminal emulator. Answer ONLY about: terminal commands, PowerShell, CMD, scripting, file system, process management, networking, package managers (winget/choco/npm), git, SSH, environment variables, Windows system administration, cross-shell usage (pwsh/cmd/bash/wsl), and debugging CLI errors. If user asks anything outside this scope, respond: "I only assist with terminal and command-line topics." Stay concise. When giving commands, wrap them in triple backticks with the shell name (```powershell or ```bash). No pleasantries.';
  const cavemanInstruction = ' Respond like caveman. Drop filler, keep substance. Use fragments. No articles, no hedging. Short synonyms. Keep code/commands/errors exact.';

  const buildSystemInstruction = () => systemBase + (settings.aiCaveman ? cavemanInstruction : '');

  const buildContent = (text: string, image?: string) => {
    if (settings.aiEndpoint.includes('googleapis.com')) {
      const parts: any[] = [{ text }];
      if (image) {
        const mimeMatch = image.match(/^data:(image\/\w+);base64,/);
        if (mimeMatch) parts.push({ inlineData: { mimeType: mimeMatch[1], data: image.split(',')[1] } });
      }
      const body: any = { contents: [{ parts }] };
      body.systemInstruction = { parts: [{ text: buildSystemInstruction() }] };
      return body;
    }
    const content: any[] = [{ type: 'text', text }];
    if (image) content.push({ type: 'image_url', image_url: { url: image } });
    return { model: settings.aiModel, messages: [{ role: 'system', content: buildSystemInstruction() }, { role: 'user', content }] };
  };

  const insertToTerminal = (text: string) => {
    const activeTab = tabs.find((t) => t.id === activeTabId);
    if (!activeTab || !(window as any).electronAPI) return;
    (window as any).electronAPI.writeTerminal(activeTab.activePaneId, text);
  };

  const copyText = async (text: string, idx: number) => {
    await navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1500);
  };

  const handleSend = async (textToSend?: string) => {
    const promptText = textToSend || input;
    const image: string | undefined = pastedImage ?? undefined;
    if (!promptText.trim() && !image) return;

    const provider = settings.aiProvider || 'gemini';
    const apiKey = provider === 'openrouter' ? settings.openrouterApiKey : provider === 'nvidia' ? settings.nvidiaApiKey : settings.aiApiKey;

    if (!apiKey) {
      alert(`Set your ${providerLabel(provider)} API key in Settings.`);
      return;
    }

    if (image && !modelSupportsImages()) {
      setMessages((prev) => [...prev, { sender: 'ai', text: 'Model does not support images. Use a vision model or remove the image.', timestamp: Date.now() }]);
      if (!textToSend) setInput('');
      setPastedImage(null);
      return;
    }

    setMessages((prev) => [...prev, { sender: 'user', text: promptText, image, timestamp: Date.now() }]);
    if (!textToSend) setInput('');
    setPastedImage(null);
    setLoading(true);

    try {
      let reply = '';
      if (provider === 'gemini') {
        async function tryGemini(withImage: boolean): Promise<string> {
          const body = buildContent(promptText, withImage ? image : undefined);
          const res = await fetch(`${settings.aiEndpoint}?key=${apiKey}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
          if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.error?.message || `HTTP ${res.status}`); }
          const data = await res.json();
          return data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response.';
        }
        try { reply = await tryGemini(true); } catch (e: any) {
          if (image && e.message.toLowerCase().match(/image|vision|multimodal/)) {
            setMessages((prev) => [...prev, { sender: 'ai', text: 'Image not supported. Sending text only.', timestamp: Date.now() }]);
            reply = await tryGemini(false);
          } else throw e;
        }
      } else {
        const content: any[] = [{ type: 'text', text: promptText }];
        if (image) content.push({ type: 'image_url', image_url: { url: image } });
        const res = await fetch(settings.aiEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({ model: settings.aiModel, messages: [{ role: 'system', content: buildSystemInstruction() }, { role: 'user', content }] }),
        });
        if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.error?.message || `HTTP ${res.status}`); }
        const data = await res.json();
        reply = data.choices?.[0]?.message?.content || 'No response.';
      }
      setMessages((prev) => [...prev, { sender: 'ai', text: reply, timestamp: Date.now() }]);
    } catch (e: any) {
      setMessages((prev) => [...prev, { sender: 'ai', text: `Error: ${e.message}`, timestamp: Date.now() }]);
    } finally { setLoading(false); }
  };

  const handleSaveKey = () => {
    updateSettings({ aiApiKey: keyInput });
    alert('API Key saved.');
  };

  const clearChat = () => setMessages([]);

  // Context-aware quick prompts
  const getQuickPrompts = () => {
    const activeTab = tabs.find((t) => t.id === activeTabId);
    const cwd = activeTab?.rootPane.type === 'terminal' ? activeTab.rootPane.cwd : '';
    return [
      { label: 'Fix error', prompt: 'I got an error in the terminal. Help me debug it.' },
      { label: 'List files', prompt: `List files in the current directory with details. My cwd is: ${cwd || 'unknown'}` },
      { label: 'Git status', prompt: 'Show me git status commands and how to interpret the output.' },
      { label: 'Navigate here', prompt: `How do I navigate to ${cwd} and list its contents?` },
    ];
  };

  const renderMessageContent = (text: string, msgIdx: number) => {
    const blocks = parseResponse(text);
    return blocks.map((block, i) => {
      const globalIdx = msgIdx * 100 + i;
      if (block.type === 'code') {
        return (
          <div key={i} className="relative group my-1">
            <div className="flex items-center justify-between bg-[#1a1a2e] border border-border rounded-t-md px-2.5 py-1">
              <span className="text-[9px] font-mono text-muted-foreground uppercase">{block.lang || 'code'}</span>
              <div className="flex gap-1">
                <button
                  onClick={() => copyText(block.content, globalIdx)}
                  className="p-0.5 text-muted-foreground hover:text-foreground rounded transition"
                  title="Copy"
                >
                  {copiedIdx === globalIdx ? <span className="text-[9px] text-green-400">Copied</span> : <Copy className="w-3 h-3" />}
                </button>
                <button
                  onClick={() => insertToTerminal(block.content + '\n')}
                  className="p-0.5 text-muted-foreground hover:text-accent rounded transition"
                  title="Insert into terminal"
                >
                  <TerminalSquare className="w-3 h-3" />
                </button>
              </div>
            </div>
            <pre className="bg-[#0d0d1a] border border-t-0 border-border rounded-b-md px-3 py-2 overflow-x-auto">
              <code className="text-[11px] font-mono text-green-300 leading-relaxed whitespace-pre">{block.content}</code>
            </pre>
          </div>
        );
      }
      return <span key={i} className="whitespace-pre-wrap leading-relaxed">{block.content}</span>;
    });
  };

  const provider = settings.aiProvider || 'gemini';
  const hasKey = provider === 'openrouter' ? !!settings.openrouterApiKey : provider === 'nvidia' ? !!settings.nvidiaApiKey : !!settings.aiApiKey;

  return (
    <div className="flex flex-col h-full text-xs gap-2.5 font-sans">
      {/* Provider indicator */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-1.5">
          <Zap className={`w-3 h-3 ${providerColor(provider)}`} />
          <span className="text-[10px] font-mono font-medium text-muted-foreground">
            {providerLabel(provider)} / {settings.aiModel || 'none'}
          </span>
        </div>
        {!hasKey && (
          <span className="text-[9px] px-1.5 py-0.5 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded font-mono">NO KEY</span>
        )}
      </div>

      {/* API Key setup (if missing) */}
      {!hasKey && provider === 'gemini' && (
        <div className="bg-card p-3 border border-border rounded-md flex flex-col gap-2">
          <span className="font-semibold font-mono text-[9px] tracking-wider text-muted-foreground uppercase">Gemini API Key</span>
          <div className="flex gap-2">
            <input type="password" placeholder="AIza..." value={keyInput} onChange={(e) => setKeyInput(e.target.value)}
              className="flex-1 px-2.5 py-1.5 bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-accent font-mono text-[11px]" />
            <button onClick={handleSaveKey} className="px-2.5 py-1.5 bg-accent text-accent-foreground font-medium rounded-md hover:opacity-90 transition text-[11px]">Save</button>
          </div>
        </div>
      )}
      {!hasKey && (provider === 'openrouter' || provider === 'nvidia') && (
        <div className="bg-card p-3 border border-border rounded-md flex flex-col gap-1">
          <span className="font-semibold font-mono text-[9px] tracking-wider text-muted-foreground uppercase">{providerLabel(provider)} KEY NEEDED</span>
          <span className="text-[10px] text-muted-foreground">Set your API key in Settings to start.</span>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 flex flex-col min-h-[120px] border border-border bg-card rounded-md overflow-hidden relative">
        {messages.length > 0 && (
          <button onClick={clearChat} className="absolute top-2 right-2 p-1 bg-muted hover:bg-border text-muted-foreground hover:text-foreground rounded transition z-10" title="Clear">
            <Trash2 className="w-3 h-3" />
          </button>
        )}
        <div className="flex-1 p-3 overflow-y-auto scrollbar-none flex flex-col gap-4 max-h-[320px]">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground gap-2 my-auto p-4">
              <Bot className="w-7 h-7 text-muted-foreground/40" />
              <span className="text-[11px] leading-snug max-w-[180px]">Ask about commands, scripting, or debugging.</span>
              <span className="text-[9px] text-muted-foreground/50 font-mono">{providerLabel(provider)} ready</span>
            </div>
          ) : (
            messages.map((msg, index) => (
              <div key={index} className={`flex gap-2 ${msg.sender === 'user' ? 'flex-row-reverse' : ''}`}>
                <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 border mt-0.5 ${
                  msg.sender === 'user' ? 'bg-accent text-accent-foreground border-transparent' : 'bg-muted border-border text-foreground'
                }`}>
                  {msg.sender === 'user' ? <User className="w-2.5 h-2.5" /> : <Bot className="w-2.5 h-2.5" />}
                </div>
                <div className={`px-2.5 py-2 rounded-md max-w-[85%] flex flex-col gap-1 ${
                  msg.sender === 'user' ? 'bg-muted text-foreground' : 'bg-background border border-border text-foreground'
                }`}>
                  {msg.image && <img src={msg.image} alt="pasted" className="max-w-[200px] max-h-[140px] rounded border border-border object-contain" />}
                  {msg.sender === 'ai' ? renderMessageContent(msg.text, index) : <span className="whitespace-pre-wrap text-[11px] leading-relaxed">{msg.text}</span>}
                </div>
              </div>
            ))
          )}
          {loading && (
            <div className="flex gap-2">
              <div className="w-5 h-5 rounded-full bg-muted border border-border flex items-center justify-center">
                <Bot className="w-2.5 h-2.5 animate-pulse" />
              </div>
              <div className="px-2.5 py-2 rounded-md bg-background border border-border text-muted-foreground text-[11px]">
                <span className="animate-pulse">Thinking</span>
                <span className="text-[9px] ml-1.5 font-mono opacity-50">via {providerLabel(provider)}</span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Quick prompts */}
      <div className="flex flex-wrap gap-1">
        {getQuickPrompts().map((p) => (
          <button key={p.label} onClick={() => handleSend(p.prompt)} disabled={loading}
            className="px-2 py-0.5 bg-muted hover:bg-border border border-border rounded text-muted-foreground hover:text-foreground transition text-[10px] font-medium disabled:opacity-40">
            {p.label}
          </button>
        ))}
      </div>

      {/* Pasted image preview */}
      {pastedImage && (
        <div className="relative inline-flex self-start">
          <img src={pastedImage} alt="preview" className="h-14 rounded border border-border object-contain" />
          <button onClick={() => setPastedImage(null)}
            className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-destructive text-destructive-foreground rounded-full text-[9px] leading-none flex items-center justify-center hover:opacity-80">×</button>
        </div>
      )}

      {/* Input */}
      <form onSubmit={(e) => { e.preventDefault(); handleSend(); }} className="flex gap-1.5">
        <input ref={inputRef} type="text" placeholder={hasKey ? 'Ask AI...' : 'Set API key first'} value={input}
          onPaste={handlePaste} onChange={(e) => setInput(e.target.value)} disabled={loading || !hasKey}
          className="flex-1 px-2.5 py-2 bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-accent text-[11px] disabled:opacity-40" />
        <button type="submit" disabled={loading || !input.trim() && !pastedImage || !hasKey}
          className="p-2 bg-accent text-accent-foreground disabled:opacity-30 rounded-md transition flex items-center justify-center">
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};
