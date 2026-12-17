import { describe, it, expect } from "vitest";
import { allEstimateMatches, applyEstimateSource, compileEstimatePattern, extractEstimate } from "./estimates";
import type { LinearIssue } from "../linear/types";

const issue = (over: Partial<LinearIssue>): LinearIssue => ({
  id: "i", identifier: "SPR-1", title: "A ticket", url: "", estimate: 3,
  priority: null, priorityLabel: null, createdAt: "2026-05-01T00:00:00Z",
  startedAt: null, completedAt: null, archivedAt: null, canceledAt: null,
  state: { id: "s", name: "Todo", type: "unstarted" }, parent: null, history: [],
  ...over,
});

const re = (pattern: string) => {
  const c = compileEstimatePattern(pattern);
  if (!c.ok) throw new Error(c.error);
  return c.re;
};

describe("compileEstimatePattern", () => {
  it("reports an invalid pattern instead of throwing", () => {
    const c = compileEstimatePattern("Estimate: (\\d+");
    expect(c.ok).toBe(false);
  });
  it("rejects an empty pattern", () => {
    expect(compileEstimatePattern("  ").ok).toBe(false);
  });
});

describe("extractEstimate", () => {
  it("reads the first capture group from the description", () => {
    const iss = issue({ description: "Some context.\n\nEstimate: 2.5 days\n" });
    expect(extractEstimate(iss, re("estimate:\\s*(\\d+(?:\\.\\d+)?)"))).toBe(2.5);
  });
  it("reads from the title too", () => {
    const iss = issue({ title: "[3d] Wire up the manifold", description: null });
    expect(extractEstimate(iss, re("\\[(\\d+(?:\\.\\d+)?)d\\]"))).toBe(3);
  });
  it("uses the whole match when the pattern has no group", () => {
    const iss = issue({ title: "Fix valve 4", description: "" });
    expect(extractEstimate(iss, re("\\d+"))).toBe(4);
  });
  it("accepts a decimal comma", () => {
    const iss = issue({ description: "Days: 1,5" });
    expect(extractEstimate(iss, re("days:\\s*([\\d.,]+)"))).toBe(1.5);
  });
  it("anchors work per line", () => {
    const iss = issue({ description: "intro\nEstimate: 4\noutro" });
    expect(extractEstimate(iss, re("^estimate:\\s*(\\d+)$"))).toBe(4);
  });
  it("returns null when nothing matches or the match isn't a number", () => {
    expect(extractEstimate(issue({ description: "no number here" }), re("estimate:\\s*(\\d+)"))).toBeNull();
    expect(extractEstimate(issue({ description: "Estimate: tbc" }), re("estimate:\\s*(\\w+)"))).toBeNull();
  });
});

describe("applyEstimateSource", () => {
  const issues = [
    issue({ id: "a", estimate: 5, description: "Estimate: 2" }),
    issue({ id: "b", estimate: 8, description: "nothing" }),
  ];

  it("leaves issues alone when no pattern is configured", () => {
    const r = applyEstimateSource(issues, undefined);
    expect(r.issues).toBe(issues);
    expect(r.active).toBe(false);
  });

  it("replaces the estimate and leaves unmatched tickets unestimated", () => {
    const r = applyEstimateSource(issues, { pattern: "estimate:\\s*(\\d+)" });
    expect(r.issues.map((i) => i.estimate)).toEqual([2, null]);
    expect(r.matched).toBe(1);
    expect(r.total).toBe(2);
    // The originals aren't mutated — they're shared with the cache.
    expect(issues[0].estimate).toBe(5);
  });

  it("can fall back to Linear's estimate for unmatched tickets", () => {
    const r = applyEstimateSource(issues, { pattern: "estimate:\\s*(\\d+)", fallbackToLinear: true });
    expect(r.issues.map((i) => i.estimate)).toEqual([2, 8]);
    expect(r.matched).toBe(1);
  });

  it("an invalid pattern changes nothing and says why", () => {
    const r = applyEstimateSource(issues, { pattern: "(" });
    expect(r.issues).toBe(issues);
    expect(r.error).toBeTruthy();
  });

  it("flags issues cached before descriptions were fetched", () => {
    const old = [issue({ id: "c", description: undefined })];
    expect(applyEstimateSource(old, { pattern: "x(\\d)" }).missingText).toBe(true);
    expect(applyEstimateSource(issues, { pattern: "x(\\d)" }).missingText).toBe(false);
  });
});

describe("allEstimateMatches", () => {
  const description = "Some context.\n\n**Sheet estimate:** 0.5 days · **Risk:** None\n\n**Claude estimate:** 1 day. Pure shared function.";
  const re = (pattern: string) => {
    const c = compileEstimatePattern(pattern);
    if (!c.ok) throw new Error(c.error);
    return c.re;
  };

  it("lists every match in reading order, with the label it came from", () => {
    const found = allEstimateMatches(issue({ description }), re("estimate:\\W*(\\d+(?:[.,]\\d+)?)"));
    expect(found.map((m) => m.value)).toEqual([0.5, 1]);
    expect(found[0].line).toContain("Sheet estimate");
    expect(found[1].line).toContain("Claude estimate");
  });

  it("agrees with extractEstimate on which one is used", () => {
    const pattern = re("estimate:\\W*(\\d+(?:[.,]\\d+)?)");
    expect(extractEstimate(issue({ description }), pattern)).toBe(0.5);
  });

  it("finds one match once the label is in the pattern", () => {
    const found = allEstimateMatches(issue({ description }), re("claude estimate:\\W*(\\d+(?:[.,]\\d+)?)"));
    expect(found.map((m) => m.value)).toEqual([1]);
  });
});
