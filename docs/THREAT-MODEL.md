# Threat model

Scope: public demo site (GitHub Pages), Cloudflare Worker chat API,
OpenAI provider, TensorPass AI Connect fallback, MCP stdio server.

## Assets

- `OPENAI_API_KEY` (spend), Worker availability, answer correctness
  (prices/stock), visitor trust (no fake bookings or advice).

## Threats and mitigations

| Threat | Mitigation |
| --- | --- |
| Key leakage to browser or git | Key only in Worker secrets / gitignored `.dev.vars`; frontend env is `VITE_` public values only; `.env.example` documents this; provider error bodies are never forwarded. |
| API abuse / cost drain by third-party sites | Exact-origin CORS allowlist (no wildcard), per-IP rate limit hook, body size cap, message/turn/token caps, small default model, owner-set OpenAI spend limit as backstop. CORS is not authentication: determined abuse needs Cloudflare Rate Limiting/WAF rules in front, noted in DEPLOYMENT.md. |
| Prompt injection via visitor messages | System prompt forbids invented facts and advice; tools are read-only with zod-validated arguments; no tool can book, charge, write, or fetch URLs, so injection blast radius is a wrong sentence, caught by golden evals. |
| Model hallucinating prices/stock | Answers must come from tool output; golden evals assert exact prices, stock, out-of-stock honesty, and no-booking language in CI (mock) and pre-deploy (live). |
| Model calling tools with hostile arguments | Per-tool zod schemas (types, ranges, lengths); invalid calls return a tool error, never execute; unknown tools rejected. |
| Runaway tool loop / provider hang | `MAX_TOOL_TURNS`, per-call abort timeout, structured 502/504 errors with request IDs. |
| PII in logs | Logs contain request ID, status, latency, model, tool names, token counts only. No content, arguments, IPs, or keys. |
| Fake booking / payment claims | No booking or payment tool exists; availability tool text states nothing is booked or charged; eval case asserts this. |
| Supply chain | Pinned AI Connect 0.1.30, lockfile committed, CI runs tests + mock evals before Pages deploy. |
| MCP server misuse | Stdio only, same read-only tools; not exposed on the network by this repo. |

## Residual risks

- Isolate-local rate limiting is best effort; enable Cloudflare platform
  rate limiting before promoting the URL widely.
- Static catalogue can drift from a real shop; swap `src/catalogue.ts`
  for the customer API in a real delivery.
- Chat quality still depends on the model; evals bound facts, not tone.
