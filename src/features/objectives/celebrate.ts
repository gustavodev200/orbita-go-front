import { toast } from "sonner";

import type { Objective } from "@/lib/api/schemas";
import { AREAS, formatAmount, objectiveProgress } from "./catalog";
import { peakOf } from "./stats";

/** O que a mudança conquistou: meta batida, marco batido ou nada. */
export function achievement(before: Objective, after: Objective): string | null {
  if (before.target !== after.target || before.completed !== after.completed) return null;
  if (objectiveProgress(before) < 100 && objectiveProgress(after) >= 100) return `Meta batida: ${after.title}!`;
  const [from, to] = [peakOf(before), peakOf(after)];
  const mark = after.marks.filter((m) => m > from && m <= to).pop();
  return mark ? `Marco batido: ${formatAmount(after, mark)} em "${after.title}"` : null;
}

export function celebrate(before: Objective, after: Objective) {
  const text = achievement(before, after);
  if (!text) return;
  toast.success(text, { duration: 6000 });
  confetti();
}

function confetti() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = "position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:60";
  for (let i = 0; i < 90; i++) {
    const s = document.createElement("span");
    s.style.cssText = `position:absolute;top:-16px;left:${Math.random() * 100}%;width:8px;height:13px;border-radius:2px;background:${AREAS[i % AREAS.length].color}`;
    host.append(s);
    s.animate(
      [
        { transform: "none", opacity: 1 },
        { transform: `translate(${(Math.random() - 0.5) * 240}px, 104vh) rotate(${Math.random() * 720}deg)`, opacity: 0.9 },
      ],
      { duration: 1700, delay: Math.random() * 400, easing: "cubic-bezier(.2,.6,.4,1)", fill: "both" },
    );
  }
  document.body.append(host);
  setTimeout(() => host.remove(), 2300);
}
