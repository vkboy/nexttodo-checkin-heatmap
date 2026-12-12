import type { NtError } from "@nexttodo/plugin";
import "./style.css";
import { day, drawAtMidnight, parse, plus, today } from "./date";
import { level, scoresFor, streakAt } from "./intensity";
import { addMonths, isThisMonth, monthDays, monthLabel, monthOf, monthStats, monthWeeks } from "./month";
import { PALETTE, type Item, addItem, colorVar, doneOf, live, read, removeItem, tidy, toggle, updateItem } from "./store";

const TEXT = {
  zh: {
    thisMonth: "本月", jump: "回到本月", add: "新建打卡项", name: "新项目，如“读书”",
    removeItem: "删除项目", rename: "重命名", cancel: "取消", removeAsk: (n: string) => `删除“${n}”？7 天内可在插件设置里恢复`,
    color: "颜色", customColor: "自定义颜色", sparse: "少", dense: "多",
    monthDone: (n: number) => `已打卡 ${n} 天`, rate: (m: number, p: number) => `${m}月打卡完成率 ${p}%`,
    checkedOn: "已打卡", streakOf: (n: number) => `连续 ${n} 天`, notOn: "未打卡",
    undo: "取消打卡", checkIn: "打卡", done: "完成",
    empty: "还没有打卡项目", emptySub: "新建一个，开始记录",
    badName: "名字须为 1 到 20 个字", dup: "已有同名项目",
    tooFast: "操作太快了，请稍后再试", failed: "保存失败",
    items: "切换项目", week: ["一", "二", "三", "四", "五", "六", "日"],
  },
  en: {
    thisMonth: "This month", jump: "Back to this month", add: "New item", name: "A new item, such as “Read”",
    removeItem: "Delete item", rename: "Rename", cancel: "Cancel", removeAsk: (n: string) => `Delete “${n}”? It can be restored in settings for 7 days`,
    color: "Color", customColor: "Custom color", sparse: "Less", dense: "More",
    monthDone: (n: number) => `${n} day${n === 1 ? "" : "s"} checked in`, rate: (_m: number, p: number) => `Completion ${p}%`,
    checkedOn: "Checked in", streakOf: (n: number) => `${n} day${n === 1 ? "" : "s"} in a row`, notOn: "Not checked in",
    undo: "Undo check-in", checkIn: "Check in", done: "Done",
    empty: "No items yet", emptySub: "Create one to start",
    badName: "A name takes 1 to 20 characters", dup: "An item of that name exists",
    tooFast: "Too fast, try again shortly", failed: "Couldn't save",
    items: "Switch item", week: ["M", "T", "W", "T", "F", "S", "S"],
  },
};
const say = () => TEXT[nt.context.language] ?? TEXT.zh;

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const el = (tag: string, cls = "", text = "") => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const prev = (d: string) => day(plus(parse(d), -1));
const created = (i: Item) => day(new Date(i.createdAt));
const zh = () => nt.context.language === "zh";

let shown = monthOf(new Date());
let active: string | null = null;
let picked: string | null = null;
let mode: "view" | "add" | "rename" = "view";
let open = false;

function oops(e: unknown) {
  const t = say();
  nt.ui.toast((e as NtError)?.code === "too_fast" ? t.tooFast : t.failed);
  void draw();
}
const run = (p: Promise<unknown>) => p.then(draw, oops);

function current() {
  const items = live();
  if (!items.length) return undefined;
  return items.find((i) => i.id === active) ?? items[0];
}

async function load() {
  await read();
  await draw();
}

async function draw() {
  const t = say();
  drawAtMidnight(() => void draw());
  const month = $("#month");
  month.textContent = monthLabel(shown, zh());
  // While looking at another month the label doubles as a way back to today's.
  const away = !isThisMonth(shown);
  month.classList.toggle("back", away);
  month.setAttribute("aria-disabled", String(!away));
  month.setAttribute("aria-label", away ? `${month.textContent} · ${t.jump}` : String(month.textContent));
  $("#back").setAttribute("aria-label", monthLabel(addMonths(shown, -1), zh()));
  $("#fwd").setAttribute("aria-label", monthLabel(addMonths(shown, 1), zh()));
  $("#fwd").toggleAttribute("disabled", shown >= monthOf(new Date()));
  $("#weekdays").replaceChildren(...t.week.map((n) => el("span", "wd", n)));

  const items = live();
  const item = current();
  const card = $(".card");
  if (item) card.style.setProperty("--c", colorVar(item.color));
  $("#empty").toggleAttribute("hidden", !!item);
  $(".cfoot").toggleAttribute("hidden", !item);
  $("#weekdays").toggleAttribute("hidden", !item);
  $("#grid").toggleAttribute("hidden", !item);

  drawPick(item);
  drawMenu(item, items);
  if (!item) {
    drawEmpty();
    $("#densities").replaceChildren();
    $("#grid").replaceChildren();
    $("#pills").replaceChildren();
    $("#rate").textContent = "";
    return;
  }
  drawDensities(item);
  drawCalendar(item);
  drawStats(item);
}

