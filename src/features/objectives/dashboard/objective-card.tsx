"use client";

import { useId, useState } from "react";

import { Icon } from "@/components/orbita/icon";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Objective } from "@/lib/api/schemas";
import { diffDays, todayISO } from "@/lib/dates";
import { formatBRL } from "@/lib/format";
import { areaOf, formatAmount, formatMinutes, objectiveProgress, plural, shortDay } from "../catalog";
import { planOf } from "../entries";
import { ObjectiveChecklist } from "../objective-checklist";
import { activityDays, expectedAt, minutesOf, paceOf, startOf, type PaceStatus } from "../stats";

const STATUS: Record<PaceStatus, { label: string; icon: string; color: string }> = {
  done: { label: "Concluída", icon: "check", color: "#0aac23" },
  ahead: { label: "À frente", icon: "arrow_upward", color: "#0aac23" },
  on_track: { label: "No ritmo", icon: "trending_up", color: "#0aac23" },
  attention: { label: "Atenção", icon: "priority_high", color: "#fbb315" },
  late: { label: "Atrasada", icon: "arrow_downward", color: "#dc3c3d" },
  waiting: { label: "Aguardando", icon: "schedule", color: "var(--mut)" },
  no_deadline: { label: "Sem prazo", icon: "remove", color: "var(--mut)" },
};

function datesLabel(o: Objective, today: string): string {
  const year = today.slice(0, 4);
  const start = startOf(o);
  // Mostra o ano só quando início e prazo caem em anos diferentes.
  const ref = o.deadline && o.deadline.slice(0, 4) !== start.slice(0, 4) ? year : undefined;
  const range = o.deadline ? `${shortDay(start, ref)} → ${shortDay(o.deadline, ref)}` : `Desde ${shortDay(start, year)}`;
  if (o.completed) return range;
  if (today < start) return `${range} · começa em ${plural(diffDays(today, start), "dia", "dias")}`;
  if (!o.deadline) return `${range} · sem prazo`;
  const left = diffDays(today, o.deadline);
  if (left < 0) return `${range} · venceu há ${plural(-left, "dia", "dias")}`;
  return left === 0 ? `${range} · termina hoje` : `${range} · ${left === 1 ? "falta 1 dia" : `faltam ${left} dias`}`;
}

function paceText(o: Objective, status: PaceStatus, gap: number, today: string): string {
  const points = plural(Math.max(1, Math.round(Math.abs(gap))), "ponto", "pontos");
  if (status === "done") return o.completed ? `Alcançada${o.completedAt ? ` em ${shortDay(todayISO(new Date(o.completedAt)), today.slice(0, 4))}` : ""}` : "Chegou a 100%";
  if (status === "waiting") return `Começa em ${shortDay(startOf(o))}`;
  if (today < startOf(o)) return `Adiantada: o ritmo conta a partir de ${shortDay(startOf(o))}`;
  if (status === "no_deadline") return "Coloque um prazo para medir o ritmo";
  if (status === "on_track") return "Dentro do ritmo ideal";
  return `${points} ${gap > 0 ? "à frente" : "atrás"} do ritmo ideal`;
}

