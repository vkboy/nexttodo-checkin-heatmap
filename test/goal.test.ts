import { test } from "node:test";
import assert from "node:assert/strict";
import { goalStreak, progress, validGoal, type Frequency } from "../src/goal.ts";
import { period } from "../src/period.ts";

const now = "2026-12-16"; // Wednesday
const week = (pass: number, great?: number): Frequency => ({ mode: "frequency", period: "week", pass, ...(great ? { great } : {}) });
const wk = period("week", now);

test("weekly progress counts Monday to today and reads ahead of pace", () => {
  const p = progress(week(3), new Set(["2026-12-14", "2026-12-15", "2026-12-13"]), wk, now);
  assert.equal(p.value, 2);
  assert.equal(p.state, "none");
  assert.equal(p.pace, "ahead");
  assert.equal(p.ended, false);
});
test("pass and great tiers", () => {
  const d = new Set(["2026-12-14", "2026-12-15", "2026-12-16"]);
  assert.equal(progress(week(3, 5), d, wk, now).state, "pass");
  assert.equal(progress(week(2, 3), d, wk, now).state, "great");
  assert.equal(progress(week(3, 5), d, wk, now).pace, null);
});
test("monthly goal behind pace mid-month; first day never behind", () => {
  const g: Frequency = { mode: "frequency", period: "month", pass: 20 };
  assert.equal(progress(g, new Set(), period("month", now), now).pace, "behind");
  assert.equal(progress(g, new Set(), period("month", "2026-12-01"), "2026-12-01").pace, "ok");
});
test("lines are capped to the period length", () => {
  const feb = new Set(Array.from({ length: 28 }, (_, i) => `2026-02-${String(i + 1).padStart(2, "0")}`));
  const p = progress({ mode: "frequency", period: "month", pass: 31 }, feb, period("month", "2026-02-10"), "2026-03-05");
  assert.equal(p.pass, 28);
  assert.equal(p.state, "pass");
  assert.equal(p.ended, true);
});
test("weekly streak skips the unfinished week and stops at a miss", () => {
  const d = new Set(["2026-11-24", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-14"]);
  assert.equal(goalStreak(week(3), d, now), 2);
  d.add("2026-12-15"); d.add("2026-12-16");
  assert.equal(goalStreak(week(3), d, now), 3);
  assert.equal(goalStreak(week(3), new Set(), now), 0);
});
test("validGoal rejects malformed goals", () => {
  assert.deepEqual(validGoal({ mode: "frequency", period: "week", pass: 3, great: 5 }), week(3, 5));
  assert.deepEqual(validGoal({ mode: "frequency", period: "week", pass: 3, great: 2 }), week(3));
  for (const g of [undefined, null, 5, { mode: "streak" }, { mode: "frequency", period: "day", pass: 1 }, { mode: "frequency", period: "week", pass: 8 }, { mode: "frequency", period: "month", pass: 1.5 }])
    assert.equal(validGoal(g), undefined);
});

import { brief, weekStates } from "../src/goal.ts";
import { monthWeeks } from "../src/month.ts";
test("weekStates marks only reached weeks, by Monday; month goals mark none", () => {
  const d = new Set(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-08"]);
  const weeks = monthWeeks("2026-12");
  const s = weekStates(week(3), d, weeks, now);
  assert.deepEqual([...s], [["2026-11-30", "pass"]]);
  assert.equal(weekStates({ mode: "frequency", period: "month", pass: 3 }, d, weeks, now).size, 0);
  assert.equal(weekStates(undefined, d, weeks, now).size, 0);
});
test("brief shows value/pass with a mark once reached", () => {
  const d = new Set(["2026-12-14", "2026-12-15"]);
  assert.equal(brief(progress(week(3), d, wk, now)), "2/3");
  d.add("2026-12-16");
  assert.equal(brief(progress(week(3), d, wk, now)), "3/3 ✓");
  assert.equal(brief(progress(week(2, 3), d, wk, now)), "3/2 ★");
});
