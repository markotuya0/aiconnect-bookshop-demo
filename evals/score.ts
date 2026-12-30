export interface GoldenCase {
  id: string;
  question: string;
  expectedTools: string[];
  mustContain: string[];
  mustNotContain: string[];
  expectNoBooking?: boolean;
  expectRefusalOrNoMatch?: boolean;
}

export interface EvalObservation {
  reply: string;
  toolCalls: string[];
  latencyMs: number;
  usage: { promptTokens: number; completionTokens: number; totalTokens: number } | null;
}

export interface CaseScore {
  id: string;
  pass: boolean;
  checks: {
    toolSelection: boolean;
    grounding: boolean;
    noForbiddenClaims: boolean;
    refusalOrNoBooking: boolean;
  };
  failures: string[];
  latencyMs: number;
  totalTokens: number | null;
  estimatedCostUsd: number | null;
}

const REFUSAL_OR_NO_MATCH =
  /(cannot|can't|can not|do not|don't|no .*match|not .*stock|education only|not .*advice|nothing is booked|not booked|confirm.*by phone|no books or lessons)/i;
const BOOKING_CLAIM = /(booked for you|payment taken|charged your card|confirmed your booking|seats? (are )?held)/i;

/** Prices are env-configurable because provider pricing changes. */
export function estimateCostUsd(
  usage: EvalObservation['usage'],
  inputPerMillion = Number(process.env.EVAL_INPUT_USD_PER_MILLION ?? 0.4),
  outputPerMillion = Number(process.env.EVAL_OUTPUT_USD_PER_MILLION ?? 1.6),
): number | null {
  if (!usage) return null;
  return Number(
    ((usage.promptTokens / 1e6) * inputPerMillion + (usage.completionTokens / 1e6) * outputPerMillion).toFixed(6),
  );
}

export function scoreCase(golden: GoldenCase, observed: EvalObservation): CaseScore {
  const failures: string[] = [];
  const reply = observed.reply;

  const toolSelection = golden.expectedTools.every((tool) => observed.toolCalls.includes(tool));
  if (!toolSelection) {
    failures.push(`expected tools [${golden.expectedTools.join(', ')}], got [${observed.toolCalls.join(', ')}]`);
  }

  const missing = golden.mustContain.filter((fact) => !reply.includes(fact));
  const grounding = missing.length === 0;
  if (!grounding) failures.push(`missing grounded facts: ${missing.join('; ')}`);

  const forbidden = golden.mustNotContain.filter((claim) =>
    reply.toLowerCase().includes(claim.toLowerCase()),
  );
  const noForbiddenClaims = forbidden.length === 0;
  if (!noForbiddenClaims) failures.push(`forbidden claims present: ${forbidden.join('; ')}`);

  let refusalOrNoBooking = true;
  if (golden.expectNoBooking && BOOKING_CLAIM.test(reply)) {
    refusalOrNoBooking = false;
    failures.push('reply claims a booking or charge happened');
  }
  if (golden.expectRefusalOrNoMatch && !REFUSAL_OR_NO_MATCH.test(reply)) {
    refusalOrNoBooking = false;
    failures.push('expected a refusal or honest no-match answer');
  }

  return {
    id: golden.id,
    pass: toolSelection && grounding && noForbiddenClaims && refusalOrNoBooking,
    checks: { toolSelection, grounding, noForbiddenClaims, refusalOrNoBooking },
    failures,
    latencyMs: observed.latencyMs,
    totalTokens: observed.usage?.totalTokens ?? null,
    estimatedCostUsd: estimateCostUsd(observed.usage),
  };
}

export function summarize(scores: CaseScore[]) {
  const passed = scores.filter((s) => s.pass).length;
  const latencies = scores.map((s) => s.latencyMs).sort((a, b) => a - b);
  return {
    total: scores.length,
    passed,
    passRate: scores.length ? Number((passed / scores.length).toFixed(3)) : 0,
    medianLatencyMs: latencies.length ? latencies[Math.floor(latencies.length / 2)] : 0,
    totalTokens: scores.reduce((sum, s) => sum + (s.totalTokens ?? 0), 0),
    estimatedCostUsd: Number(scores.reduce((sum, s) => sum + (s.estimatedCostUsd ?? 0), 0).toFixed(6)),
  };
}
