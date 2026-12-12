import "./panel.css";
import { drawAtMidnight, today } from "./date";
import { colorVar, doneOf, live, read, toggle } from "./store";

const box = document.querySelector<HTMLElement>("#panel")!;
const failed = () => (nt.context.language === "en" ? "Couldn't save" : "保存失败");

/** One pill per item; a tap checks in today, another takes it back. Nothing shows without items. */
function draw() {
  const now = today();
  drawAtMidnight(draw);
  box.replaceChildren(
    ...live().map((item) => {
      const on = doneOf(item.id).has(now);
      const b = document.createElement("button");
      b.className = "pill";
      b.style.setProperty("--c", colorVar(item.color));
      b.setAttribute("aria-pressed", String(on));
      const dot = document.createElement("span");
      dot.className = "dot";
      b.append(dot, item.name);
      b.addEventListener("click", () => {
        const p = toggle(item.id, now);
        draw();
        p.catch(() => {
          nt.ui.toast(failed());
          draw();
        });
      });
      return b;
    }),
  );
}

nt.on("data", () => void read().then(draw));
nt.on("context", () => draw());
void read().then(draw);
