import { test } from "node:test";
import assert from "node:assert/strict";
import { allowed, label, move, period, stats, validDate } from "../src/period.ts";
import { range } from "../src/date.ts";
import { scoresFor } from "../src/intensity.ts";

const now = "2026-12-16";
test("week starts Monday and crosses month/year without losing days", () => {
  assert.deepEqual(period("week", "2027-01-01"), { start: "2026-12-28", end: "2027-01-03" });
  assert.deepEqual(period("week", "2026-12-16"), { start: "2026-12-14", end: "2026-12-20" });
});
test("year contains exactly 365 or 366 unique days", () => {
  for (const [year, count] of [[2026, 365], [2028, 366]] as const) {
    const p = period("year", `${year}-06-15`);
    assert.equal(new Set(range(p.start, p.end)).size, count);
  }
});
test("real date validation rejects rollover and malformed strings", () => {
  assert.equal(validDate("2028-02-29"), true);
  for (const d of ["2026-02-29", "2026-04-31", "2026-13-01", "2026-1-01", "0099-01-01", "bad"]) assert.equal(validDate(d), false);
});
test("page movement keeps desired date and clamps leap day", () => {
  assert.equal(move("month", "2026-01-31", 1), "2026-02-28");
  assert.equal(move("month", "2026-02-28", 1, 31), "2026-03-31");
  assert.equal(move("year", "2028-02-29", 1), "2029-02-28");
  assert.equal(move("week", "2026-12-30", 1), "2027-01-06");
});
test("current periods are navigable but future periods are not", () => {
  assert.equal(allowed("week", "2026-12-20", now), true);
  assert.equal(allowed("week", "2026-12-21", now), false);
  assert.equal(allowed("year", "2026-12-31", now), true);
  assert.equal(allowed("year", "2027-01-01", now), false);
});
test("current week ignores future records and includes elapsed days only", () => {
  const done = new Set(["2026-12-14", "2026-12-16", "2026-12-18"]);
  assert.deepEqual(stats(done, period("week", now), now), { done: 2, total: 3, rate: 67 });
});
test("annual completion is a weighted calendar-day ratio, not mean month percentages", () => {
  const done = new Set(range("2026-01-01", "2026-01-31"));
  assert.deepEqual(stats(done, period("year", "2026-01-01"), "2026-02-01"), { done: 31, total: 32, rate: 97 });
});
test("future periods have null rate; empty historical periods are zero percent", () => {
  assert.deepEqual(stats(new Set(), period("month", "2027-01-01"), now), { done: 0, total: 0, rate: null });
  assert.deepEqual(stats(new Set(), period("month", "2026-11-01"), now), { done: 0, total: 30, rate: 0 });
});
test("history before the current year preserves day scores", () => {
  const done = new Set(range("2025-12-20", "2026-01-08"));
  const week = scoresFor(done, "2025-12-20", "2026-01-11");
  const year = scoresFor(done, "2025-12-20", "2026-12-16");
  assert.equal(week.get("2026-01-06"), year.get("2026-01-06"));
  assert.ok(year.get("2026-01-01")! > scoresFor(done, "2026-01-01", "2026-01-02").get("2026-01-01")!);
});
test("cross-year week label includes both years", () => {
  assert.equal(label("week", "2027-01-01", true), "2026.12.28 – 2027.1.3");
});
