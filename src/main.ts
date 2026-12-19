import type { NtError } from "@nexttodo/plugin";
import "./style.css";
import { calendar } from "./calendar";
import { drawAtMidnight, today } from "./date";
import { PALETTE, type Item, addItem, colorVar, live, read, removeItem, tidy, toggle, updateItem } from "./store";

const TEXT = {
  zh: {
    jump: "回到当前", add: "新建打卡项", name: "新项目，如“读书”", rename: "重命名", cancel: "取消",
    removeItem: "删除项目", removeAsk: (n: string) => `删除“${n}”？7 天内可在插件设置里恢复`,
    color: "颜色", customColor: "自定义颜色", sparse: "少", dense: "多", done: "完成",
    empty: "还没有打卡项目", emptySub: "新建一个，开始记录", badName: "名字须为 1 到 20 个字", dup: "已有同名项目",
    tooFast: "操作太快了，请稍后再试", failed: "保存失败", loadFailed: "读取失败，请重试", retry: "重试",
    goal: "目标", goalStreak: "每日连续（不设目标）", goalWeek: "每周打卡天数", goalMonth: "每月打卡天数", goalPass: "及格天数", goalGreat: "优秀天数（可不填）",
    badPass: (m: number) => `及格天数须为 1 到 ${m}`, badGreat: (p: number, m: number) => `优秀天数须大于 ${p} 且不超过 ${m}`,
    items: "切换项目", week: ["一", "二", "三", "四", "五", "六", "日"],
  },
  en: {
    jump: "Back to today", add: "New item", name: "A new item, such as “Read”", rename: "Rename", cancel: "Cancel",
    removeItem: "Delete item", removeAsk: (n: string) => `Delete “${n}”? It can be restored in settings for 7 days`,
    color: "Color", customColor: "Custom color", sparse: "Less", dense: "More", done: "Done",
    empty: "No items yet", emptySub: "Create one to start", badName: "A name takes 1 to 20 characters", dup: "An item of that name exists",
    tooFast: "Too fast, try again shortly", failed: "Couldn't save", loadFailed: "Couldn't load. Please retry.", retry: "Retry",
    goal: "Goal", goalStreak: "Daily streak (no goal)", goalWeek: "Days per week", goalMonth: "Days per month", goalPass: "Pass line", goalGreat: "Great line (optional)",
    badPass: (m: number) => `The pass line takes 1 to ${m}`, badGreat: (p: number, m: number) => `The great line must be above ${p} and at most ${m}`,
    items: "Switch item", week: ["M", "T", "W", "T", "F", "S", "S"],
  },
};
const say = () => TEXT[nt.context.language] ?? TEXT.zh;
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const el = (tag: string, cls = "", text = "") => {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
};
let active: string | null = null;
let mode: "view" | "add" | "rename" | "goal" = "view";
let open = false;
let loading = false;
let queued = false;
let loaded = false;

function oops(e: unknown) {
  nt.ui.toast((e as NtError)?.code === "too_fast" ? say().tooFast : say().failed);
  draw();
}
const run = (p: Promise<unknown>) => p.then(draw, oops);
const current = () => live().find((i) => i.id === active) ?? live()[0];

async function load() {
  if (loading) { queued = true; return; }
  loading = true;
  try {
    do { queued = false; await read(); } while (queued);
    loaded = true;
    draw();
  } catch {
    if (loaded) nt.ui.toast(say().loadFailed);
    else {
      $("#empty").hidden = false;
      $("#empty").replaceChildren(el("p", "note", say().loadFailed), btn(say().retry, "tonal", () => void load()));
    }
  } finally { loading = false; }
}

function draw() {
  if (!loaded) return;
  drawAtMidnight(draw);
  calendar.header();
  const t = say(), item = current();
  $("#weekdays").replaceChildren(...t.week.map((w) => el("span", "wd", w)));
  if (item) $(".card").style.setProperty("--c", colorVar(item.color));
  $("#empty").hidden = !!item;
  $(".cfoot").hidden = !item;
  $("#weekdays").hidden = !item;
  $("#grid").hidden = !item;
  drawPick(item);
  drawMenu(item, live());
  if (!item) {
    const wrap = el("div", "ebox"), empty = el("nt-empty", "", t.empty);
    empty.setAttribute("icon", "target");
    const sub = el("span", "", t.emptySub);
    sub.slot = "sub";
    empty.append(sub);
    wrap.append(empty, btn(t.add, "tonal", openAdd));
    $("#empty").replaceChildren(wrap);
    for (const id of ["#grid", "#pills", "#densities", "#rate"]) $(id).replaceChildren();
    $("#goal").hidden = true;
    $("#year-return").hidden = true;
    return;
  }
  const legend = el("div", "legend");
  legend.append(t.sparse, ...[0, 1, 2, 3, 4].map((n) => el("i", `sq l${n}`)), t.dense);
  $("#densities").replaceChildren(legend);
  calendar.draw(item, inksFor(item.color), t.week);
}

