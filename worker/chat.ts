import { z } from 'zod';
import { SYSTEM_PROMPT, TOOL_DEFINITIONS, callCatalogueTool } from '../src/tools';

/**
 * Server-side chat for the bookshop demo (Cloudflare Worker compatible).
 *
 * Security posture:
 * - The OpenAI key lives only in Worker secrets. Nothing secret is ever
 *   sent to the browser; the frontend only knows the Worker URL.
 * - Every request body and every model tool call is zod-validated.
 * - Tools are the same read-only catalogue functions used by AI Connect
 *   and the MCP server. The model cannot book, charge, or write anything.
 * - Logs are structured JSON with request IDs and never contain message
 *   content, tool arguments, or keys.
 */

export interface Env {
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;
  /** Comma-separated exact origins, e.g. "https://markotuya0.github.io,http://localhost:5173" */
  ALLOWED_ORIGINS?: string;
  /** Requests per minute per client IP (isolate-local; see docs/DEPLOYMENT.md). */
  RATE_LIMIT_PER_MINUTE?: string;
  MAX_TOOL_TURNS?: string;
  REQUEST_TIMEOUT_MS?: string;
}

const DEFAULT_MODEL = 'gpt-4.1-mini';
const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';

const MessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(4000),
});

export const ChatRequestSchema = z.object({
  messages: z.array(MessageSchema).min(1).max(20),
});
export type ChatRequest = z.infer<typeof ChatRequestSchema>;

/** Per-tool argument schemas: model output is untrusted input. */
const ToolArgSchemas: Record<string, z.ZodType<Record<string, unknown>>> = {
  search_catalogue: z.object({
    query: z.string().max(200).optional(),
    kind: z.enum(['book', 'lesson']).optional(),
    level: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
    maxPriceNgn: z.number().nonnegative().max(10_000_000).optional(),
  }),
  check_stock_and_price: z.object({ skuOrTitle: z.string().min(1).max(200) }),
  opening_hours: z.object({}),
  check_lesson_availability: z.object({
    sku: z.string().min(1).max(50),
    seats: z.number().int().min(1).max(10).optional(),
    preferredDay: z.string().max(50).optional(),
  }),
};

const openAiTools = TOOL_DEFINITIONS.map((tool) => ({
  type: 'function' as const,
  function: {
    name: tool.name,
    description: tool.description,
    parameters: tool.inputSchema,
  },
}));

export interface ToolCallTrace {
  name: string;
  ok: boolean;
}

export interface ChatResult {
  reply: string;
  model: string;
  toolCalls: ToolCallTrace[];
  usage: { promptTokens: number; completionTokens: number; totalTokens: number } | null;
  latencyMs: number;
}

export class ChatError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

type FetchFn = typeof fetch;

interface OpenAiMessage {
  role: string;
  content: string | null;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }>;
  tool_call_id?: string;
}

function parseToolArgs(name: string, raw: string): Record<string, unknown> {
  const schema = ToolArgSchemas[name];
  if (!schema) throw new Error(`unknown tool ${name}`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw || '{}');
  } catch {
    throw new Error(`tool ${name} sent invalid JSON arguments`);
  }
  const result = schema.safeParse(parsed);
  if (!result.success) throw new Error(`tool ${name} arguments failed validation`);
  return result.data;
}

/**
 * One chat turn with a bounded tool-calling loop. `fetchFn` is injectable
 * so tests and the eval runner's mock mode never touch the network.
 */
