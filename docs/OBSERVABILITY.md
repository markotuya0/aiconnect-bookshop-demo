# Observability

## What is logged

The Worker emits one structured JSON log line per request
(`worker/chat.ts`, `handleRequest`), visible in Cloudflare Workers Logs
(observability is enabled in `worker/wrangler.toml`):

```json
{"requestId":"...","path":"/api/chat","event":"chat_ok","status":200,"latencyMs":842,"model":"gpt-4.1-mini","toolCalls":["search_catalogue"],"totalTokens":913}
{"requestId":"...","path":"/api/chat","event":"chat_error","status":429,"code":"rate_limited","latencyMs":3}
```

Every response also carries `x-request-id`, and error bodies repeat it, so
a user report can be matched to exactly one log line.

## What is never logged

Message content, tool arguments, catalogue answers, IP addresses, or keys.
Tool names and token counts are enough to debug grounding and cost.

## Signals worth alerting on

- `chat_error` rate by `code`: `provider_rate_limited` (quota),
  `upstream_timeout`, `tool_loop_exceeded` (prompt or tool regression),
  `origin_not_allowed` spikes (someone else embedding the API).
- p95 `latencyMs` and `totalTokens` per request (cost drift).
- Tool-call mix: share of answers that called a tool (grounding rate),
  out-of-stock hits (restocking signal), lesson checks (phone-conversion
  funnel). This is the measurement plan from the README, now measurable.

## Evals as observability

`npm run eval` (mock, CI gate) and `npm run eval:live` (real model, needs
`OPENAI_API_KEY` in the shell environment only) score the golden set in
`evals/golden.json`: tool selection, grounded facts, forbidden claims,
refusal/no-booking behaviour, latency, tokens, estimated cost. Run live
evals after any prompt, model, or catalogue change and compare pass rate
before deploying.
