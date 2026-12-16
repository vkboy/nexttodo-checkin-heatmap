import "./calendar.css";
import { day, parse, plus, range, today } from "./date";
import { level, scoresFor, streakAt } from "./intensity";
import { monthWeeks } from "./month";
import { allowed, label, MIN_DATE, move, period, stats, validDate, type View } from "./period";
import { doneOf, type Item } from "./store";

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const element = (tag: string, cls = "", text = "") => {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
};
const isZh = () => nt.context.language !== "en";
const words = () => isZh()
  ? { week: "周", month: "月", year: "年", jump: "跳转", date: "跳转日期", apply: "前往", now: "回到当前", invalid: "请选择不晚于今天的有效日期", checked: "已打卡", unchecked: "未打卡", future: "尚未到来", hint: "点击月份放大", back: "返回全年", current: "当前连续", days: "天", rate: "完成率" }
  : { week: "Week", month: "Month", year: "Year", jump: "Jump", date: "Jump to date", apply: "Go", now: "Back to today", invalid: "Choose a valid date no later than today", checked: "Checked in", unchecked: "Not checked in", future: "Future", hint: "Select a month to enlarge", back: "Back to year", current: "Current streak", days: "days", rate: "Completion" };

class Calendar {
  view: View = "month";
  anchor = today();
  picked: string | null = null;
  private desiredDay = Number(this.anchor.slice(8));
  private follow = true;
  private returnYear: string | null = null;
  private redraw = () => {};
  private cachedKey = "";
  private cachedScores = new Map<string, number>();

