import { Suspense, lazy, useMemo, useState } from 'react';
import { AiConnect } from '@tensorpass/aiconnect';
import { AiConnectProvider, ConnectButton } from '@tensorpass/aiconnect-react';
import '@tensorpass/aiconnect-react/styles.css';
import { CATALOGUE, SHOP, formatNgn } from './catalogue';
import { callCatalogueTool } from './tools';
import { resolveChatConfig } from './chatMode';
import BackendChat from './BackendChat';

const ChatPanel = lazy(() => import('./ChatPanel'));

const chatConfig = resolveChatConfig(import.meta.env);

export default function App() {
  const client = useMemo(
    () => new AiConnect(chatConfig.siteKey ? { siteKey: chatConfig.siteKey } : {}),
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
          Ask the assistant about books, lessons, prices and seats. The model calls this
          shop&apos;s real catalogue tools instead of guessing prices or stock.
        </p>
        <div className="hero-actions">
          {chatConfig.mode === 'aiconnect' ? <ConnectButton /> : null}
          <span className="hint">
            {chatConfig.mode === 'backend'
              ? 'Live chat runs on the shop server: server-side tool calling over the real catalogue, no AI account needed.'
              : chatConfig.mode === 'aiconnect'
                ? 'Site key configured: signed-out visitors get free answers through AI Connect, then an invite to connect AI Wallet.'
                : 'Live chat is not configured in this build yet. The tool playground below calls the exact tools the model would call.'}
          </span>
        </div>
      </header>

      <main>
        <section className="panel chat-panel" aria-label="AI assistant">
          <h2>Ask the shop assistant</h2>
          {chatConfig.mode === 'backend' && chatConfig.apiUrl ? (
            <BackendChat apiUrl={chatConfig.apiUrl} />
          ) : chatConfig.mode === 'aiconnect' ? (
            <Suspense fallback={<p className="hint">Loading the shop assistant...</p>}>
              <ChatPanel />
            </Suspense>
          ) : (
            <p className="hint">
              No live AI connection in this build: the owner has not added a server API URL
              or a TensorPass site key yet. Use the tool playground below to verify the
              catalogue answers the assistant is grounded on.
            </p>
          )}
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
