import { day, monday, parse, plus, range } from "./date.ts";
import { monthDays } from "./month.ts";

export type View = "week" | "month" | "year";
export type Period = { start: string; end: string };
export const MIN_DATE = "1000-01-01";

export function validDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= MIN_DATE && day(parse(value)) === value;
}

export function period(view: View, anchor: string): Period {
  if (view === "week") {
    const start = monday(parse(anchor));
    return { start: day(start), end: day(plus(start, 6)) };
  }
  if (view === "year") return { start: `${anchor.slice(0, 4)}-01-01`, end: `${anchor.slice(0, 4)}-12-31` };
  const days = monthDays(anchor.slice(0, 7));
  return { start: days[0], end: days[days.length - 1] };
}

/** Keep the desired day separately, so Jan 31 -> Feb 28 -> Mar 31 does not drift. */
export function move(view: View, anchor: string, direction: number, desiredDay = Number(anchor.slice(8))) {
  const d = parse(anchor);
  if (view === "week") return day(plus(d, direction * 7));
  const first = new Date(d.getFullYear() + (view === "year" ? direction : 0), d.getMonth() + (view === "month" ? direction : 0), 1, 12);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0, 12).getDate();
  return day(new Date(first.getFullYear(), first.getMonth(), Math.min(desiredDay, last), 12));
}

export function allowed(view: View, anchor: string, now: string) {
  return validDate(anchor) && period(view, anchor).start <= now;
}

/** Same denominator as the existing month view: calendar days, not days since item creation. */
export function stats(done: Set<string>, bounds: Period, now: string) {
  const end = bounds.end < now ? bounds.end : now;
  const dates = range(bounds.start, end);
  const checked = dates.filter((d) => done.has(d)).length;
  return { done: checked, total: dates.length, rate: dates.length ? Math.round(checked / dates.length * 100) : null };
}

export function label(view: View, anchor: string, zh: boolean) {
  if (view === "year") return `${anchor.slice(0, 4)}${zh ? "年" : ""}`;
  if (view === "month") return parse(anchor).toLocaleDateString(zh ? "zh-CN" : "en", { year: "numeric", month: "long" });
  const p = period(view, anchor);
  const dateLabel = (s: string) => `${s.slice(0, 4)}.${Number(s.slice(5, 7))}.${Number(s.slice(8))}`;
  return `${dateLabel(p.start)} – ${p.start.slice(0, 4) === p.end.slice(0, 4) ? `${Number(p.end.slice(5, 7))}.${Number(p.end.slice(8))}` : dateLabel(p.end)}`;
}
