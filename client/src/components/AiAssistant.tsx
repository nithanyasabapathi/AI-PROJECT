import React, { useEffect, useState } from 'react';
import { Bot, Send, X, AlertCircle, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export function AiAssistant() {
  const [open, setOpen] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Hello! I am BUSMIND AI for Rathinam Technical Campus. Ask me about your bus route, fee status, attendance, or transport announcements.',
    },
  ]);

  useEffect(() => {
    if (open && configured === null) {
      apiFetch<{ configured: boolean; provider: string | null }>('/ai/status')
        .then((res) => {
          setConfigured(res.configured);
          setProvider(res.provider);
        })
        .catch(() => setConfigured(false));
    }
  }, [open, configured]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || sending) return;
    const question = input.trim();
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text: question }]);
    setSending(true);

    try {
      const res = await apiFetch<{ configured: boolean; reply?: string; error?: string }>('/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ message: question }),
      });
      setConfigured(res.configured);
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.reply || res.error || 'No response received.',
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Failed to reach AI service.',
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <button
        onClick={() => setOpen((o) => !o)}
        className="no-print fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-navy-900 px-4 py-3 text-sm font-semibold text-white shadow-xl shadow-navy-900/30 transition hover:bg-navy-800"
      >
        <Sparkles className="h-4 w-4 text-sky-400" />
        <span>BUSMIND AI</span>
      </button>

      {open && (
        <div className="no-print fixed bottom-20 right-5 z-50 flex h-[460px] w-[360px] max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between bg-navy-900 px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <Bot className="h-5 w-5 text-sky-400" />
              <div>
                <p className="text-sm font-bold">BUSMIND AI Assistant</p>
                <p className="text-[11px] text-sky-200">
                  {configured ? `Connected (${provider})` : 'Configuration Required'}
                </p>
              </div>
            </div>
            <button onClick={() => setOpen(false)} className="rounded-lg p-1 hover:bg-navy-800">
              <X className="h-4 w-4" />
            </button>
          </div>

          {configured === false && (
            <div className="border-b border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                No AI API key configured. Set <code className="font-mono font-semibold">GEMINI_API_KEY</code> or{' '}
                <code className="font-mono font-semibold">OPENAI_API_KEY</code> in{' '}
                <code className="font-mono">server/.env</code> to enable live AI responses.
              </span>
            </div>
          )}

          <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-navy-900 text-white'
                      : 'bg-slate-100 text-slate-800'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {sending && (
              <div className="text-xs text-slate-400 animate-pulse">BUSMIND AI is thinking...</div>
            )}
          </div>

          <form onSubmit={handleSend} className="flex items-center gap-2 border-t border-slate-200 p-3">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about bus, route, fees..."
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="rounded-xl bg-sky-500 p-2 text-white transition hover:bg-sky-600 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
