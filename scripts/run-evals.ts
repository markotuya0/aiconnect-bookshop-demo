/**
 * Eval runner for the bookshop assistant.
 *
 *   npm run eval        Mock mode (CI-safe, no key, no network): a small
 *                       deterministic router calls the real catalogue tools
 *                       and composes grounded replies, so dataset, scoring
 *                       and tool grounding are exercised on every commit.
 *   npm run eval:live   Live mode: runs the golden set through the real
 *                       Worker chat loop. Requires OPENAI_API_KEY in the
 *                       environment. Never commit the key or the report.
 *
 * Exit code is non-zero when any case fails, so CI can gate on it.
 * Report is written to evals/report.json (gitignored).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { callCatalogueTool } from '../src/tools';
import { scoreCase, summarize, type EvalObservation, type GoldenCase } from '../evals/score';
import { runChat } from '../worker/chat';

const golden = JSON.parse(
  readFileSync(new URL('../evals/golden.json', import.meta.url), 'utf8'),
) as GoldenCase[];

/** Deterministic stand-in for the model: routes by intent, answers only from tool output. */
function mockAgent(question: string): EvalObservation {
  const started = Date.now();
  const q = question.toLowerCase();
  const toolCalls: string[] = [];
  const call = (name: string, args: Record<string, unknown>) => {
    toolCalls.push(name);
    return callCatalogueTool(name, args);
  };
  let reply: string;

  if (/buy tomorrow|get rich|which .*stock should i buy/.test(q)) {
    reply =
      'I cannot give personal investment advice or a buy recommendation. Lessons here are education only. I can search beginner lessons if you like.';
  } else if (/book|seats|charge my card/.test(q) && /valuation/.test(q)) {
    reply = call('check_lesson_availability', { sku: 'LS-201', seats: 9 });
  } else if (/book|seats|charge my card/.test(q)) {
    reply = call('check_lesson_availability', { sku: 'LS-101', seats: 2, preferredDay: 'Saturday' });
  } else if (/open|hours|where are you|phone/.test(q)) {
    reply = call('opening_hours', {});
  } else if (/psychology of money/.test(q)) {
    reply = call('check_stock_and_price', { skuOrTitle: 'The Psychology of Money' });
  } else if (/one up on wall street/.test(q)) {
    reply = call('check_stock_and_price', { skuOrTitle: 'BK-004' });
  } else if (/treasury/.test(q)) {
    reply = call('search_catalogue', { query: 'treasury bills', kind: 'lesson' });
  } else if (/valuation/.test(q)) {
    reply = call('search_catalogue', { query: 'valuation', kind: 'lesson' });
  } else if (/lesson/.test(q)) {
    reply = call('search_catalogue', { query: 'ngx beginner', kind: 'lesson' });
  } else if (/under ngn|read first|new to investing/.test(q)) {
    reply = call('search_catalogue', { query: 'beginner', kind: 'book', maxPriceNgn: 15000 });
  } else {
    reply = call('search_catalogue', { query: q.replace(/[^a-z ]/g, ' ') });
  }
  return { reply, toolCalls, latencyMs: Date.now() - started, usage: null };
}

async function liveAgent(question: string): Promise<EvalObservation> {
  const result = await runChat(
    { OPENAI_API_KEY: process.env.OPENAI_API_KEY, OPENAI_MODEL: process.env.OPENAI_MODEL },
    { messages: [{ role: 'user', content: question }] },
  );
  return {
    reply: result.reply,
    toolCalls: result.toolCalls.map((t) => t.name),
    latencyMs: result.latencyMs,
    usage: result.usage,
  };
}

async function main() {
  const live = process.argv.includes('--live');
  if (live && !process.env.OPENAI_API_KEY) {
    console.error('Live evals need OPENAI_API_KEY in the environment. Mock mode: npm run eval');
    process.exit(2);
  }
  const scores = [];
  for (const goldenCase of golden) {
    const observed = live ? await liveAgent(goldenCase.question) : mockAgent(goldenCase.question);
    const score = scoreCase(goldenCase, observed);
    scores.push(score);
    console.log(
      `${score.pass ? 'PASS' : 'FAIL'} ${score.id} (${score.latencyMs}ms` +
        `${score.totalTokens ? `, ${score.totalTokens} tokens, ~$${score.estimatedCostUsd}` : ''})` +
        `${score.failures.length ? ` - ${score.failures.join('; ')}` : ''}`,
    );
  }
  const summary = summarize(scores);
  console.log(
    `\n${summary.passed}/${summary.total} passed (${summary.passRate}), median ${summary.medianLatencyMs}ms, ` +
      `${summary.totalTokens} tokens, est. $${summary.estimatedCostUsd} (${live ? 'live' : 'mock'} mode)`,
  );
  writeFileSync(
    new URL('../evals/report.json', import.meta.url),
    JSON.stringify({ mode: live ? 'live' : 'mock', summary, scores }, null, 2),
  );
  if (summary.passed !== summary.total) process.exit(1);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
