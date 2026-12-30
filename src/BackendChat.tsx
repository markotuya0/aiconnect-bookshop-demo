import { useRef, useState } from 'react';

interface Turn {
  role: 'user' | 'assistant';
  content: string;
  tools?: string[];
}

const SUGGESTIONS = [
  'I am new to investing. What should I read first under NGN 15,000?',
  'Do you have a beginner lesson on Nigerian stocks?',
  'Is The Psychology of Money in stock, and how much is it?',
  'When are you open on Saturday?',
];

/**
 * Chat against our own Worker API (POST /api/chat). The browser holds no
 * AI key: the Worker runs the OpenAI tool-calling loop server-side over
 * the same read-only catalogue tools AI Connect uses.
 */
export default function BackendChat({ apiUrl }: { apiUrl: string }) {
  const [turns, setTurns] = useState<Turn[]>([
    { role: 'assistant', content: 'I search the real catalogue before I recommend anything. Ask about a book, a lesson, price or seats.' },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    const history: Turn[] = [...turns.slice(1), { role: 'user', content: question }];
    setTurns((prev) => [...prev, { role: 'user', content: question }]);
    setInput('');
    setBusy(true);
    setError(null);
    const controller = new AbortController();
    abortRef.current = controller;
    const timer = setTimeout(() => controller.abort(), 30_000);
    try {
      const response = await fetch(`${apiUrl}/api/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          messages: history.slice(-12).map(({ role, content }) => ({ role, content })),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.reply) {
        throw new Error(data?.error?.message ?? 'Chat is unavailable right now. The tool playground below still works.');
      }
      setTurns((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data.reply,
          tools: Array.isArray(data.toolCalls) ? data.toolCalls.map((t: { name: string }) => t.name) : [],
        },
      ]);
    } catch (err) {
      setError(
        err instanceof Error && err.name === 'AbortError'
          ? 'That took too long. Try again.'
          : err instanceof Error
            ? err.message
            : 'Chat is unavailable right now.',
      );
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }

  return (
    <div className="backend-chat">
      <div className="chat-log" aria-live="polite">
        {turns.map((turn, i) => (
          <div key={i} className={`chat-turn ${turn.role}`}>
            <p>{turn.content}</p>
            {turn.tools && turn.tools.length > 0 ? (
              <p className="chat-tools">Tools called: {turn.tools.join(', ')}</p>
            ) : null}
          </div>
        ))}
        {busy ? <p className="hint">Checking the catalogue...</p> : null}
        {error ? <p className="chat-error" role="alert">{error}</p> : null}
      </div>
      <div className="tool-buttons">
        {SUGGESTIONS.map((s) => (
          <button key={s} type="button" disabled={busy} onClick={() => send(s)}>
            {s}
          </button>
        ))}
      </div>
      <form
        className="chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <label className="sr-only" htmlFor="backend-chat-input">Ask about a book, a lesson, price or seats</label>
        <input
          id="backend-chat-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about a book, a lesson, price or seats"
          maxLength={4000}
          disabled={busy}
        />
        <button type="submit" disabled={busy || !input.trim()}>
          {busy ? 'Asking...' : 'Ask'}
        </button>
      </form>
    </div>
  );
}
