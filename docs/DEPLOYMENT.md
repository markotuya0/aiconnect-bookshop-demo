# Deployment: real live chat flow

Architecture: GitHub Pages serves the static React site. Live answers come
from a Cloudflare Worker (`worker/`) that holds the OpenAI key as a secret
and runs the tool-calling loop server-side over the read-only catalogue
tools. The browser never sees any AI key.

```
Browser (GitHub Pages) --POST /api/chat--> Cloudflare Worker --tools--> catalogue
                                              |
                                              +-- OpenAI Chat Completions (secret key)
```

Fallback chain in the frontend (`src/chatMode.ts`):
1. `VITE_AI_API_URL` set: backend Worker chat (preferred, real flow).
2. Else `VITE_TENSORPASS_SITE_KEY` set: AI Connect free answers + AI Wallet.
3. Else: honest offline state, tool playground only.

## Keys mark must add, and exactly where

| Key | Secret? | Where it goes | How |
| --- | --- | --- | --- |
| `OPENAI_API_KEY` | YES, server only | Cloudflare Worker secret | `npx wrangler secret put OPENAI_API_KEY --config worker/wrangler.toml` and paste when prompted. Locally: copy `worker/.dev.vars.example` to `worker/.dev.vars` (gitignored). |
| `VITE_AI_API_URL` | No, public URL | GitHub repo Actions **variable** (Settings, Secrets and variables, Actions, Variables), value = deployed Worker URL, e.g. `https://aiconnect-bookshop-chat.<subdomain>.workers.dev`. Locally in `.env`. | Re-run the Pages workflow after setting it. |
| `VITE_TENSORPASS_SITE_KEY` | No, public `tpk_` key | Optional fallback. Same GitHub Actions variable mechanism, or `.env` locally. Create it after signing in to TensorPass. | Only needed if you want the AI Connect path instead of / in addition to the Worker. |

Never put `OPENAI_API_KEY` in `.env`, GitHub variables, frontend code, or
chat. Anything starting with `VITE_` is compiled into the public bundle.

## Worker configuration (`worker/wrangler.toml`, `[vars]`)

- `OPENAI_MODEL` default `gpt-4.1-mini`. Change here, redeploy.
- `ALLOWED_ORIGINS` exact comma-separated browser origins. Production
  value includes `https://markotuya0.github.io`. No wildcards.
- `RATE_LIMIT_PER_MINUTE` default `20` per client IP. This limiter is
  isolate-local (best effort). For hard limits enable Cloudflare Rate
  Limiting rules or a KV/Durable Object counter; the hook is
  `checkRateLimit` in `worker/chat.ts`.
- `MAX_TOOL_TURNS` default `4`, `REQUEST_TIMEOUT_MS` default `25000`.

## Deploy steps (owner only, needs Cloudflare + OpenAI accounts)

```bash
npx wrangler login
npx wrangler secret put OPENAI_API_KEY --config worker/wrangler.toml
npm run worker:deploy
# copy the printed workers.dev URL into the GitHub Actions variable
# VITE_AI_API_URL, then re-run the Pages workflow.
curl https://<worker-url>/health   # {"ok":true,"configured":true}
```

Local end-to-end:

```bash
cp worker/.dev.vars.example worker/.dev.vars   # add your key, never commit
npm run worker:dev                              # http://localhost:8787
echo 'VITE_AI_API_URL=http://localhost:8787' > .env
npm run dev
```

## Cost controls

- Small default model, `max_tokens` 600, max 20 messages of 4,000 chars,
  max 4 tool turns, per-IP rate limit, origin allowlist.
- Set a hard monthly spend limit in the OpenAI dashboard as the backstop.
- Eval reports include token and estimated cost fields; pricing inputs are
  `EVAL_INPUT_USD_PER_MILLION` / `EVAL_OUTPUT_USD_PER_MILLION`.

Anthropic fallback is intentionally not wired: one provider, fully tested,
beats two half-tested paths. The provider call is isolated in `runChat`
(`worker/chat.ts`) if a second provider is ever needed.
