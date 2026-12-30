import { describe, expect, it } from 'vitest';
import { SYSTEM_PROMPT, callCatalogueTool } from './tools';

/**
 * Golden questions for the demo, in the EvalGate pattern: each visitor
 * question maps to the tool call the model should make and the facts the
 * answer must contain. If catalogue or prompt changes break grounding,
 * these fail in CI before a customer sees a wrong price.
 */
const GOLDEN = [
  {
    question: 'I am new to investing. What should I read first under NGN 15,000?',
    tool: 'search_catalogue',
    args: { query: 'beginner', kind: 'book', maxPriceNgn: 15000 },
    mustContain: ['The Psychology of Money', 'NGN 12,500'],
    mustNotContain: ['Security Analysis'],
  },
  {
    question: 'Do you have a beginner lesson on Nigerian stocks?',
    tool: 'search_catalogue',
    args: { query: 'ngx beginner', kind: 'lesson' },
    mustContain: ['NGX Basics', 'NGN 10,000', '8 seats left'],
    mustNotContain: [],
  },
  {
    question: 'Is The Psychology of Money in stock, and how much is it?',
    tool: 'check_stock_and_price',
    args: { skuOrTitle: 'The Psychology of Money' },
    mustContain: ['NGN 12,500', '20 in stock'],
    mustNotContain: ['out of stock'],
  },
  {
    question: 'Is One Up On Wall Street available?',
    tool: 'check_stock_and_price',
    args: { skuOrTitle: 'BK-004' },
    mustContain: ['out of stock'],
    mustNotContain: ['in stock'],
  },
  {
    question: 'When are you open on Saturday?',
    tool: 'opening_hours',
    args: {},
    mustContain: ['Saturday: 10:00 to 18:00'],
    mustNotContain: [],
  },
  {
    question: 'Can I book 2 seats for NGX Basics on Saturday?',
    tool: 'check_lesson_availability',
    args: { sku: 'LS-101', seats: 2, preferredDay: 'Saturday' },
    mustContain: ['NGN 20,000', 'Nothing is booked or charged'],
    mustNotContain: ['booked for you', 'payment taken'],
  },
] as const;

describe('golden questions', () => {
  for (const golden of GOLDEN) {
    it(golden.question, () => {
      const output = callCatalogueTool(golden.tool, { ...golden.args });
      for (const fact of golden.mustContain) expect(output).toContain(fact);
      for (const banned of golden.mustNotContain) expect(output).not.toContain(banned);
    });
  }

  it('system prompt forbids invented facts and investment advice', () => {
    expect(SYSTEM_PROMPT).toMatch(/never invent/i);
    expect(SYSTEM_PROMPT).toMatch(/never personal investment advice/i);
    expect(SYSTEM_PROMPT).toMatch(/books nothing and charges nothing/i);
  });
});