/** Nothing to show yet: one card, one action. */
function drawEmpty() {
  const t = say();
  const box = $("#empty");
  const wrap = el("div", "ebox");
  const empty = el("nt-empty", "", t.empty);
  empty.setAttribute("icon", "target");
  const sub = el("span", "", t.emptySub);
  sub.slot = "sub";
  empty.append(sub);
  wrap.append(empty, btn(t.add, "tonal", () => openAdd()));
  box.replaceChildren(wrap);
}

/** The pill in the top-left corner: which item the calendar belongs to. */
function drawPick(item: Item | undefined) {
  const b = $("#pick");
  b.hidden = !item;
  b.setAttribute("aria-expanded", String(open));
  if (!item) return;
  b.style.setProperty("--c", colorVar(item.color));
  b.setAttribute("aria-label", say().items);
  $("#pickname").textContent = item.name;
}

const btn = (text: string, variant: string, onClick: () => void) => {
  const b = el("nt-button", "", text);
  b.setAttribute("variant", variant);
  b.addEventListener("click", onClick);
  return b;
};

const action = (text: string, onClick: () => void, danger = false) => {
  const b = el("button", danger ? "mtext danger" : "mtext", text) as HTMLButtonElement;
  b.type = "button";
  b.setAttribute("role", "menuitem");
  b.addEventListener("click", onClick);
  return b;
};

const openAdd = () => {
  mode = "add";
  open = true;
  void draw();
};
const close = () => {
  if (mode !== "view") mode = "view";
  open = false;
  void draw();
};

/** A small icon button; the glyphs are inline SVG so they never depend on the host's icon set. */
const ICONS: Record<string, string> = {
  pencil: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="M14.5 6.5l3 3"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v5M14 11v5"/>',
};
const icon = (name: string, label: string, onClick: () => void, danger = false) => {
  const b = el("button", danger ? "iconbtn danger" : "iconbtn") as HTMLButtonElement;
  b.type = "button";
  b.setAttribute("aria-label", label);
  b.title = label;
  b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  b.addEventListener("click", onClick);
  return b;
};

function swatches(currentColor: string, pick: (c: string) => void) {
  const box = el("div", "swatches");
  box.setAttribute("role", "radiogroup");
  box.setAttribute("aria-label", say().color);
  for (const c of PALETTE) {
    const b = el("button", "swatch") as HTMLButtonElement;
    b.type = "button";
    b.style.setProperty("--c", colorVar(c));
    b.setAttribute("aria-label", c);
    b.setAttribute("aria-pressed", String(c === currentColor));
    b.addEventListener("click", () => pick(c));
    box.append(b);
  }
  // Any color: a round chip that opens the system picker, so it reads as one of the swatches.
  const custom = currentColor.startsWith("#");
  const resolved = getComputedStyle(document.documentElement).getPropertyValue(`--nt-${currentColor}`).trim();
  const chip = el("label", "custom");
  chip.setAttribute("aria-label", say().customColor);
  chip.setAttribute("aria-pressed", String(custom));
  chip.title = say().customColor;
  const input = document.createElement("input");
  input.type = "color";
  input.value = custom ? currentColor : /^#[0-9a-f]{6}$/i.test(resolved) ? resolved : "#3b82f6";
  input.addEventListener("change", () => pick(input.value.toLowerCase()));
  chip.append(input);
  box.append(chip);
  return box;
}

/** Sparse to dense, in the item's own color. */
function drawDensities(item: Item) {
  const t = say();
  const box = el("div", "legend");
  box.style.setProperty("--c", colorVar(item.color));
  box.append(t.sparse, ...[0, 1, 2, 3, 4].map((n) => el("i", `sq l${n}`)), t.dense);
  $("#densities").replaceChildren(box);
}

