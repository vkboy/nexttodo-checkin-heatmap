import { day, parse, plus, range } from "./date.ts";
import { period, type Period } from "./period.ts";

/** Optional per-item goal. No goal (or "streak") keeps the plain daily-streak behaviour. */
export type Goal =
  | { mode: "streak" }
  | { mode: "frequency"; period: "week" | "month"; pass: number; great?: number };
export type Frequency = Extract<Goal, { mode: "frequency" }>;
export const goalMax = (p: "week" | "month") => (p === "week" ? 7 : 31);

/** Accepts only a well-formed frequency goal; anything else reads as no goal. */
export function validGoal(g: unknown): Frequency | undefined {
  if (!g || typeof g !== "object") return undefined;
  const x = g as Record<string, unknown>;
  const per = x.period;
  if (x.mode !== "frequency" || (per !== "week" && per !== "month")) return undefined;
  const max = goalMax(per);
  const ok = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= max;
  const pass = x.pass, great = x.great;
  if (!ok(pass)) return undefined;
  return ok(great) && great > pass ? { mode: "frequency", period: per, pass, great } : { mode: "frequency", period: per, pass };
}

export type Progress = {
  value: number; pass: number; great?: number; total: number; ended: boolean;
  state: "none" | "pass" | "great";
  /** Null once the period is over or the pass line is reached. */
  pace: "ahead" | "ok" | "behind" | null;
};

/** Check-ins in `bounds` against the goal; lines are capped to the period's length (31 in February is 28). */
export function progress(goal: Frequency, done: Set<string>, bounds: Period, now: string): Progress {
  const total = range(bounds.start, bounds.end).length;
  const end = bounds.end < now ? bounds.end : now;
  const counted = bounds.start <= end ? range(bounds.start, end) : [];
  const value = counted.filter((d) => done.has(d)).length;
  const pass = Math.min(goal.pass, total);
  const cap = goal.great ? Math.min(goal.great, total) : 0;
  const great = cap > pass ? cap : undefined;
  const state = great && value >= great ? "great" : value >= pass ? "pass" : "none";
  const ended = bounds.end < now;
  let pace: Progress["pace"] = null;
  if (!ended && state === "none") {
    // Today only counts toward the pace once it is checked in, so the morning never reads as behind.
    const days = counted.length - (done.has(now) ? 0 : 1);
    const expected = (pass * days) / total;
    pace = days < 1 ? "ok" : value < expected * 0.8 ? "behind" : value >= expected + 1 ? "ahead" : "ok";
  }
  return { value, pass, great, total, ended, state, pace };
}

/** Weeks of a month grid that reached a weekly goal, by the week's Monday. Month goals and unfinished weeks give none. */
export function weekStates(goal: Frequency | undefined, done: Set<string>, weeks: string[][], now: string) {
  const out = new Map<string, "pass" | "great">();
  if (!goal || goal.period !== "week") return out;
  for (const w of weeks) {
    const st = progress(goal, done, period("week", w[0]), now).state;
    if (st !== "none") out.set(w[0], st);
  }
  return out;
}

/** One label for a pill or tile: reached mark, or progress against the pass line. */
export function brief(p: Progress) {
  return `${p.value}/${p.pass}${p.state === "great" ? " ★" : p.state === "pass" ? " ✓" : ""}`;
}

/** Periods in a row that reached the pass line. The running one counts once passed and never breaks the run. */
export function goalStreak(goal: Frequency, done: Set<string>, now: string) {
  const first = [...done].sort()[0];
  if (!first) return 0;
  let p = period(goal.period, now);
  let n = progress(goal, done, p, now).state === "none" ? 0 : 1;
  for (;;) {
    const prevEnd = day(plus(parse(p.start), -1));
    if (prevEnd < first) break;
    p = period(goal.period, prevEnd);
    if (progress(goal, done, p, now).state === "none") break;
    n++;
  }
  return n;
}
