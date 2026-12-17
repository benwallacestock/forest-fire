/**
 * Colours that tell goals apart on the chart, in a fixed order. None is a red
 * or a green, which are kept for late and on time.
 */
export const GOAL_COLORS = ["#2563eb", "#7c3aed", "#0e7490", "#c026d3", "#475569", "#a16207"] as const;

/** A goal's colour: the one picked for it, else its place in GOAL_COLORS. */
export function goalColor(color: string | undefined, index: number): string {
  return color || GOAL_COLORS[index % GOAL_COLORS.length];
}
