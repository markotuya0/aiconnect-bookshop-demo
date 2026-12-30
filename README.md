# AI Connect bookshop demo

A customer-style demo of [TensorPass AI Connect](https://github.com/tensorpass/aiconnect) 0.1.30,
built by [Mark Otuya](https://github.com/markotuya0) after being shortlisted for the
TensorPass Solutions Engineer role.

The fictional customer is **Lekki Bookshop and Market School**, a Lagos bookshop that
runs beginner investing lessons. The site adds an AI assistant that answers on the
visitor's own ChatGPT, Claude or Gemini account through AI Wallet, and the model calls
the shop's real catalogue tools instead of guessing prices or stock.

## Live demo

GitHub Pages: https://markotuya0.github.io/aiconnect-bookshop-demo/

Honest state of the live build:

- The real live flow is implemented end to end (see below) but not yet
  switched on in production: it needs the owner's OpenAI key added as a
  Cloudflare Worker secret and the Worker URL set as a GitHub Actions
  variable. Until then the page says live chat is not configured.
- The tool playground on the page calls the same tool functions the model calls,
  so anyone can verify the grounding without an AI account.
- Customer, prices and stock are invented for the demo.

## Real live flow (server-side AI engineering)

```
Browser (GitHub Pages) --POST /api/chat--> Cloudflare Worker --tools--> catalogue
                                              |
                                              +-- OpenAI tool-calling loop (secret key)
```

- `worker/chat.ts`: `POST /api/chat` plus `GET /health`. OpenAI Chat
  Completions tool-calling loop over the same four read-only tools, zod
  validation of the request and of every model tool call, max tool turns,
  upstream timeout, per-IP rate-limit hook, exact-origin CORS allowlist,
  structured errors with request IDs, JSON logs with no message content.
  The OpenAI key exists only as a Worker secret; the browser holds no key.
- Frontend fallback chain (`src/chatMode.ts`): `VITE_AI_API_URL` (Worker)
  first, then `VITE_TENSORPASS_SITE_KEY` (AI Connect free answers plus AI
  Wallet), else an honest offline state with the tool playground.
- Evals: `evals/golden.json` (12 golden cases) scored by `evals/score.ts`
  for tool selection, grounded facts, forbidden claims, refusal and
  no-booking behaviour, latency, tokens and estimated cost.
  `npm run eval` is CI-safe mock mode (no key, no network);
  `npm run eval:live` runs the real model loop and needs `OPENAI_API_KEY`
  in the shell environment only.
- Docs: [deployment and exact keys](docs/DEPLOYMENT.md),
  [observability](docs/OBSERVABILITY.md), [threat model](docs/THREAT-MODEL.md).

Keys the owner adds, and where: `OPENAI_API_KEY` as a Cloudflare Worker
secret (`wrangler secret put`), the deployed Worker URL as the GitHub
Actions variable `VITE_AI_API_URL`, and optionally the public TensorPass
site key as `VITE_TENSORPASS_SITE_KEY`. Never commit `.env` or
`worker/.dev.vars`; only the `.example` templates are in git.

## What it shows

Four read-only tools, defined once in `src/tools.ts` and shared by both transports:

| Tool | What it does |
| --- | --- |
| `search_catalogue` | Search books and lessons by keyword, kind, level, max price in naira |
| `check_stock_and_price` | Stock or seats left plus price for one SKU or title, honest out-of-stock |
| `opening_hours` | Address, phone, opening hours |
| `check_lesson_availability` | Seats and total for a lesson. Read-only: books nothing, charges nothing |

Integration points:

- React 19 + TypeScript + Vite.
- `AiConnect` client from `@tensorpass/aiconnect`, `AiConnectProvider`,
  `ConnectButton` and `AiChatInline` from `@tensorpass/aiconnect-react`,
  with `styles.css` imported.
- Client-side `ToolSource` (`listTools` / `callTool`) so the static demo needs
  no backend.
- `server/mcp-server.ts` exposes the same tools over MCP stdio for customers
  who prefer a server endpoint. Run it with `npm run mcp`.
- System prompt forbids invented items, prices and stock, and any personal
  investment advice. Lessons are education only.

## Run locally

```bash
npm install
npm test
npm run dev
```

For the real live flow locally, run the Worker with your own key in the
gitignored `worker/.dev.vars`, point the frontend at it, and start Vite.
Full steps and production deploy are in docs/DEPLOYMENT.md:

```bash
cp worker/.dev.vars.example worker/.dev.vars  # add OPENAI_API_KEY, never commit
npm run worker:dev
echo 'VITE_AI_API_URL=http://localhost:8787' > .env
npm run dev
```

Alternatively, for AI Connect free answers, create a site key after signing
in to TensorPass and set `VITE_TENSORPASS_SITE_KEY=tpk_...` in `.env` or as
a GitHub Actions variable. That key is public and belongs in client code. Publishing `public/.well-known/tensorpass-site.txt` with the
`tensorpass-key=<key>` line is the remaining step for the Explore listing,
which only the account owner should do with their real key.

## Audit and scope notes, as delivered to this customer

**Audit.** The shop sells two things: physical books with stock counts, and
lessons with seat counts. Both map cleanly to read-only tools. Opening hours
and phone are static content the model kept getting asked about, so they
became a tool too. No checkout integration in phase one: lesson requests end
at availability plus a phone confirmation, which matches how the shop already
works and avoids payment and refund edge cases.

**Scope delivered.** Inline chat on the homepage, connect button in the hero,
four tools, suggestions for the four most common questions, tool labels in
plain language, honest no-key state, tool playground for staff verification.

**Measurement plan.** Questions per week, share of answers that called a tool,
out-of-stock hits (a buying signal for restocking), lesson availability checks
that turn into phone confirmations, and connect rate after free answers run
out. Review the top unanswered questions monthly and turn repeats into tools
or catalogue fixes.

**Next phases if the customer wants them.** Live stock from WooCommerce or
Shopify instead of the static catalogue, the MCP server behind `/api/mcp` on
their domain, WordPress plugin version for their blog, and an eval set of
golden questions run in CI so prompt or catalogue changes cannot silently
break grounding. That last piece is the same pattern as
[EvalGate](https://github.com/markotuya0/evalgate).

## Honest limits

- Static catalogue data. Real delivery swaps `src/catalogue.ts` for the
  customer's API and keeps the tool layer.
- Live chat is implemented but not switched on in the public build until
  the owner deploys the Worker with their OpenAI secret and sets
  `VITE_AI_API_URL`, or adds a TensorPass site key. The page states this
  honestly instead of pretending to answer.
- The AI Connect React bundle is heavy: this build ships about 464 kB initial JS after lazy-loading the chat panel (192 kB chunk),
  plus pdf chunks totalling about 1.65 MB that load only with attachments,
  which this demo does not use. An attachments opt-out would help customer sites.
- Chat quality depends on the visitor's own model. The tools constrain facts,
  not tone.

## Tests

`npm test` runs 34 Vitest cases: catalogue tools and golden questions,
Worker tool loop with a mocked provider, request validation, CORS
allowlist, rate limiting, chat-mode selection, and eval scoring.
`npm run eval` runs the 12-case golden set in mock mode and gates CI.
`npm run typecheck` checks frontend and Worker TypeScript.

Related proof: [NGX MCP server](https://github.com/markotuya0/ngx-mcp-server)
(read-only MCP tools with guardrails), [EvalGate](https://github.com/markotuya0/evalgate)
(CI-gated eval harness), [markotuya.com](https://markotuya.com).
