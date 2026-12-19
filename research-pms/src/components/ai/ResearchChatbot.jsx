/**
 * ResearchChatbot – floating AI assistant for students
 * Place anywhere in the student layout. Shows a floating button bottom-right,
 * expands into a chat panel.
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bot, ChevronDown, Loader, MessageCircle, Send, X } from 'lucide-react';
import { aiService } from '@/lib/apiService';
import { Button } from '@/components/ui/Button';

const WELCOME = {
  id: 'welcome',
  role: 'assistant',
  content:
    "Hello! I'm your AI Research Assistant. I can help you with research topic selection, title development, problem identification, methodology, proposal writing, and more.\n\nWhat would you like to explore?",
};

const QUICK_PROMPTS = [
  'How do I write a good research title?',
  'What makes a strong research problem statement?',
  'How do I choose a research methodology?',
  'What should a research proposal include?',
  'How do I write research objectives?',
];

function ChatBubble({ msg }) {
  const isUser = msg.role === 'user';
  return (
    <div className={`flex gap-2 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
      {!isUser && (
        <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-white">
          <Bot className="size-4" />
        </div>
      )}
      <div
        className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap ${
          isUser
            ? 'bg-primary text-white rounded-tr-sm'
            : 'bg-surface-2 text-foreground rounded-tl-sm'
        }`}
      >
        {msg.content}
      </div>
    </div>
  );
}

export function ResearchChatbot() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([WELCOME]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [convId, setConvId] = useState(null);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      inputRef.current?.focus();
    }
  }, [open, messages]);

  const send = async (text) => {
    const msg = text ?? input.trim();
    if (!msg || loading) return;
    setInput('');
    setMessages(prev => [...prev, { id: Date.now(), role: 'user', content: msg }]);
    setLoading(true);

    const res = await aiService.chat(msg, convId);
    setLoading(false);

    if (res.ok) {
      if (res.data?.conversationId && !convId) setConvId(res.data.conversationId);
      setMessages(prev => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          content: res.data?.message?.content || res.data?.response || res.data?.content || 'Got it.',
        },
      ]);
    } else {
      setMessages(prev => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          content:
            'I\'m having trouble connecting to the AI service right now. Please try again in a moment, or consult your advisor for guidance.',
        },
      ]);
    }
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  };

  return createPortal(
    <>
      {/* Floating toggle button */}
      <button
        onClick={() => setOpen(v => !v)}
        className="fixed bottom-6 right-6 z-50 flex size-14 items-center justify-center rounded-full bg-primary text-white shadow-lg hover:bg-primary/90 transition-colors"
        aria-label={open ? 'Close AI assistant' : 'Open AI research assistant'}
      >
        {open ? <ChevronDown className="size-6" /> : <MessageCircle className="size-6" />}
      </button>

      {/* Chat panel */}
      {open && (
        <div className="fixed bottom-24 right-6 z-50 flex w-80 flex-col rounded-2xl border border-border bg-background shadow-2xl sm:w-96"
          style={{ height: 'clamp(400px, 60vh, 600px)' }}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 rounded-t-2xl bg-primary px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <Bot className="size-5" />
              <div>
                <p className="text-sm font-semibold">AI Research Assistant</p>
                <p className="text-xs opacity-80">Powered by ResearchHub AI</p>
              </div>
            </div>
            <button onClick={() => setOpen(false)} className="rounded p-1 hover:bg-white/20">
              <X className="size-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto space-y-3 p-4">
            {messages.map(msg => <ChatBubble key={msg.id} msg={msg} />)}
            {loading && (
              <div className="flex gap-2">
                <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-white">
                  <Bot className="size-4" />
                </div>
                <div className="flex items-center gap-1 rounded-2xl rounded-tl-sm bg-surface-2 px-3 py-2">
                  <Loader className="size-3 animate-spin text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">Thinking…</span>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Quick prompts (shown when only welcome message) */}
          {messages.length === 1 && (
            <div className="border-t border-border px-3 pb-2 pt-2">
              <p className="mb-1.5 text-xs text-muted-foreground font-medium">Quick questions:</p>
              <div className="flex flex-col gap-1">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className="rounded-lg border border-border px-2 py-1.5 text-left text-xs hover:bg-surface-2 transition-colors"
                    onClick={() => send(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Input */}
          <div className="border-t border-border p-3">
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                className="flex-1 resize-none rounded-xl border border-border bg-surface px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                rows={1}
                placeholder="Ask me anything about research…"
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={handleKey}
                disabled={loading}
                style={{ maxHeight: '100px', overflowY: 'auto' }}
              />
              <button
                type="button"
                onClick={() => send()}
                disabled={!input.trim() || loading}
                className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-white disabled:opacity-40 hover:bg-primary/90 transition-colors"
                aria-label="Send message"
              >
                <Send className="size-4" />
              </button>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Verify citations independently — AI may make errors.
            </p>
          </div>
        </div>
      )}
    </>,
    document.body
  );
}