/** Card da meta: tipo, situação, valor, ritmo, checklist e registro rápido. */
export function ObjectiveCard({
  objective: o,
  today,
  onOpen,
  onRegister,
  onHistory,
}: {
  objective: Objective;
  today: string;
  onOpen: () => void;
  onRegister: () => void;
  onHistory: () => void;
}) {
  const [listOpen, setListOpen] = useState(false);
  const listId = useId();
  const area = areaOf(o.area);
  const { status, gap } = paceOf(o, today);
  const s = STATUS[status];
  const progress = objectiveProgress(o);
  const expected = o.completed ? null : expectedAt(o, today);
  const items = [...o.milestones, ...o.tasks];
  const minutes = minutesOf(o);
  const days = new Set(activityDays(o)).size;
  const plan = planOf(o, today);
  const numeric = o.metric !== "checklist";

  return (
    <Card padding="none" className="flex flex-col overflow-hidden border-t-[3px]" style={{ borderTopColor: area.color }} role="article" aria-label={o.title}>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5 text-[11px] leading-none tracking-[.1em] text-mut uppercase">
            <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: area.color }} />
            <span className="truncate">{area.label}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-sf2 py-1 pr-2.5 pl-1 text-xs leading-none font-semibold">
            <span className="flex size-[18px] items-center justify-center rounded-full text-[#0b0b0b]" style={{ background: s.color }}>
              <Icon name={s.icon} size={13} />
            </span>
            {s.label}
          </span>
        </div>

        <button type="button" onClick={onOpen} className="mt-3 flex w-full items-center gap-2 text-left text-base leading-[1.3] font-semibold hover:underline">
          <Icon name={o.icon} size={20} className="text-mut" />
          <span className="min-w-0 break-words">{o.title}</span>
        </button>
        <div className="mt-2 text-[13px] leading-[1.35] text-mut">{datesLabel(o, today)}</div>
        {o.expectedResult ? <div className="mt-1 truncate text-[13px] leading-[1.35] text-mut">{o.expectedResult}</div> : null}

        <div className="mt-4 leading-none">
          <span className="num text-[38px] font-bold">{progress}</span>
          <span className="text-mut">%</span>
        </div>
        <div className="mt-2 text-[13px] leading-[1.35] text-mut">
          {numeric ? (
            <>
              <b className="text-ink">{formatAmount(o, o.current)}</b> de {formatAmount(o, o.target ?? 0)}
            </>
          ) : items.length ? (
            <>
              <b className="text-ink">{items.filter((i) => i.done).length}</b> de {plural(items.length, "item", "itens")}
            </>
          ) : (
            "Crie a lista para acompanhar o progresso"
          )}
        </div>
        <div className="relative mt-3 h-2" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={`${progress}% concluído`}>
          <div className="h-full overflow-hidden rounded-full bg-sf2">
            <div className="h-full rounded-full" style={{ width: `${progress}%`, background: area.color }} />
          </div>
          {expected !== null && expected > 0 ? (
            <span title={`Ritmo ideal hoje: ${Math.round(expected)}%`} className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-ink" style={{ left: `${expected}%` }} />
          ) : null}
        </div>

        {plan ? (
          <div className="mt-3 text-[13px] leading-[1.45] text-mut">
            Guarde <b className="text-ink">{formatBRL(plan.perDay)}</b> por dia
            {plan.days > 7 ? ` · ${formatBRL(plan.perWeek)} por semana` : ""}
            {plan.days > 31 ? ` · ${formatBRL(plan.perMonth)} por mês` : ""}
          </div>
        ) : null}
        {minutes ? (
          <div className="mt-3 flex flex-wrap justify-between gap-x-3 gap-y-1 text-[13px] leading-[1.35] text-mut">
            <span>
              Tempo: <b className="text-ink">{formatMinutes(minutes)}</b>
            </span>
            <span>média {formatMinutes(Math.round(minutes / Math.max(1, days)))} por dia</span>
          </div>
        ) : null}

        <button
          type="button"
          aria-expanded={listOpen}
          aria-controls={listId}
          onClick={() => setListOpen((v) => !v)}
          className="mt-3 w-fit py-1 text-[13px] leading-none text-mut underline underline-offset-2 hover:text-ink"
        >
          {o.milestones.length ? `Lista: ${o.milestones.filter((m) => m.done).length} de ${o.milestones.length} feitos` : "+ Criar lista"}
        </button>
        {listOpen ? (
          <div id={listId} className="mt-2">
            <ObjectiveChecklist objective={o} />
          </div>
        ) : null}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
          <span className="min-w-[110px] flex-1 text-[13px] leading-[1.35] text-mut">{paceText(o, status, gap, today)}</span>
          {numeric ? (
            <span className="flex gap-1.5">
              {o.entries.length ? (
                <Button size="xs" variant="secondary" onClick={onHistory}>
                  Histórico
                </Button>
              ) : null}
              {!o.completed ? (
                <Button size="xs" variant="secondary" onClick={onRegister}>
                  + Registrar
                </Button>
              ) : null}
            </span>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
