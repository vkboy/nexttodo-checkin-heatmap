import "./style.css";
import { colorVar, daysLeft, live, read, restoreItem, state, tidy, trashed } from "./store";

const TEXT = {
  zh: {
    trash: "最近删除", none: "没有最近删除的项目", restore: "恢复",
    left: (n: number) => (n ? `${n} 天后彻底删除` : "即将彻底删除"),
    stats: "数据", items: "项目", checks: "打卡次数", failed: "保存失败",
  },
  en: {
    trash: "Recently deleted", none: "Nothing deleted recently", restore: "Restore",
    left: (n: number) => (n ? `Gone for good in ${n} day${n === 1 ? "" : "s"}` : "Going for good soon"),
    stats: "Data", items: "Items", checks: "Check-ins", failed: "Couldn't save",
  },
};
const say = () => TEXT[nt.context.language] ?? TEXT.zh;
const box = document.querySelector<HTMLElement>("#settings")!;

const el = (tag: string, cls = "", text = "") => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

function row(label: string, value: string) {
  const r = el("nt-row", "", label);
  const v = el("span", "note", value);
  v.slot = "end";
  r.append(v);
  return r;
}

function draw() {
  const t = say();
  const trash = el("div", "group");
  const list = trashed();
  if (!list.length) trash.append(el("nt-row", "", t.none));
  for (const item of list) {
    const r = el("nt-row");
    const dot = el("span", "dot");
    dot.style.background = colorVar(item.color);
    const name = el("span", "rname");
    name.append(dot, item.name);
    const sub = el("span", "", t.left(daysLeft(item)));
    sub.slot = "sub";
    const b = el("nt-button", "", t.restore);
    b.slot = "end";
    b.setAttribute("variant", "tonal");
    b.addEventListener("click", () => void restoreItem(item).then(draw, () => nt.ui.toast(t.failed)));
    r.append(name, sub, b);
    trash.append(r);
  }
  const ids = new Set(live().map((i) => i.id));
  const checks = [...state.checks].filter(([id]) => ids.has(id)).reduce((n, [, s]) => n + s.size, 0);
  const stats = el("div", "group");
  stats.append(row(t.items, String(ids.size)), row(t.checks, String(checks)));
  box.replaceChildren(el("h2", "", t.trash), trash, el("h2", "", t.stats), stats);
}

nt.on("data", () => void read().then(draw));
nt.on("context", () => draw());
void read().then(draw).then(() => tidy(10));
