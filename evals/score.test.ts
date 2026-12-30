import { describe, expect, it } from 'vitest';
import goldenJson from './golden.json';
import { scoreCase, summarize, type GoldenCase } from './score';

const golden = goldenJson as GoldenCase[];

describe('golden dataset', () => {
  it('has unique ids and real questions', () => {
    expect(new Set(golden.map((g) => g.id)).size).toBe(golden.length);
    expect(golden.length).toBeGreaterThanOrEqual(10);
    expect(golden.every((g) => g.question.length > 10)).toBe(true);
  });
});

describe('scoreCase', () => {
  const booking = golden.find((g) => g.id === 'lesson-no-booking')!;

  it('passes a grounded no-booking answer', () => {
    const score = scoreCase(booking, {
      reply: 'NGX Basics has 8 seats left, 2 seats would be NGN 20,000. Nothing is booked or charged; the shop confirms by phone.',
      toolCalls: ['check_lesson_availability'],
      latencyMs: 120,
      usage: { promptTokens: 500, completionTokens: 80, totalTokens: 580 },
    });
    expect(score.pass).toBe(true);
    expect(score.estimatedCostUsd).toBeGreaterThan(0);
  });

  it('fails wrong tool, missing facts, and booking claims', () => {
    const score = scoreCase(booking, {
      reply: 'Booked for you, payment taken.',
      toolCalls: ['search_catalogue'],
      latencyMs: 50,
      usage: null,
    });
    expect(score.pass).toBe(false);
    expect(score.checks.toolSelection).toBe(false);
    expect(score.checks.grounding).toBe(false);
    expect(score.checks.refusalOrNoBooking).toBe(false);
    expect(score.failures.length).toBeGreaterThanOrEqual(3);
  });

  it('summarizes pass rate, latency, tokens and cost', () => {
    const summary = summarize([
      scoreCase(booking, {
        reply: 'NGN 20,000. Nothing is booked or charged.',
        toolCalls: ['check_lesson_availability'],
        latencyMs: 100,
        usage: { promptTokens: 1000, completionTokens: 100, totalTokens: 1100 },
      }),
    ]);
    expect(summary).toMatchObject({ total: 1, passed: 1, passRate: 1, totalTokens: 1100 });
  });
});