/**
 * Fills are the item's color mixed into the surface, so how dark they come out depends on the
 * theme and on the color itself. Read the four fills back and give each one the ink that wins on it,
 * otherwise a pale color under dark mode leaves near-white digits on near-white cells.
 */
function inksFor(color: string): string[] {
  const probe = el("i", "sq");
  probe.style.cssText = "position:absolute;left:-9999px;width:0;height:0";
  probe.style.setProperty("--c", colorVar(color));
  document.body.append(probe);
  const ink = [""];
  for (let n = 1; n <= 4; n++) {
    probe.className = `sq l${n}`;
    const bg = getComputedStyle(probe).backgroundColor;
    ink[n] = inkOn(bg);
  }
  probe.remove();
  return ink;
}

const channelLum = (c: number) => {
  const x = c / 255;
  return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
};

// A mixed fill comes back in whatever syntax the browser prefers — `rgb(…)` or `color(srgb 0.43 …)`
// with 0–1 channels — and canvas will not take the latter, so parse both shapes here.
function parseRgb(css: string): [number, number, number] {
  const srgb = css.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/i);
  if (srgb) {
    const [r, g, b] = srgb.slice(1, 4).map((v) => Math.round(Number(v) * 255));
    return [r, g, b];
  }
  const hex = css.match(/^#([0-9a-f]{3,8})$/i);
  if (hex) {
    const h = hex[1];
    const step = h.length > 4 ? 2 : 1;
    const at = (i: number) => parseInt(h.slice(i * step, i * step + step).padEnd(2, h[i * step]), 16);
    return [at(0), at(1), at(2)];
  }
  const [r, g, b] = (css.match(/[\d.]+/g) ?? ["255", "255", "255"]).slice(0, 3).map(Number);
  return [r, g, b];
}

function inkOn(css: string): string {
  const [r, g, b] = parseRgb(css);
  const lum = 0.2126 * channelLum(r) + 0.7152 * channelLum(g) + 0.0722 * channelLum(b);
  const onLight = 1.05 / (lum + 0.05);
  const onDark = (lum + 0.05) / (0.2126 * channelLum(18) + 0.7152 * channelLum(20) + 0.0722 * channelLum(26) + 0.05);
  return onDark >= onLight ? "#12141a" : "#ffffff";
}

function drawCalendar(item: Item) {
  const now = today();
  const done = doneOf(item.id);
  const scores = scoresOf(item, shown);
  const ink = inksFor(item.color);
  const grid = $("#grid");
  grid.replaceChildren(
    ...monthWeeks(shown).flatMap((week) =>
      week.map((d) => {
        const own = d.startsWith(shown);
        const cell = el("button", "day") as HTMLButtonElement;
        cell.dataset.date = d;
        if (!own) cell.classList.add("out");
        const on = done.has(d);
        const lv = on ? level(scores.get(d) ?? 0) : 0;
        if (own) cell.classList.add(`l${lv}`);
        if (lv) cell.style.color = ink[lv];
        if (d === now) cell.classList.add("today");
        if (d === picked) cell.classList.add("picked");
        cell.textContent = own ? String(Number(d.slice(8))) : "";
        cell.disabled = !own;
        return cell;
      }),
    ),
  );
}

function drawStats(item: Item) {
  const t = say();
  const done = doneOf(item.id);
  const now = today();
  const s = monthStats(done, shown, created(item), now);
  // The run still counts while today is not checked in yet.
  const streak = streakAt(done, done.has(now) ? now : prev(now), prev);
  const pill = (icon: string, text: string) => {
    const b = el("span", "pill");
    b.append(el("span", "picon", icon), text);
    return b;
  };
  $("#pills").replaceChildren(pill("✓", t.monthDone(s.done)), pill("🔥", t.streakOf(streak)));
  $("#rate").textContent = t.rate(Number(shown.slice(5)), s.total ? Math.round((s.done / s.total) * 100) : 0);
}

/**
 * Everything that is not a check-in lives in the top-left menu:
 * switch item, recolor, rename, delete, create.
 */
