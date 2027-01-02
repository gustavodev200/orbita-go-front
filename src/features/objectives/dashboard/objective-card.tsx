"use client";

import Link from "next/link";

import { Icon } from "@/components/orbita/icon";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Objective } from "@/lib/api/schemas";
import { diffDays } from "@/lib/dates";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";
import { areaOf, formatAmount, formatMinutes, isReading, objectiveProgress, plural, shortDay } from "../catalog";
import { planOf } from "../entries";
import { objectiveAnchor, objectiveHref } from "../list-view";
import { ObjectiveMenu } from "../objective-menu";
import { expectedAt, minutesOf, peakOf, projectionOf, sparkPoints, startOf, statusOf, targetOf, type PaceStatus } from "../stats";

export const STATUS: Record<PaceStatus, { label: string; icon: string; color: string }> = {
  done: { label: "Concluída", icon: "check", color: "#0aac23" },
  ahead: { label: "À frente", icon: "arrow_upward", color: "#0aac23" },
  on_track: { label: "No ritmo", icon: "trending_up", color: "#0aac23" },
  attention: { label: "Atenção", icon: "priority_high", color: "#fbb315" },
  late: { label: "Atrasada", icon: "arrow_downward", color: "#dc3c3d" },
  missed: { label: "Prazo encerrado", icon: "close", color: "#dc3c3d" },
  waiting: { label: "Aguardando", icon: "schedule", color: "var(--mut)" },
  no_deadline: { label: "Sem prazo", icon: "remove", color: "var(--mut)" },
};

/** "1 jan → 31 dez". */
export function periodLabel(o: Objective, today: string): string {
  const year = today.slice(0, 4);
  const start = startOf(o);
  // Mostra o ano só quando início e prazo caem em anos diferentes.
  const ref = o.deadline && o.deadline.slice(0, 4) !== start.slice(0, 4) ? year : undefined;
  const range = o.deadline ? `${shortDay(start, ref)} → ${shortDay(o.deadline, ref)}` : `Desde ${shortDay(start, year)}`;
  return range;
}

function datesLabel(o: Objective, today: string): string {
  const range = periodLabel(o, today);
  const start = startOf(o);
  if (o.completed) return range;
  if (today < start) return `${range} · começa em ${plural(diffDays(today, start), "dia", "dias")}`;
  if (!o.deadline) return `${range} · sem prazo`;
  const left = diffDays(today, o.deadline);
  if (left < 0) return `${range} · prazo encerrado`;
  return left === 0 ? `${range} · último dia` : `${range} · ${left === 1 ? "falta 1 dia" : `faltam ${left} dias`}`;
}

/** Minigráfico em degraus: o valor só muda quando há registro. */
function Sparkline({ objective: o, today, color }: { objective: Objective; today: string; color: string }) {
  const points = sparkPoints(o, today);
  if (!points.length) return null;
  const W = 96;
  const H = 38;
  const from = points[0].day;
  const span = Math.max(1, diffDays(from, today));
  const max = Math.max(targetOf(o), ...points.map((p) => p.value)) || 1;
  const x = (day: string) => 3 + (diffDays(from, day) / span) * (W - 7);
  const y = (value: number) => H - 4 - (value / max) * (H - 8);
  const last = points[points.length - 1];
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="shrink-0" aria-hidden>
      <path
        d={`M${x(from)},${y(0)}${points.slice(1).map((p) => ` H${x(p.day).toFixed(1)} V${y(p.value).toFixed(1)}`).join("")}`}
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <circle cx={x(last.day)} cy={y(last.value)} r="3" fill={color} />
    </svg>
  );
}

/** Situação da meta: ícone com a cor e o nome. */
export function StatusPill({ status }: { status: PaceStatus }) {
  const s = STATUS[status];
  return (
    <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-sf2 py-1 pr-2.5 pl-1 text-xs leading-none font-semibold">
      <span className="flex size-[18px] items-center justify-center rounded-full text-[#0b0b0b]" style={{ background: s.color }}>
        <Icon name={s.icon} size={13} />
      </span>
      {s.label}
    </span>
  );
}

