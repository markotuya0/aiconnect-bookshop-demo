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

- No TensorPass site key is configured yet, because creating one needs the shop
  owner's TensorPass sign-in. Without a key, free answers for signed-out visitors
  stay off and the page says so. Visitors with AI Wallet can still connect and chat.
- The tool playground on the page calls the same tool functions the model calls,
  so anyone can verify the grounding without an AI account.
- Customer, prices and stock are invented for the demo.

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

To enable free answers, create a site key after signing in to TensorPass, then:

```bash
cp .env.example .env
# set VITE_TENSORPASS_SITE_KEY=tpk_...
npm run dev
```

The key is public and belongs in client code. For GitHub Pages, set it as an
Actions variable named `VITE_TENSORPASS_SITE_KEY` and the deploy workflow picks
it up. Publishing `public/.well-known/tensorpass-site.txt` with the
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
- No site key in the public build yet, so no free answers until the owner
  signs in and adds one.
- The AI Connect React bundle is heavy: this build ships about 464 kB initial JS after lazy-loading the chat panel (192 kB chunk),
  plus pdf chunks totalling about 1.65 MB that load only with attachments,
  which this demo does not use. An attachments opt-out would help customer sites.
- Chat quality depends on the visitor's own model. The tools constrain facts,
  not tone.

## Tests

`npm test` runs 18 Vitest cases: 11 over search, price ceilings, out-of-stock
honesty, seat limits, no-booking guarantees and tool dispatch, plus 7
golden-question evals mapping visitor questions to required tool facts.

Related proof: [NGX MCP server](https://github.com/markotuya0/ngx-mcp-server)
(read-only MCP tools with guardrails), [EvalGate](https://github.com/markotuya0/evalgate)
(CI-gated eval harness), [markotuya.com](https://markotuya.com).