function drawPick(item: Item | undefined) {
  const b = $("#pick");
  b.hidden = !item;
  b.setAttribute("aria-expanded", String(open));
  if (!item) return;
  b.style.setProperty("--c", colorVar(item.color));
  b.setAttribute("aria-label", `${say().items}: ${item.name}`);
  $("#pickname").textContent = item.name;
}
const btn = (text: string, variant: string, click: () => void) => {
  const b = el("nt-button", "", text);
  b.setAttribute("variant", variant);
  b.addEventListener("click", click);
  return b;
};
const action = (text: string, click: () => void) => {
  const b = el("button", "mtext", text) as HTMLButtonElement;
  b.type = "button";
  b.setAttribute("role", "menuitem");
  b.addEventListener("click", click);
  return b;
};
const openAdd = () => { mode = "add"; open = true; draw(); };
const close = () => { mode = "view"; open = false; draw(); };
const ICONS: Record<string, string> = {
  pencil: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="M14.5 6.5l3 3"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v5M14 11v5"/>',
};
const icon = (name: string, text: string, click: () => void, danger = false) => {
  const b = el("button", danger ? "iconbtn danger" : "iconbtn") as HTMLButtonElement;
  b.type = "button";
  b.setAttribute("aria-label", text);
  b.title = text;
  b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
  b.addEventListener("click", click);
  return b;
};
function swatches(currentColor: string, pick: (c: string) => void) {
  const box = el("div", "swatches");
  box.setAttribute("role", "group");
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
  const custom = currentColor.startsWith("#");
  const resolved = getComputedStyle(document.documentElement).getPropertyValue(`--nt-${currentColor}`).trim();
  const chip = el("label", "custom");
  chip.title = say().customColor;
  chip.setAttribute("aria-pressed", String(custom));
  const input = document.createElement("input");
  input.type = "color";
  input.setAttribute("aria-label", say().customColor);
  input.value = custom ? currentColor : /^#[0-9a-f]{6}$/i.test(resolved) ? resolved : "#3b82f6";
  input.addEventListener("change", () => pick(input.value.toLowerCase()));
  chip.append(input);
  box.append(chip);
  return box;
}

function inksFor(color: string) {
  const probe = el("i", "sq");
  probe.style.cssText = "position:absolute;left:-9999px;width:0;height:0";
  probe.style.setProperty("--c", colorVar(color));
  document.body.append(probe);
  const ink = [""];
  for (let n = 1; n <= 4; n++) {
    probe.className = `sq l${n}`;
    ink[n] = inkOn(getComputedStyle(probe).backgroundColor);
  }
  probe.remove();
  return ink;
}
const channelLum = (c: number) => {
  const x = c / 255;
  return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
};
function parseRgb(css: string): [number, number, number] {
  const srgb = css.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/i);
  if (srgb) {
    const [r, g, b] = srgb.slice(1, 4).map((v) => Math.round(Number(v) * 255));
    return [r, g, b];
  }
  const hex = css.match(/^#([0-9a-f]{3,8})$/i);
  if (hex) {
    const h = hex[1], step = h.length > 4 ? 2 : 1;
    const at = (i: number) => parseInt(h.slice(i * step, i * step + step).padEnd(2, h[i * step]), 16);
    return [at(0), at(1), at(2)];
  }
  const [r, g, b] = (css.match(/[\d.]+/g) ?? ["255", "255", "255"]).slice(0, 3).map(Number);
  return [r, g, b];
}
function inkOn(css: string) {
  const [r, g, b] = parseRgb(css);
  const lum = .2126 * channelLum(r) + .7152 * channelLum(g) + .0722 * channelLum(b);
  const onLight = 1.05 / (lum + .05);
  const onDark = (lum + .05) / (.2126 * channelLum(18) + .7152 * channelLum(20) + .0722 * channelLum(26) + .05);
  return onDark >= onLight ? "#12141a" : "#ffffff";
}

/** Goal editor inside the item menu: mode, pass line, optional great line. */
function goalForm(item: Item) {
  const t = say(), g = item.goal?.mode === "frequency" ? item.goal : undefined;
  const form = el("div", "mfield goalform");
  const kind = document.createElement("select");
  kind.className = "minput";
  kind.setAttribute("aria-label", t.goal);
  for (const [v, txt] of [["streak", t.goalStreak], ["week", t.goalWeek], ["month", t.goalMonth]] as const) {
    const o = document.createElement("option");
    o.value = v; o.textContent = txt; kind.append(o);
  }
  kind.value = g ? g.period : "streak";
  const num = (label: string, v?: number) => {
    const i = document.createElement("input");
    i.type = "number"; i.inputMode = "numeric"; i.min = "1"; i.className = "minput";
    i.placeholder = label; i.setAttribute("aria-label", label);
    if (v) i.value = String(v);
    return i;
  };
  const pass = num(t.goalPass, g?.pass), great = num(t.goalGreat, g?.great);
  const nums = el("div", "goalnums");
  nums.append(pass, great);
  const sync = () => { nums.hidden = kind.value === "streak"; pass.max = great.max = kind.value === "week" ? "7" : "31"; };
  kind.addEventListener("change", sync);
  sync();
  const commit = () => {
    if (kind.value === "streak") { mode = "view"; open = false; void run(updateItem(item, { goal: undefined })); return; }
    const per = kind.value === "week" ? "week" : "month", max = per === "week" ? 7 : 31;
    const p = Number(pass.value), gr = great.value.trim() ? Number(great.value) : undefined;
    if (!Number.isInteger(p) || p < 1 || p > max) return nt.ui.toast(t.badPass(max));
    if (gr !== undefined && (!Number.isInteger(gr) || gr <= p || gr > max)) return nt.ui.toast(t.badGreat(p, max));
    mode = "view"; open = false;
    void run(updateItem(item, { goal: { mode: "frequency", period: per, pass: p, ...(gr ? { great: gr } : {}) } }));
  };
  for (const i of [pass, great]) i.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.isComposing) commit();
    if (e.key === "Escape") close();
  });
  const row = el("div", "mrow");
  row.append(btn(t.done, "tonal", commit), btn(t.cancel, "text", close));
  form.append(el("div", "mlabel", t.goal), kind, nums, row);
  return form;
}