  bind(redraw: () => void) {
    this.redraw = redraw;
    const toolbar = element("div", "view-toolbar");
    const segmented = element("nt-segmented");
    segmented.id = "calendar-view";
    for (const v of ["week", "month", "year"] as View[]) {
      const option = document.createElement("option");
      option.value = v;
      option.textContent = words()[v];
      segmented.append(option);
    }
    segmented.addEventListener("change", (event) => {
      const value = (event as CustomEvent).detail?.value ?? (segmented as HTMLElement & { value?: string }).value ?? segmented.getAttribute("value");
      if (value === "week" || value === "month" || value === "year") this.switchView(value);
    });
    const jump = document.createElement("details");
    jump.id = "date-jump";
    jump.className = "date-jump";
    const summary = element("summary");
    summary.id = "jump-label";
    const panel = element("div", "jump-panel");
    const input = document.createElement("input");
    input.type = "date";
    input.id = "jump-input";
    input.min = MIN_DATE;
    const apply = document.createElement("button");
    apply.type = "button";
    apply.id = "jump-apply";
    const commit = () => {
      if (!validDate(input.value) || input.value > today()) return void nt.ui.toast(words().invalid);
      this.anchor = input.value;
      this.desiredDay = Number(input.value.slice(8));
      this.picked = input.value;
      this.follow = false;
      this.returnYear = null;
      jump.open = false;
      this.redraw();
    };
    apply.addEventListener("click", commit);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); commit(); }
      if (e.key === "Escape") { jump.open = false; summary.focus(); }
    });
    panel.append(input, apply);
    jump.append(summary, panel);
    toolbar.append(segmented, jump);
    $("#weekdays").before(toolbar);
    const hint = element("button", "calendar-hint");
    (hint as HTMLButtonElement).type = "button";
    hint.id = "year-return";
    hint.addEventListener("click", () => {
      const origin = this.returnYear;
      this.switchView("year");
      requestAnimationFrame(() => {
        if (origin) $<HTMLButtonElement>(`[data-month="${origin}"]`)?.focus();
      });
    });
    toolbar.after(hint);
    $("#back").addEventListener("click", () => this.page(-1));
    $("#fwd").addEventListener("click", () => this.page(1));
    $("#month").addEventListener("click", () => this.now());
    document.addEventListener("pointerdown", (e) => {
      if (jump.open && !jump.contains(e.target as Node)) jump.open = false;
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) this.redraw();
    });
  }

  switchView(view: View) {
    this.view = view;
    this.returnYear = null;
    this.redraw();
  }

  private page(direction: number) {
    const target = move(this.view, this.anchor, direction, this.desiredDay);
    if (!allowed(this.view, target, today())) return;
    this.anchor = target > today() ? today() : target;
    this.picked = null;
    this.follow = false;
    this.returnYear = null;
    this.redraw();
  }

  now() {
    this.anchor = today();
    this.desiredDay = Number(this.anchor.slice(8));
    this.picked = null;
    this.follow = true;
    this.returnYear = null;
    this.redraw();
  }

  select(date: string) {
    this.anchor = date;
    this.desiredDay = Number(date.slice(8));
    this.picked = date;
    this.follow = false;
  }

  header() {
    if (this.follow) this.anchor = today();
    const t = words();
    const mode = $("#calendar-view");
    mode.setAttribute("value", this.view);
    (mode as HTMLElement & { value: string }).value = this.view;
    mode.setAttribute("aria-label", isZh() ? "日历视图" : "Calendar view");
    for (const option of mode.querySelectorAll("option")) option.textContent = t[option.value as View];
    $("#jump-label").textContent = t.jump;
    const input = $<HTMLInputElement>("#jump-input");
    input.max = today();
    input.setAttribute("aria-label", t.date);
    if (document.activeElement !== input) input.value = this.anchor;
    $("#jump-apply").textContent = t.apply;
    const title = $("#month");
    title.textContent = label(this.view, this.anchor, isZh());
    title.setAttribute("aria-label", `${title.textContent} · ${t.now}`);
    title.removeAttribute("aria-disabled");
    title.classList.toggle("back", period(this.view, this.anchor).start !== period(this.view, today()).start);
    for (const [id, step] of [["#back", -1], ["#fwd", 1]] as const) {
      const target = move(this.view, this.anchor, step, this.desiredDay);
      $(id).toggleAttribute("disabled", !allowed(this.view, target, today()));
      $(id).setAttribute("aria-label", label(this.view, target, isZh()));
    }
    $(".card").dataset.view = this.view;
    $("main").classList.toggle("year-mode", this.view === "year");
    const hint = $("#year-return");
    hint.hidden = !this.returnYear && this.view !== "year";
    hint.textContent = this.view === "year" ? t.hint : `‹ ${t.back}`;
    (hint as HTMLButtonElement).disabled = this.view === "year";
  }

  draw(item: Item, inks: string[], weekdays: string[]) {
    const done = doneOf(item.id);
    const bounds = period(this.view, this.anchor);
    const now = today();
    const sorted = [...done].filter(validDate).sort();
    const from = sorted[0] && sorted[0] < bounds.start ? sorted[0] : bounds.start;
    const to = bounds.end < now ? bounds.end : now;
    const cacheKey = `${from}|${to}|${sorted.join(",")}`;
    if (cacheKey !== this.cachedKey) {
      this.cachedScores = scoresFor(done, from, to);
      this.cachedKey = cacheKey;
    }
    const scores = this.cachedScores;
    const t = words();
    const makeCell = (date: string, own: boolean, mini = false) => {
      const cell = element(mini ? "span" : "button", "day");
      if (!own) {
        cell.classList.add("out");
        if (!mini) (cell as HTMLButtonElement).disabled = true;
        else cell.setAttribute("aria-hidden", "true");
        return cell;
      }
      const future = date > now;
      const on = !future && done.has(date);
      const lv = on ? level(scores.get(date) ?? 0) : 0;
      cell.classList.add(`l${lv}`);
      if (future) cell.classList.add("future");
      if (lv) cell.style.color = inks[lv];
      if (date === now) cell.classList.add("today");
      if (!mini && date === this.picked) cell.classList.add("picked");
      cell.textContent = String(Number(date.slice(8)));
      cell.title = `${date} · ${future ? t.future : on ? t.checked : t.unchecked}`;
      if (!mini) {
        const b = cell as HTMLButtonElement;
        b.type = "button";
        b.dataset.date = date;
        b.disabled = future;
        b.setAttribute("aria-label", b.title);
        b.setAttribute("aria-pressed", String(on));
        if (date === now) b.setAttribute("aria-current", "date");
        if (this.view === "week") {
          const sub = element("small", "week-status", future ? "—" : on ? "✓" : "·");
          sub.setAttribute("aria-hidden", "true");
          b.append(sub);
        }
      }
      return cell;
    };
    const grid = $("#grid");
    const focusedDate = (document.activeElement as HTMLElement | null)?.dataset.date;
    const focusedMonth = (document.activeElement as HTMLElement | null)?.dataset.month;
    $("#weekdays").hidden = this.view === "year";
    grid.classList.toggle("year-grid", this.view === "year");
    grid.classList.toggle("week-grid", this.view === "week");
    if (this.view === "year") {
      const tiles: HTMLElement[] = [];
      for (let m = 1; m <= 12; m++) {
        const month = `${this.anchor.slice(0, 4)}-${String(m).padStart(2, "0")}`;
        const first = `${month}-01`;
        const s = stats(done, period("month", first), now);
        const tile = element("button", "month-tile") as HTMLButtonElement;
        tile.type = "button";
        tile.dataset.month = month;
        tile.classList.toggle("current-month", month === now.slice(0, 7));
        tile.disabled = first > now;
        const name = isZh() ? `${String(m).padStart(2, "0")}月` : parse(first).toLocaleDateString("en", { month: "short" });
        tile.setAttribute("aria-label", `${month} · ${s.done} ${t.days} · ${isZh() ? "打开月历" : "Open month"}`);
        const head = element("span", "mini-head");
        head.append(element("span", "", name), element("small", "", month === now.slice(0, 7) ? (isZh() ? "本月" : "Now") : s.rate === null ? "—" : `${s.rate}%`));
        const week = element("span", "mini-week");
        week.append(...weekdays.map((w) => element("span", "", w)));
        const cells = element("span", "mini-days");
        cells.setAttribute("aria-hidden", "true");
        const dates = monthWeeks(month).flat();
        cells.append(...dates.map((d) => makeCell(d, d.startsWith(month), true)));
        while (cells.children.length < 42) cells.append(makeCell("", false, true));
        const bar = element("span", "mini-bar");
        bar.setAttribute("aria-hidden", "true");
        const fill = element("i");
        fill.style.width = `${s.rate ?? 0}%`;
        bar.append(fill);
        tile.append(head, bar, week, cells);
        tile.addEventListener("click", () => {
          this.anchor = this.anchor.startsWith(month) ? this.anchor : first;
          this.desiredDay = Number(this.anchor.slice(8));
          this.follow = false;
          this.view = "month";
          this.picked = null;
          this.returnYear = month;
          this.redraw();
          requestAnimationFrame(() => $("#year-return").focus());
        });
        tiles.push(tile);
      }
      grid.replaceChildren(...tiles);
    } else {
      const dates = this.view === "week" ? range(bounds.start, bounds.end) : monthWeeks(this.anchor.slice(0, 7)).flat();
      grid.replaceChildren(...dates.map((d) => makeCell(d, this.view === "week" || d.startsWith(this.anchor.slice(0, 7)))));
    }
    if (focusedDate) grid.querySelector<HTMLButtonElement>(`button[data-date="${focusedDate}"]`)?.focus({ preventScroll: true });
    if (focusedMonth) grid.querySelector<HTMLButtonElement>(`button[data-month="${focusedMonth}"]`)?.focus({ preventScroll: true });
    const s = stats(done, bounds, now);
    const streak = streakAt(done, done.has(now) ? now : day(plus(parse(now), -1)), (d) => day(plus(parse(d), -1)));
    const scope = isZh() ? { week: "本周", month: "本月", year: "本年" }[this.view] : { week: "Week", month: "Month", year: "Year" }[this.view];
    $("#pills").replaceChildren(element("span", "pill", `${scope} ${s.done} ${t.days}`), element("span", "pill", `${t.current} ${streak} ${t.days}`));
    const completion = `${t.rate} ${s.rate === null ? "—" : `${s.rate}%`}`;
    $("#rate").textContent = this.view === "year" ? `${s.done} ${t.days} · ${completion}` : completion;
  }
}
export const calendar = new Calendar();
