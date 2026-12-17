import {
  workingDaysBetween,
  type ISODate,
} from "../date/working-days";
import { capacityUsage } from "../people/capacity";
import type { Person } from "../people/types";
import { bucketAtEod, stateAtEod } from "../linear/status-history";
import type { LinearIssue, StateBucket } from "../linear/types";
import type { DashboardConfig, DashboardSnapshot, Rag } from "./types";
import { computeRollingVelocity, velocityWindowDays } from "./velocity";

export function ragFromPercents(
  actualPct: number,
  expectedPct: number,
): Rag {
  if (actualPct >= expectedPct - 5) return "green";
  if (actualPct >= expectedPct - 20) return "amber";
  return "red";
}

function sumPts(issues: LinearIssue[]): number {
  return issues.reduce((s, i) => s + (i.estimate ?? 0), 0);
}

/**
 * Pure computation: given the dashboard config, the list of issues, and a
 * virtual "today" date, return all the numbers a snapshot needs.
 *
 * No DOM, no fetching, no localStorage — pure inputs to outputs so it's
 * trivially testable and reusable for both today's view and historical frames.
 */
export function computeSnapshot(
  config: DashboardConfig,
  people: Person[],
  issues: LinearIssue[],
  asOf: ISODate,
): DashboardSnapshot {
  const workingDays = workingDaysBetween(config.startDate, config.targetDate);
  const totalDays = workingDays.length;
  // elapsed = working days from start through asOf (inclusive), capped at total
  const elapsedDays = Math.min(
    workingDays.filter((d) => d <= asOf).length,
    totalDays,
  );
  const remainingDays = Math.max(0, totalDays - elapsedDays);

  // Active scope at asOf: issues created by then and not cancelled/archived by then.
  const inScope = issues.filter((iss) => {
    const created = new Date(iss.createdAt);
    if (created > new Date(asOf + "T23:59:59")) return false;
    if (
      iss.canceledAt &&
      new Date(iss.canceledAt) <= new Date(asOf + "T23:59:59")
    )
      return false;
    if (
      iss.archivedAt &&
      new Date(iss.archivedAt) <= new Date(asOf + "T23:59:59")
    )
      return false;
    return true;
  });

  // Bucket each in-scope issue
  const byBucket: Record<StateBucket, LinearIssue[]> = {
    done: [], staging: [], review: [], dev: [], blocked: [], todo: [],
  };
  for (const iss of inScope) {
    const b = bucketAtEod(iss, asOf, config.bucketMapping);
    if (b) byBucket[b].push(iss);
  }

  const totalPts = sumPts(inScope);
  const shippedPts = sumPts(byBucket.done) + sumPts(byBucket.staging);
  const reviewPts = sumPts(byBucket.review);
  const devPts = sumPts(byBucket.dev);
  const inFlightPts = reviewPts + devPts;
  const notStartedPts = sumPts(byBucket.todo);

  const { used: capacityUsed, total: capacityTotal, ratio: capacityRatio } =
    capacityUsage(people, config.peopleAssignments, workingDays, asOf);

  const expectedPct = capacityRatio * 100;
  const actualPct = totalPts > 0 ? (shippedPts / totalPts) * 100 : 0;
  const inFlightPct =
    totalPts > 0 ? ((shippedPts + inFlightPts) / totalPts) * 100 : 0;

  // Velocity is "pts per dev-day" averaged over a trailing 2-week window — responds
  // to recent changes (e.g. team ramping up) instead of being dragged down by a slow
  // start. The pace line adds velocity × number-of-devs-working on each forward day,
  // so it goes flat on team-wide off days and rises proportionally to who's around.
  const rolling = computeRollingVelocity(
    issues,
    people,
    config.peopleAssignments,
    workingDays,
    asOf,
    config.startDate,
    config.bucketMapping,
    velocityWindowDays(config),
  );
  const actualVelocity = rolling.velocity;
  const capacityRemaining = capacityTotal - capacityUsed;
  const requiredVelocity =
    capacityRemaining > 0 ? (totalPts - shippedPts) / capacityRemaining : 0;

  return {
    asOf,
    elapsedDays,
    totalDays,
    remainingDays,
    capacityUsed,
    capacityTotal,
    capacityRatio,
    totalPts,
    shippedPts,
    reviewPts,
    devPts,
    inFlightPts,
    notStartedPts,
    doneCount: byBucket.done.filter((i) => i.estimate).length,
    stagingCount: byBucket.staging.filter((i) => i.estimate).length,
    reviewCount: byBucket.review.filter((i) => i.estimate).length,
    devCount: byBucket.dev.filter((i) => i.estimate).length,
    blockedCount: byBucket.blocked.filter((i) => i.estimate).length,
    actualPct,
    expectedPct,
    inFlightPct,
    actualVelocity,
    requiredVelocity,
    rag: ragFromPercents(actualPct, expectedPct),
  };
}

/** Re-export for component use. */
export { stateAtEod, workingDaysBetween };