function drawMenu(item: Item | undefined, items: Item[]) {
  const t = say(), box = $("#menu");
  box.hidden = !open;
  if (!open) { box.replaceChildren(); return; }
  if (item) box.style.setProperty("--c", colorVar(item.color));
  if ((mode === "rename" || mode === "goal") && !item) mode = "view";
  if (mode === "goal") { box.replaceChildren(goalForm(item!)); return; }
  if (mode !== "view") {
    const adding = mode === "add", field = el("div", "mfield");
    const input = document.createElement("input");
    input.className = "minput";
    input.maxLength = 20;
    input.placeholder = t.name;
    input.value = adding ? "" : item!.name;
    const commit = () => {
      const n = input.value.trim();
      if (!n || n.length > 20) return nt.ui.toast(t.badName);
      if (live().some((i) => i.name === n && (adding || i.id !== item!.id))) return nt.ui.toast(t.dup);
      mode = "view"; open = false;
      void run(adding ? addItem(n, PALETTE[live().length % PALETTE.length]) : updateItem(item!, { name: n }));
    };
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) commit();
      if (e.key === "Escape") close();
    });
    const row = el("div", "mrow");
    row.append(btn(t.done, "tonal", commit), btn(t.cancel, "text", close));
    field.append(input, row); box.replaceChildren(field);
    requestAnimationFrame(() => input.focus()); return;
  }
  const parts: HTMLElement[] = [];
  if (items.length) {
    const list = el("div", "mlist");
    for (const i of items) {
      const b = el("button", "mitem") as HTMLButtonElement;
      b.type = "button"; b.setAttribute("role", "menuitemradio"); b.setAttribute("aria-checked", String(i === item));
      const dot = el("i", "dot"); dot.style.setProperty("--c", colorVar(i.color));
      b.append(dot, el("span", "mname", i.name));
      if (i === item) b.append(el("span", "mtick", "✓"));
      b.addEventListener("click", () => { active = i.id; calendar.picked = null; close(); });
      list.append(b);
    }
    parts.push(list);
  }
  if (item) {
    parts.push(el("div", "msep"), el("div", "mlabel", t.color));
    const row = el("div", "mrow colors"), tools = el("div", "tools");
    row.append(swatches(item.color, (c) => void run(updateItem(item, { color: c }))));
    tools.append(icon("target", t.goal, () => { mode = "goal"; draw(); }), icon("pencil", t.rename, () => { mode = "rename"; draw(); }), icon("trash", t.removeItem, async () => {
      if (!(await nt.ui.confirm(t.removeAsk(item.name)))) return;
      active = null; close(); void run(removeItem(item));
    }, true));
    row.append(tools); parts.push(row);
  }
  if (calendar.anchor !== today()) {
    const jump = el("div", "mrow");
    jump.append(action(t.jump, () => { close(); calendar.now(); }));
    parts.push(el("div", "msep"), jump);
  }
  const foot = el("div", "mrow"); foot.append(action(`+ ${t.add}`, openAdd));
  parts.push(el("div", "msep"), foot); box.replaceChildren(...parts);
}

calendar.bind(() => { open = false; mode = "view"; draw(); });
$("#pick").addEventListener("click", () => { open = !open; if (!open) mode = "view"; draw(); });
$("#grid").addEventListener("click", (e) => {
  const button = (e.target as HTMLElement).closest<HTMLButtonElement>("button.day[data-date]");
  const d = button?.dataset.date, item = current();
  if (!d || !item || button?.disabled || d > today()) return;
  calendar.select(d);
  const p = toggle(item.id, d);
  draw(); p.catch(oops);
});
document.addEventListener("pointerdown", (e) => {
  if (open && !$(".lead").contains(e.target as Node)) close();
});
document.addEventListener("keydown", (e) => { if (open && e.key === "Escape") close(); });
nt.on("data", () => void load());
nt.on("context", draw);
void load().then(() => { if (loaded) void tidy(10).catch(oops); });
