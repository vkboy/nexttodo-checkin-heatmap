import type { NtError } from "@nexttodo/plugin";
import "./style.css";
import { day, drawAtMidnight, monday, parse, plus, today } from "./date";
import { EDIT_DAYS, level, scoresFor, streakAt } from "./intensity";
import { PALETTE, type Item, addItem, colorVar, doneOf, read, removeItem, saveView, live, selectedItems, state, tidy, toggle, updateItem } from "./store";

const TEXT = {
  zh: {
    title: "打卡", edit: "编辑", done: "完成", add: "添加", name: "新项目，如“读书”",
    split: "分项", merged: "合并", all: "全部",
    streak: (n: number) => `已连续 ${n} 天`, notYet: "今天还没打卡",
    empty: "还没有打卡项目", emptySub: "在下方添加一个项目", noneShown: "没有选中要显示的项目",
    remove: "删除", removeAsk: (n: string) => `删除“${n}”？7 天内可在插件设置里恢复`,
    badName: "名字须为 1 到 20 个字", dup: "已有同名项目",
    less: "少", more: "多", checked: "已打卡", unchecked: "未打卡", notCreated: "项目尚未创建",
    checkIn: "补打卡", undo: "取消打卡", readOnly: `只能修改近 ${EDIT_DAYS} 天`, future: "还没到这一天",
    level: (n: number) => `强度 ${n}/4`,
    tooFast: "操作太快了，请稍后再试", failed: "保存失败", color: "颜色",
  },
  en: {
    title: "Check-in", edit: "Edit", done: "Done", add: "Add", name: "A new item, such as “Read”",
    split: "Separate", merged: "Combined", all: "All",
    streak: (n: number) => (n === 1 ? "1 day in a row" : `${n} days in a row`), notYet: "Not checked in today",
    empty: "No items yet", emptySub: "Add one below", noneShown: "No items selected to show",
    remove: "Delete", removeAsk: (n: string) => `Delete “${n}”? It can be restored in the plugin's settings for 7 days`,
    badName: "A name takes 1 to 20 characters", dup: "An item of that name exists",
    less: "Less", more: "More", checked: "Checked in", unchecked: "Not checked in", notCreated: "Not created yet",
    checkIn: "Check in", undo: "Take back", readOnly: `Only the last ${EDIT_DAYS} days can be changed`, future: "Not yet",
    level: (n: number) => `Level ${n}/4`,
    tooFast: "Too fast, try again shortly", failed: "Couldn't save", color: "Color",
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

let editing = false;
let newColor = PALETTE[0];
let picked: string | null = null;
const scrolls = new Map<string, number>();

function oops(e: unknown) {
  const t = say();
  nt.ui.toast((e as NtError)?.code === "too_fast" ? t.tooFast : t.failed);
  void draw();
}
const run = (p: Promise<unknown>) => p.then(draw, oops);

async function load() {
  await read();
  await draw();
}

async function draw() {
  const t = say();
  $("#title").textContent = t.title;
  const edit = $("#edit");
  edit.textContent = editing ? t.done : t.edit;
  edit.hidden = !live().length;
  const mode = $("#mode");
  mode.replaceChildren(new Option(t.split, "split"), new Option(t.merged, "merged"));
  mode.setAttribute("value", state.view.mode);
  mode.hidden = live().length < 2;
  drawAtMidnight(draw);
  drawAdd();

  if (!live().length) {
    const empty = el("nt-empty", "", t.empty);
    empty.setAttribute("icon", "target");
    const sub = el("span", "", t.emptySub);
    sub.slot = "sub";
    empty.append(sub);
    $("#today").replaceChildren(empty);
    $("#filters").replaceChildren();
    $("#heat").replaceChildren();
    $("#detail").hidden = true;
    return;
  }
  drawFilters();
  drawToday();
  drawHeat();
  await drawDetail();
}

function dot(item: Item) {
  const d = el("span", "dot");
  d.style.background = colorVar(item.color);
  return d;
}

function swatches(current: string, pick: (c: string) => void) {
  const box = el("div", "swatches");
  box.setAttribute("role", "radiogroup");
  box.setAttribute("aria-label", say().color);
  for (const c of PALETTE) {
    const b = el("button", "swatch");
    b.style.setProperty("--c", colorVar(c));
    b.setAttribute("aria-label", c);
    b.setAttribute("aria-pressed", String(c === current));
    b.addEventListener("click", () => pick(c));
    box.append(b);
  }
  return box;
}

function drawFilters() {
  const t = say();
  const sel = state.view.selected;
  const chip = (label: string, on: boolean, click: () => void, item?: Item) => {
    const b = el("button", "chip");
    if (item) b.append(dot(item));
    b.append(label);
    b.setAttribute("aria-pressed", String(on));
    b.addEventListener("click", click);
    return b;
  };
  const set = (s: string[] | null) => {
    state.view.selected = s && s.length === live().length && live().every((i) => s.includes(i.id)) ? null : s;
    void run(saveView());
  };
  $("#filters").replaceChildren(
    chip(t.all, sel === null, () => set(null)),
    ...live().map((item) => {
      const on = sel !== null && sel.includes(item.id);
      return chip(item.name, on, () => {
        const cur = sel ?? [];
        set(sel === null ? [item.id] : on ? cur.filter((x) => x !== item.id) : [...cur, item.id]);
      }, item);
    }),
  );
}

function drawToday() {
  const t = say();
  const now = today();
  $("#today").replaceChildren(
    ...live().map((item) => {
      const row = el("nt-row");
      if (editing) {
        const input = document.createElement("input");
        input.value = item.name;
        input.maxLength = 20;
        input.className = "rename";
        input.addEventListener("change", () => {
          const name = input.value.trim();
          if (!name) {
            input.value = item.name;
            return nt.ui.toast(t.badName);
          }
          if (name !== item.name) {
            if (live().some((i) => i !== item && i.name === name)) nt.ui.toast(t.dup);
            void run(updateItem(item, { name }));
          }
        });
        const sw = swatches(item.color, (color) => void run(updateItem(item, { color })));
        sw.slot = "sub";
        const remove = el("nt-button", "", t.remove);
        remove.slot = "end";
        remove.setAttribute("variant", "danger");
        remove.addEventListener("click", async () => {
          if (!(await nt.ui.confirm(t.removeAsk(item.name)))) return;
          if (live().length === 1) editing = false;
          if (state.view.selected) state.view.selected = state.view.selected.filter((x) => x !== item.id);
          void run(removeItem(item));
        });
        row.append(dot(item), input, sw, remove);
        return row;
      }
      const done = doneOf(item.id);
      const s = streakAt(done, done.has(now) ? now : prev(now), prev);
      const sub = el("span", "", done.has(now) ? t.streak(s) : s ? `${t.notYet} · ${t.streak(s)}` : t.notYet);
      sub.slot = "sub";
      const sw = el("nt-switch");
      sw.slot = "end";
      sw.toggleAttribute("checked", done.has(now));
      sw.setAttribute("aria-label", item.name);
      sw.addEventListener("change", () => {
        const p = toggle(item.id, now);
        void draw();
        p.catch(oops);
      });
      row.append(dot(item), item.name, sub, sw);
      return row;
    }),
  );
}

/** One heatmap: 53 weeks, a column a week from Monday, up to today. */
function block(key: string, title: HTMLElement, color: string, lvl: (d: string) => number, na: (d: string) => boolean) {
  const t = say();
  const now = today();
  const start = day(plus(monday(new Date()), -52 * 7));
  const box = el("div", "block");
  const head = el("div", "label");
  const legend = el("span", "legend");
  legend.append(t.less, ...[0, 1, 2, 3, 4].map((n) => el("i", `cell l${n}`)), t.more);
  legend.style.setProperty("--c", color);
  head.append(title, legend);
  const scroll = el("div", "scroll");
  const grid = el("div", "grid");
  grid.style.setProperty("--c", color);
  for (let d = parse(start); day(d) <= now; d = plus(d, 1)) {
    const k = day(d);
    const c = el("i", `cell ${na(k) ? "na" : `l${lvl(k)}`}`);
    c.dataset.date = k;
    if (k === now) c.classList.add("today");
    if (k === picked) c.classList.add("picked");
    grid.append(c);
  }
  grid.addEventListener("click", (e) => {
    const d = (e.target as HTMLElement).dataset?.date;
    if (!d) return;
    picked = picked === d ? null : d;
    void draw();
  });
  scroll.addEventListener("scroll", () => scrolls.set(key, scroll.scrollLeft));
  scroll.append(grid);
  box.append(head, scroll);
  requestAnimationFrame(() => (scroll.scrollLeft = scrolls.get(key) ?? scroll.scrollWidth));
  return box;
}

function scoresOf(item: Item) {
  const done = doneOf(item.id);
  const start = day(plus(monday(new Date()), -52 * 7));
  const from = [start, created(item), ...done].sort()[0];
  return scoresFor(done, from, today());
}

function drawHeat() {
  const t = say();
  const items = selectedItems();
  const host = $("#heat");
  if (!items.length) {
    const empty = el("nt-empty", "", t.noneShown);
    empty.setAttribute("icon", "filter");
    return host.replaceChildren(empty);
  }
  if (state.view.mode === "split" || items.length === 1) {
    host.replaceChildren(
      ...items.map((item) => {
        const sc = scoresOf(item);
        const done = doneOf(item.id);
        const title = el("span", "name");
        title.append(dot(item), item.name);
        return block(item.id, title, colorVar(item.color), (d) => level(sc.get(d) ?? 0), (d) => d < created(item) && !done.has(d));
      }),
    );
  } else {
    const all = items.map(scoresOf);
    const first = items.map(created).sort()[0];
    const title = el("span", "name", items.map((i) => i.name).join(" · "));
    host.replaceChildren(
      block("merged", title, "var(--nt-primary)", (d) => level(all.reduce((a, m) => a + (m.get(d) ?? 0), 0) / all.length), (d) => d < first),
    );
  }
}

async function drawDetail() {
  const t = say();
  const box = $("#detail");
  const items = selectedItems();
  if (!picked || !items.length) {
    box.hidden = true;
    return;
  }
  const d = picked;
  const now = today();
  const earliest = day(plus(new Date(), -(EDIT_DAYS - 1)));
  const head = el("nt-row", "", await nt.format.date(d));
  const rows = items.map((item) => {
    const done = doneOf(item.id);
    const row = el("nt-row");
    const on = done.has(d);
    const lv = level(scoresOf(item).get(d) ?? 0);
    const sub = el("span", "", d < created(item) && !on ? t.notCreated : on ? `${t.checked} · ${t.streak(streakAt(done, d, prev))} · ${t.level(lv)}` : t.unchecked);
    sub.slot = "sub";
    row.append(dot(item), item.name, sub);
    const editable = d <= now && d >= earliest && (d >= created(item) || on);
    if (editable) {
      const b = el("nt-button", "", on ? t.undo : t.checkIn);
      b.slot = "end";
      b.setAttribute("variant", on ? "text" : "tonal");
      b.addEventListener("click", () => {
        const p = toggle(item.id, d);
        void draw();
        p.catch(oops);
      });
      row.append(b);
    } else {
      const note = el("span", "note", d > now ? t.future : d < earliest ? t.readOnly : "");
      note.slot = "end";
      row.append(note);
    }
    return row;
  });
  box.replaceChildren(head, ...rows);
  box.hidden = false;
}

function drawAdd() {
  const t = say();
  const input = $<HTMLInputElement>("#name");
  input.placeholder = t.name;
  $("#submit").textContent = t.add;
  $("#newColor").replaceWith(Object.assign(swatches(newColor, (c) => ((newColor = c), drawAdd())), { id: "newColor" }));
}

async function add() {
  const t = say();
  const input = $<HTMLInputElement>("#name");
  const name = input.value.trim();
  if (!name) return input.focus();
  if (live().some((i) => i.name === name)) nt.ui.toast(t.dup);
  const color = newColor;
  input.value = "";
  newColor = PALETTE[(live().length + 1) % PALETTE.length];
  state.view.selected = null;
  await run(addItem(name, color));
}

$("#submit").addEventListener("click", () => void add());
$("#name").addEventListener("keydown", (e) => {
  if ((e as KeyboardEvent).key === "Enter" && !(e as KeyboardEvent).isComposing) void add();
});
$("#edit").addEventListener("click", () => {
  editing = !editing;
  void draw();
});
$("#mode").addEventListener("change", (e) => {
  state.view.mode = (e.currentTarget as HTMLElement & { value: string }).value === "merged" ? "merged" : "split";
  void run(saveView());
});

nt.on("data", () => void load());
nt.on("context", () => void draw());
void load().then(() => tidy(10));
