import { describe, expect, it, vi } from 'vitest';
import { handleRequest, runChat, type Env } from './chat';

const ENV: Env = {
  OPENAI_API_KEY: 'sk-test-not-real',
  ALLOWED_ORIGINS: 'https://markotuya0.github.io,http://localhost:5173',
  RATE_LIMIT_PER_MINUTE: '3',
};

function openAiResponse(message: unknown, usage = { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 }) {
  return new Response(JSON.stringify({ choices: [{ message }], usage }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

describe('runChat tool loop', () => {
  it('calls the catalogue tool, then answers from its output', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(
        openAiResponse({
          role: 'assistant',
          content: null,
          tool_calls: [
            {
              id: 'call_1',
              type: 'function',
              function: { name: 'check_stock_and_price', arguments: '{"skuOrTitle":"BK-003"}' },
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        openAiResponse({ role: 'assistant', content: 'The Psychology of Money is NGN 12,500, 20 in stock.' }),
      );
    const result = await runChat(ENV, { messages: [{ role: 'user', content: 'Price of BK-003?' }] }, fetchFn as never);
    expect(result.reply).toContain('NGN 12,500');
    expect(result.toolCalls).toEqual([{ name: 'check_stock_and_price', ok: true }]);
    expect(result.usage?.totalTokens).toBe(30);
    // The tool result fed back to the model must carry the grounded fact.
    const secondBody = JSON.parse(String(fetchFn.mock.calls[1][1].body));
    const toolMessage = secondBody.messages.find((m: { role: string }) => m.role === 'tool');
    expect(toolMessage.content).toContain('20 in stock');
    // Key goes to OpenAI only, in the Authorization header.
    expect(fetchFn.mock.calls[0][1].headers.authorization).toBe('Bearer sk-test-not-real');
  });

  it('rejects invalid model tool arguments instead of executing them', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(
        openAiResponse({
          role: 'assistant',
          content: null,
          tool_calls: [
            {
              id: 'call_1',
              type: 'function',
              function: { name: 'check_lesson_availability', arguments: '{"sku":"LS-101","seats":999}' },
            },
          ],
        }),
      )
      .mockResolvedValueOnce(openAiResponse({ role: 'assistant', content: 'I can check up to 10 seats.' }));
    const result = await runChat(ENV, { messages: [{ role: 'user', content: 'Book 999 seats' }] }, fetchFn as never);
    expect(result.toolCalls).toEqual([{ name: 'check_lesson_availability', ok: false }]);
  });

  it('fails closed with 503 when no key is configured', async () => {
    await expect(
      runChat({}, { messages: [{ role: 'user', content: 'hi' }] }, vi.fn() as never),
    ).rejects.toMatchObject({ status: 503, code: 'not_configured' });
  });

  it('stops a runaway tool loop at max turns', async () => {
    const loopMessage = {
      role: 'assistant',
      content: null,
      tool_calls: [
        { id: 'c', type: 'function', function: { name: 'opening_hours', arguments: '{}' } },
      ],
    };
    const fetchFn = vi.fn().mockImplementation(async () => openAiResponse(loopMessage));
    await expect(
      runChat({ ...ENV, MAX_TOOL_TURNS: '2' }, { messages: [{ role: 'user', content: 'hours?' }] }, fetchFn as never),
    ).rejects.toMatchObject({ code: 'tool_loop_exceeded' });
  });
});

describe('handleRequest HTTP layer', () => {
  const post = (body: unknown, origin = 'https://markotuya0.github.io') =>
    new Request('https://worker.example/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin, 'cf-connecting-ip': `ip-${Math.random()}` },
      body: JSON.stringify(body),
    });

  it('validates the request body with zod', async () => {
    const res = await handleRequest(post({ messages: [] }), ENV, vi.fn() as never);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error.code).toBe('invalid_request');
    expect(data.error.requestId).toBeTruthy();
    expect(res.headers.get('x-request-id')).toBe(data.error.requestId);
  });

  it('blocks origins outside the allowlist', async () => {
    const res = await handleRequest(
      post({ messages: [{ role: 'user', content: 'hi' }] }, 'https://evil.example'),
      ENV,
      vi.fn() as never,
    );
    expect(res.status).toBe(403);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('answers CORS preflight for allowed origins only', async () => {
    const res = await handleRequest(
      new Request('https://worker.example/api/chat', {
        method: 'OPTIONS',
        headers: { origin: 'http://localhost:5173' },
      }),
      ENV,
      vi.fn() as never,
    );
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
  });

  it('rate limits per client IP', async () => {
    const fetchFn = vi.fn().mockImplementation(async () =>
      openAiResponse({ role: 'assistant', content: 'Hello.' }),
    );
    const make = () =>
      new Request('https://worker.example/api/chat', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://markotuya0.github.io',
          'cf-connecting-ip': '203.0.113.7',
        },
        body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] }),
      });
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) statuses.push((await handleRequest(make(), ENV, fetchFn as never)).status);
    expect(statuses).toEqual([200, 200, 200, 429]);
  });

  it('health endpoint reports configuration without leaking secrets', async () => {
    const res = await handleRequest(new Request('https://worker.example/health'), ENV, vi.fn() as never);
    expect(await res.json()).toEqual({ ok: true, configured: true });
  });
});