/** Card da meta: tipo, situação, valor, ritmo e registro rápido. Título e lista abrem a página dela. */
export function ObjectiveCard({
  objective: o,
  today,
  onRegister,
  onHistory,
  onEdit,
  onDelete,
}: {
  objective: Objective;
  today: string;
  onRegister: () => void;
  onHistory: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const area = areaOf(o.area);
  const projection = projectionOf(o, today);
  const progress = objectiveProgress(o);
  const expected = o.completed || progress >= 100 || (o.deadline && today > o.deadline) ? null : expectedAt(o, today);
  const items = [...o.milestones, ...o.tasks];
  const minutes = minutesOf(o);
  const timedDays = new Set(o.entries.filter((e) => e.minutes).map((e) => e.day)).size;
  const peak = o.marks.length ? peakOf(o) : 0;
  const nextMark = o.marks.find((m) => m > peak);
  const reached = o.marks.filter((m) => m <= peak).length;
  const plan = planOf(o, today);
  /** Livro em andamento, para lembrar onde parou. */
  const reading = isReading(o) ? o.milestones.find((m) => m.page && !m.done) : undefined;
  const numeric = o.metric !== "checklist";

  return (
    <Card id={objectiveAnchor(o.id)} padding="none" className="flex scroll-mt-24 flex-col overflow-hidden border-t-[3px]" style={{ borderTopColor: area.color }} role="article" aria-label={o.title}>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[11px] leading-none tracking-[.1em] text-mut uppercase">
            <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: area.color }} />
            <span className="truncate">{area.label}</span>
          </span>
          <StatusPill status={statusOf(o, today)} />
          <span className="-my-1.5 -mr-1.5 flex">
            <ObjectiveMenu objective={o} onEdit={onEdit} onDelete={onDelete} />
          </span>
        </div>

        <Link href={objectiveHref(o.id)} className="mt-3 flex w-full items-center gap-2 text-left text-base leading-[1.3] font-semibold text-ink no-underline hover:text-ink hover:underline">
          <Icon name={o.icon} size={20} className="text-mut" />
          <span className="min-w-0 break-words">{o.title}</span>
        </Link>
        <div className="mt-2 text-[13px] leading-[1.35] text-mut">{datesLabel(o, today)}</div>
        {o.expectedResult ? <div className="mt-1 truncate text-[13px] leading-[1.35] text-mut">{o.expectedResult}</div> : null}

        <div className="mt-4 flex items-end justify-between gap-3 leading-none">
          <span>
            <span className="num text-[38px] font-bold">{progress}</span>
            <span className="text-mut">%</span>
          </span>
          <Sparkline objective={o} today={today} color={area.color} />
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
          {o.marks.map((m) => (
            <span
              key={m}
              aria-hidden
              title={`Marco: ${formatAmount(o, m)}`}
              className={cn("absolute top-1/2 size-2 -translate-1/2 rounded-full ring-2 ring-sf", peak >= m ? "bg-ink" : "bg-mut")}
              style={{ left: `${(m / (o.target || 1)) * 100}%` }}
            />
          ))}
        </div>

        {o.marks.length && progress < 100 ? (
          <div className="mt-3 flex justify-between gap-3 text-[13px] leading-[1.35] text-mut">
            <span>
              {nextMark ? (
                <>
                  Próximo marco: <b className="text-ink">{formatAmount(o, nextMark)}</b> · falta {formatAmount(o, Math.round((nextMark - o.current) * 100) / 100)}
                </>
              ) : (
                "Todos os marcos batidos"
              )}
            </span>
            <span className="num shrink-0">
              {reached}/{o.marks.length}
            </span>
          </div>
        ) : null}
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
            <span>média {formatMinutes(Math.round(minutes / Math.max(1, timedDays)))} por dia</span>
          </div>
        ) : null}

        <Link href={objectiveHref(o.id)} className="mt-3 w-fit py-1 text-[13px] leading-none text-mut underline underline-offset-2 hover:text-ink">
          {o.milestones.length ? `Lista: ${o.milestones.filter((m) => m.done).length} de ${o.milestones.length} feitos` : "+ Criar lista"}
        </Link>

        {reading ? (
          <div className="mt-2 flex items-center gap-1.5 text-[13px] leading-[1.35] text-mut">
            <Icon name="menu_book" size={16} />
            <span className="min-w-0 truncate">{reading.title}</span>
            <b className="shrink-0 text-ink">pág. {reading.page}</b>
          </div>
        ) : null}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
          <span className="min-w-[110px] flex-1 text-[13px] leading-[1.35] text-mut">
            {projection.text}
            {projection.percent !== undefined ? <b className="text-ink"> {projection.percent}%</b> : null}
          </span>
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