export async function runChat(
  env: Env,
  request: ChatRequest,
  fetchFn: FetchFn = fetch,
): Promise<ChatResult> {
  if (!env.OPENAI_API_KEY) {
    throw new ChatError(503, 'not_configured', 'Live chat is not configured on the server yet.');
  }
  const model = env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;
  const maxTurns = clampInt(env.MAX_TOOL_TURNS, 4, 1, 8);
  const timeoutMs = clampInt(env.REQUEST_TIMEOUT_MS, 25_000, 1_000, 60_000);
  const started = Date.now();

  const messages: OpenAiMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...request.messages.map((m) => ({ role: m.role, content: m.content })),
  ];
  const toolCalls: ToolCallTrace[] = [];
  let usage: { promptTokens: number; completionTokens: number; totalTokens: number } | null = null;

  for (let turn = 0; turn <= maxTurns; turn++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      response = await fetchFn(OPENAI_URL, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model,
          messages,
          tools: openAiTools,
          tool_choice: 'auto',
          temperature: 0.2,
          max_tokens: 600,
        }),
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new ChatError(504, 'upstream_timeout', 'The AI provider took too long. Try again.');
      }
      throw new ChatError(502, 'upstream_unreachable', 'Could not reach the AI provider.');
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      // Never forward provider bodies: they can echo request details.
      throw new ChatError(
        response.status === 429 ? 429 : 502,
        response.status === 429 ? 'provider_rate_limited' : 'provider_error',
        'The AI provider returned an error. Try again shortly.',
      );
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: OpenAiMessage }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    };
    if (data.usage) {
      const prev: { promptTokens: number; completionTokens: number; totalTokens: number } = usage ?? { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
      usage = {
        promptTokens: prev.promptTokens + (data.usage.prompt_tokens ?? 0),
        completionTokens: prev.completionTokens + (data.usage.completion_tokens ?? 0),
        totalTokens: prev.totalTokens + (data.usage.total_tokens ?? 0),
      };
    }
    const message = data.choices?.[0]?.message;
    if (!message) throw new ChatError(502, 'provider_error', 'Empty response from the AI provider.');

    const calls = message.tool_calls ?? [];
    if (calls.length === 0) {
      const reply = (message.content ?? '').trim();
      if (!reply) throw new ChatError(502, 'provider_error', 'Empty reply from the AI provider.');
      return { reply, model, toolCalls, usage, latencyMs: Date.now() - started };
    }
    if (turn === maxTurns) {
      throw new ChatError(502, 'tool_loop_exceeded', 'The assistant needed too many tool steps.');
    }

    messages.push(message);
    for (const call of calls.slice(0, 4)) {
      let output: string;
      let ok = true;
      try {
        const args = parseToolArgs(call.function.name, call.function.arguments);
        output = callCatalogueTool(call.function.name, args);
      } catch (err) {
        ok = false;
        output = `Tool error: ${err instanceof Error ? err.message : 'invalid call'}. Answer without inventing facts.`;
      }
      toolCalls.push({ name: call.function.name, ok });
      messages.push({ role: 'tool', tool_call_id: call.id, content: output });
    }
  }
  throw new ChatError(502, 'tool_loop_exceeded', 'The assistant needed too many tool steps.');
}

function clampInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  const value = Number.parseInt(raw ?? '', 10);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

/* ---------------- HTTP layer: CORS, rate limit, structured errors ------- */

const rateBuckets = new Map<string, { windowStart: number; count: number }>();

export function checkRateLimit(key: string, limitPerMinute: number, now = Date.now()): boolean {
  const bucket = rateBuckets.get(key);
  if (!bucket || now - bucket.windowStart >= 60_000) {
    rateBuckets.set(key, { windowStart: now, count: 1 });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= limitPerMinute;
}

export function corsHeaders(env: Env, origin: string | null): Record<string, string> {
  const allowed = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const headers: Record<string, string> = {
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    vary: 'Origin',
  };
  if (origin && allowed.includes(origin)) {
    headers['access-control-allow-origin'] = origin;
  }
  return headers;
}

function json(body: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

export async function handleRequest(
  request: Request,
  env: Env,
  fetchFn: FetchFn = fetch,
): Promise<Response> {
  const requestId = crypto.randomUUID();
  const started = Date.now();
  const origin = request.headers.get('origin');
  const cors: Record<string, string> = { ...corsHeaders(env, origin), 'x-request-id': requestId };
  const url = new URL(request.url);

  const log = (fields: Record<string, unknown>) =>
    console.log(JSON.stringify({ requestId, path: url.pathname, ...fields }));

  try {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (url.pathname === '/health' && request.method === 'GET') {
      return json({ ok: true, configured: Boolean(env.OPENAI_API_KEY) }, 200, cors);
    }
    if (url.pathname !== '/api/chat' || request.method !== 'POST') {
      throw new ChatError(404, 'not_found', 'Not found.');
    }
    if (origin && !cors['access-control-allow-origin']) {
      throw new ChatError(403, 'origin_not_allowed', 'This origin is not allowed to use the chat API.');
    }

    const clientIp = request.headers.get('cf-connecting-ip') ?? 'unknown';
    const limit = clampInt(env.RATE_LIMIT_PER_MINUTE, 20, 1, 600);
    if (!checkRateLimit(clientIp, limit)) {
      throw new ChatError(429, 'rate_limited', 'Too many requests. Wait a minute and try again.');
    }

    const raw = await request.text();
    if (raw.length > 32_768) throw new ChatError(413, 'payload_too_large', 'Request body too large.');
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw);
    } catch {
      throw new ChatError(400, 'invalid_json', 'Request body must be JSON.');
    }
    const parsed = ChatRequestSchema.safeParse(parsedJson);
    if (!parsed.success) {
      throw new ChatError(400, 'invalid_request', 'Send { messages: [{ role, content }] } with 1 to 20 messages.');
    }

    const result = await runChat(env, parsed.data, fetchFn);
    log({
      event: 'chat_ok',
      status: 200,
      latencyMs: Date.now() - started,
      model: result.model,
      toolCalls: result.toolCalls.map((t) => t.name),
      totalTokens: result.usage?.totalTokens ?? null,
    });
    return json({ ...result, requestId }, 200, cors);
  } catch (err) {
    const chatError =
      err instanceof ChatError ? err : new ChatError(500, 'internal_error', 'Something went wrong.');
    log({ event: 'chat_error', status: chatError.status, code: chatError.code, latencyMs: Date.now() - started });
    return json(
      { error: { code: chatError.code, message: chatError.message, requestId } },
      chatError.status,
      cors,
    );
  }
}
