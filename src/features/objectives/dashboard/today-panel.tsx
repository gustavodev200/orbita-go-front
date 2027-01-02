"use client";

import { Icon } from "@/components/orbita/icon";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import type { Objective } from "@/lib/api/schemas";
import { cn } from "@/lib/utils";
import { areaOf, shortDay, unitKind } from "../catalog";
import { todayPlan } from "../stats";

/** O que fazer hoje, nesta semana ou neste mês para cada meta ficar no ritmo. */
export function TodayPanel({
  objectives,
  today,
  onRegister,
  onTimer,
}: {
  objectives: Objective[];
  today: string;
  onRegister: (o: Objective) => void;
  onTimer: (o: Objective) => void;
}) {
  const { day, preview, rows, active, ok } = todayPlan(objectives, today);
  const subtitle = !rows.length
    ? "Nada pendente. Coloque alvo e prazo nas metas para ver o que fazer em cada dia."
    : preview
      ? "O que fazer para já começar no ritmo"
      : active
        ? `${ok} de ${active} em dia · o que falta para ficar no ritmo`
        : "Nenhuma meta em andamento agora";

  return (
    <Card role="region" aria-label="Hoje">
      <CardTitle>{preview ? `Seu primeiro dia: ${shortDay(day, today.slice(0, 4))}` : "Hoje"}</CardTitle>
      <p className="mt-1.5 mb-0 text-[13px] leading-[1.35] text-mut">{subtitle}</p>
      {rows.length ? (
        <ul className="m-0 mt-2 list-none p-0">
          {rows.map(({ objective: o, plan }) => {
            const kind = unitKind(o);
            const timer = o.kind === "sum" && (kind === "h" || kind === "min");
            return (
              <li key={o.id} className={cn("flex items-center gap-3 py-3 not-first:border-t", plan.state === "wait" && "opacity-65")}>
                <span
                  aria-hidden
                  className={cn("flex size-6 shrink-0 items-center justify-center rounded-full", plan.state !== "ok" && "border-2")}
                  style={plan.state === "ok" ? { background: "#0aac23", color: "#0b0b0b" } : { borderColor: areaOf(o.area).color }}
                >
                  {plan.state === "ok" ? <Icon name="check" size={16} /> : null}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="num text-[15px] leading-[1.3] font-semibold">{plan.text}</div>
                  <div className="mt-0.5 truncate text-[13px] leading-[1.35] text-mut">
                    {o.title}
                    {plan.partial ? ` · ${plan.partial}` : ""}
                  </div>
                </div>
                {plan.state === "todo" ? (
                  <Button size="xs" variant="secondary" aria-label={`${timer ? "Iniciar timer" : o.metric === "checklist" ? "Abrir lista" : "Registrar"}: ${o.title}`} onClick={() => (timer ? onTimer(o) : onRegister(o))}>
                    {timer ? "Iniciar timer" : o.metric === "checklist" ? "Abrir lista" : "Registrar"}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </Card>
  );
}
