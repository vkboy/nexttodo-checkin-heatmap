import "./panel.css";
import { drawAtMidnight, today } from "./date";
import { colorVar, doneOf, live, read, toggle } from "./store";
import { brief, progress } from "./goal";
import { period } from "./period";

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
      if (item.goal?.mode === "frequency") {
        // Progress of the running week or month, so the pill answers "how am I doing" without opening the page.
        const pr = progress(item.goal, doneOf(item.id), period(item.goal.period, now), now);
        const g = document.createElement("small");
        g.className = `pgoal ${pr.state}`;
        g.textContent = brief(pr);
        b.append(g);
        b.setAttribute("aria-label", `${item.name} ${brief(pr)}`);
      }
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