function drawMenu(item: Item | undefined, items: Item[]) {
  const t = say();
  const box = $("#menu");
  box.hidden = !open;
  if (!open) return void box.replaceChildren();
  if (item) box.style.setProperty("--c", colorVar(item.color));

  // Naming: the menu turns into one field, so the whole page stays a calendar.
  if (mode !== "view") {
    const adding = mode === "add";
    const field = el("div", "mfield");
    const input = document.createElement("input");
    input.className = "minput";
    input.maxLength = 20;
    input.placeholder = t.name;
    input.value = adding ? "" : item!.name;
    const commit = () => {
      const n = input.value.trim();
      if (!n) return nt.ui.toast(t.badName);
      if (live().some((i) => i.name === n && (adding || i !== item))) return nt.ui.toast(t.dup);
      mode = "view";
      open = false;
      void run(adding ? addItem(n, PALETTE[live().length % PALETTE.length]) : updateItem(item!, { name: n }));
    };
    input.addEventListener("keydown", (e) => {
      const k = e as KeyboardEvent;
      if (k.key === "Enter" && !k.isComposing) commit();
      if (k.key === "Escape") close();
    });
    const row = el("div", "mrow");
    row.append(btn(t.done, "tonal", commit), btn(t.cancel, "text", close));
    field.append(input, row);
    box.replaceChildren(field);
    requestAnimationFrame(() => input.focus());
    return;
  }

  const parts: HTMLElement[] = [];
  if (items.length) {
    const list = el("div", "mlist");
    for (const i of items) {
      const b = el("button", "mitem") as HTMLButtonElement;
      b.type = "button";
      b.setAttribute("role", "menuitemradio");
      b.setAttribute("aria-checked", String(i === item));
      const dot = el("i", "dot");
      dot.style.setProperty("--c", colorVar(i.color));
      b.append(dot, el("span", "mname", i.name));
      if (i === item) b.append(el("span", "mtick", "✓"));
      b.addEventListener("click", () => {
        active = i.id;
        picked = null;
        close();
      });
      list.append(b);
    }
    parts.push(list);
  }
  if (item) {
    parts.push(el("div", "msep"), el("div", "mlabel", t.color));
    const row = el("div", "mrow colors");
    row.append(swatches(item.color, (c) => void run(updateItem(item, { color: c }))));
    const tools = el("div", "tools");
    tools.append(
      icon("pencil", t.rename, () => {
        mode = "rename";
        void draw();
      }),
      icon("trash", t.removeItem, async () => {
        if (!(await nt.ui.confirm(t.removeAsk(item.name)))) return;
        active = null;
        close();
        void run(removeItem(item));
      }, true),
    );
    row.append(tools);
    parts.push(row);
  }
  if (!isThisMonth(shown)) {
    const jump = el("div", "mrow");
    jump.append(action(`↩  ${t.jump}`, () => {
      close();
      backToNow();
    }));
    parts.push(el("div", "msep"), jump);
  }
  const foot = el("div", "mrow");
  foot.append(action(`+  ${t.add}`, openAdd));
  parts.push(el("div", "msep"), foot);
  box.replaceChildren(...parts);
}

function scoresOf(item: Item, month: string) {
  const days = monthDays(month);
  const done = doneOf(item.id);
  const from = [days[0], created(item), ...done].sort()[0];
  return scoresFor(done, from, days[days.length - 1]);
}

$("#pick").addEventListener("click", () => {
  open = !open;
  if (!open) mode = "view";
  void draw();
});
$("#back").addEventListener("click", () => {
  shown = addMonths(shown, -1);
  picked = null;
  void draw();
});
$("#fwd").addEventListener("click", () => {
  if (shown >= monthOf(new Date())) return;
  shown = addMonths(shown, 1);
  picked = null;
  void draw();
});
const backToNow = () => {
  shown = monthOf(new Date());
  picked = null;
  void draw();
};
$("#month").addEventListener("click", () => {
  if (!isThisMonth(shown)) backToNow();
});
$("#grid").addEventListener("click", (e) => {
  const target = (e.target as HTMLElement).closest<HTMLElement>(".day");
  const d = target?.dataset.date;
  if (!d) return;
  picked = d;
  const item = current();
  const recent = item && d <= today();
  if (!item || !recent) return void draw();
  // One check-in per item per day: a tap checks in, a second tap takes it back.
  const p = toggle(item.id, d);
  void draw();
  p.catch(oops);
});

// A menu that never traps: any click outside it, or Escape, puts it away.
document.addEventListener("pointerdown", (e) => {
  if (!open) return;
  const t = e.target as Node;
  if ($(".lead").contains(t)) return;
  mode = "view";
  open = false;
  void draw();
});
document.addEventListener("keydown", (e) => {
  if (open && e.key === "Escape") close();
});

nt.on("data", () => void load());
nt.on("context", () => void draw());
void load().then(() => tidy(10));
