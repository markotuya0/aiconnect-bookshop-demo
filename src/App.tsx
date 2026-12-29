import { useMemo, useState } from 'react';
import { AiConnect } from '@tensorpass/aiconnect';
import { AiChatInline, AiConnectProvider, ConnectButton } from '@tensorpass/aiconnect-react';
import '@tensorpass/aiconnect-react/styles.css';
import { CATALOGUE, SHOP, formatNgn } from './catalogue';
import { SYSTEM_PROMPT, callCatalogueTool, catalogueToolSource } from './tools';

const siteKey = import.meta.env.VITE_TENSORPASS_SITE_KEY as string | undefined;

const SUGGESTIONS = [
  'I am new to investing. What should I read first under NGN 15,000?',
  'Do you have a beginner lesson on Nigerian stocks?',
  'Is The Psychology of Money in stock, and how much is it?',
  'When are you open on Saturday?',
];

const TOOL_LABELS: Record<string, string> = {
  search_catalogue: 'Searching the catalogue',
  check_stock_and_price: 'Checking stock and price',
  opening_hours: 'Checking opening hours',
  check_lesson_availability: 'Checking lesson seats',
};

export default function App() {
  const client = useMemo(
    () => new AiConnect(siteKey ? { siteKey } : {}),
    [],
  );
  const [toolOutput, setToolOutput] = useState<string>(
    'Pick a tool above to see exactly what the model receives. No AI account needed for this panel.',
  );

  const runTool = (name: string, args: Record<string, unknown>) => {
    setToolOutput(callCatalogueTool(name, args));
  };

  return (
    <AiConnectProvider client={client}>
      <header className="hero">
        <p className="eyebrow">Customer demo built with TensorPass AI Connect</p>
        <h1>{SHOP.name}</h1>
        <p className="lede">
          Ask the assistant about books, lessons, prices and seats. Answers run on your own
          ChatGPT, Claude or Gemini account through AI Wallet, and the model calls this
          shop&apos;s real catalogue tools instead of guessing.
        </p>
        <div className="hero-actions">
          <ConnectButton />
          <span className="hint">
            {siteKey
              ? 'Site key configured: signed-out visitors get free answers, then an invite to connect.'
              : 'No site key in this build: free answers are off, so connect AI Wallet to chat. The shop owner adds a key after signing in to TensorPass.'}
          </span>
        </div>
      </header>

      <main>
        <section className="panel chat-panel" aria-label="AI assistant">
          <h2>Ask the shop assistant</h2>
          <AiChatInline
            system={SYSTEM_PROMPT}
            tools={catalogueToolSource}
            title="Bookshop assistant"
            intro="I search the real catalogue before I recommend anything."
            placeholder="Ask about a book, a lesson, price or seats"
            suggestions={SUGGESTIONS}
            toolLabels={TOOL_LABELS}
          />
          <p className="fineprint">
            Education only, never personal investment advice. A lesson check books nothing
            and charges nothing; the shop confirms by phone.
          </p>
        </section>

        <section className="panel" aria-label="Catalogue">
          <h2>Catalogue the tools read from</h2>
          <div className="grid">
            {CATALOGUE.map((item) => (
              <article key={item.sku} className="card">
                <p className="card-meta">
                  {item.sku} · {item.kind} · {item.level}
                </p>
                <h3>{item.title}</h3>
                {item.author ? <p className="author">{item.author}</p> : null}
                <p>{item.blurb}</p>
                <p className="price">
                  {formatNgn(item.priceNgn)}{' '}
                  <span className={item.stock > 0 ? 'stock ok' : 'stock out'}>
                    {item.kind === 'lesson'
                      ? `${item.stock} seats left`
                      : item.stock > 0
                        ? `${item.stock} in stock`
                        : 'out of stock'}
                  </span>
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="panel" aria-label="Tool playground">
          <h2>Tool playground, no AI account needed</h2>
          <p>
            These buttons call the same functions the model calls. This is the audit trail a
            Solutions Engineer shows the customer: grounded answers, honest out-of-stock,
            no invented prices.
          </p>
          <div className="tool-buttons">
            <button type="button" onClick={() => runTool('search_catalogue', { query: 'ngx beginner', kind: 'lesson' })}>
              search_catalogue: NGX beginner lessons
            </button>
            <button type="button" onClick={() => runTool('check_stock_and_price', { skuOrTitle: 'BK-004' })}>
              check_stock_and_price: BK-004
            </button>
            <button type="button" onClick={() => runTool('check_lesson_availability', { sku: 'LS-101', seats: 2, preferredDay: 'Saturday' })}>
              check_lesson_availability: LS-101 x2
            </button>
            <button type="button" onClick={() => runTool('opening_hours', {})}>
              opening_hours
            </button>
          </div>
          <pre className="tool-output">{toolOutput}</pre>
        </section>

        <section className="panel" aria-label="How this was delivered">
          <h2>How a Solutions Engineer delivers this</h2>
          <ol>
            <li><strong>Audit:</strong> catalogue, prices, stock, lesson seats and opening hours mapped to four read-only tools.</li>
            <li><strong>Scope:</strong> inline chat plus connect button, system prompt that forbids invented items and investment advice.</li>
            <li><strong>Deliver:</strong> React integration with AI Connect 0.1.30, client-side ToolSource, same tools exposed over MCP for server setups.</li>
            <li><strong>Measure:</strong> questions asked, tool calls per answer, out-of-stock hits, lesson checks that turn into phone confirmations.</li>
          </ol>
        </section>
      </main>

      <footer>
        <p>
          Fictional customer, invented prices and stock, built by{' '}
          <a href="https://github.com/markotuya0">markotuya0</a> as an AI Connect demo.
          Related proof: <a href="https://github.com/markotuya0/ngx-mcp-server">NGX MCP server</a>,{' '}
          <a href="https://github.com/markotuya0/evalgate">EvalGate</a>.
        </p>
      </footer>
    </AiConnectProvider>
  );
}
