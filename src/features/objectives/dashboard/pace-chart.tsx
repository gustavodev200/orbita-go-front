"use client";

import { useState } from "react";

import { ChartLegend } from "@/components/orbita/charts";
import { Card, CardTitle } from "@/components/ui/card";
import type { Objective } from "@/lib/api/schemas";
import { MONTHS, diffDays, formatDM } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { plural } from "../catalog";
import { paceSeries } from "../stats";

const TICKS = [100, 75, 50, 25, 0];
const IDEAL = { name: "Ritmo ideal", color: "var(--mut)" };
const ACTUAL = { name: "Suas metas", color: "var(--b)" };

/** Linha do progresso médio das metas contra a linha onde deveria estar, semana a semana. */
export function PaceChart({ goals, year, today, className }: { goals: Objective[]; year: number; today: string; className?: string }) {
  const points = paceSeries(goals, year, today);
  const [hover, setHover] = useState<number | null>(null);
  const undated = goals.filter((o) => !o.deadline).length;
  const first = `${year}-01-01`;
  const span = diffDays(first, `${year}-12-31`);
  const x = (day: string) => (diffDays(first, day) / span) * 100;
  const path = (get: (i: number) => number | null) =>
    points
      .flatMap((p, i) => {
        const v = get(i);
        return v === null ? [] : [`${x(p.day)},${100 - v}`];
      })
      .join(" ");
  const actual = points.filter((p) => p.actual !== null);
  const lastActual = actual.at(-1);
  const hovered = hover === null ? null : points[hover];

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const pct = ((e.clientX - box.left) / box.width) * 100;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.day) - pct) < Math.abs(x(points[best].day) - pct)) best = i;
    });
    setHover(best);
  };

  return (
    <Card className={cn("flex flex-col", className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2.5">
        <div>
          <CardTitle>Progresso geral × ritmo ideal</CardTitle>
          <p className="mt-1.5 mb-0 text-[13px] leading-[1.35] text-mut">
            Média das metas com prazo (cada uma limitada a 100%) semana a semana
            {undated && points.length ? ` · ${plural(undated, "meta sem prazo fica", "metas sem prazo ficam")} de fora` : ""}
          </p>
        </div>
        {points.length ? <ChartLegend series={[ACTUAL, IDEAL]} /> : null}
      </div>

      {points.length ? (
        <div className="mt-5 flex flex-1 gap-2">
          <div className="relative w-9 text-right text-[11px] leading-none text-mut" aria-hidden>
            {TICKS.map((t) => (
              <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `calc((100% - 22px) * ${(100 - t) / 100})` }}>
                {t}%
              </span>
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <div className="relative h-[200px] touch-pan-y sm:h-[232px]" onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)}>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
                {TICKS.map((t) => (
                  <line key={t} x1="0" x2="100" y1={100 - t} y2={100 - t} stroke="var(--bd)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                ))}
                <polyline points={path((i) => points[i].ideal)} fill="none" stroke={IDEAL.color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                <polyline points={path((i) => points[i].actual)} fill="none" stroke={ACTUAL.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              </svg>
              {lastActual ? (
                <span
                  aria-hidden
                  className="absolute size-2.5 -translate-1/2 rounded-full bg-b ring-2 ring-sf"
                  style={{ left: `${x(lastActual.day)}%`, top: `${100 - (lastActual.actual ?? 0)}%` }}
                />
              ) : (
                <span className="absolute inset-x-0 bottom-3 text-center text-xs text-mut">A sua linha começa em 1º de janeiro</span>
              )}
              {hovered ? (
                <>
                  <span aria-hidden className="absolute inset-y-0 w-px bg-mut/50" style={{ left: `${x(hovered.day)}%` }} />
                  <div
                    className="pointer-events-none absolute top-1 z-10 rounded-2xl bg-ink px-3 py-2.5 text-xs leading-none whitespace-nowrap text-bg shadow-[0_8px_24px_rgba(0,0,0,.18)]"
                    style={{ left: `${x(hovered.day)}%`, transform: `translateX(-${x(hovered.day)}%)` }}
                  >
                    <div className="mb-2 font-semibold">{formatDM(hovered.day)}</div>
                    {hovered.actual !== null ? <div className="mb-1.5">Suas metas: {Math.round(hovered.actual)}%</div> : null}
                    <div>Ritmo ideal: {Math.round(hovered.ideal)}%</div>
                  </div>
                </>
              ) : null}
            </div>
            <div className="mt-2.5 grid h-3 grid-cols-12 text-[11px] leading-none text-mut" aria-hidden>
              {MONTHS.map((m, i) => (
                <span key={m} className={cn(i % 2 && "max-sm:invisible")}>
                  {m.slice(0, 3).toLowerCase()}
                </span>
              ))}
            </div>
          </div>
          {/* Numa div: <table> ignora o width de .sr-only e alargaria a página no celular. */}
          <div className="sr-only">
          <table>
            <caption>Progresso médio e ritmo ideal por semana em {year}</caption>
            <thead>
              <tr>
                <th>Dia</th>
                <th>Suas metas</th>
                <th>Ritmo ideal</th>
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.day}>
                  <td>{formatDM(p.day)}</td>
                  <td>{p.actual === null ? "—" : `${Math.round(p.actual)}%`}</td>
                  <td>{Math.round(p.ideal)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center px-4 py-12 text-center text-sm leading-[1.45] text-mut">
          {goals.length ? "Coloque um prazo nas metas para ver a linha do ritmo ideal." : `Nenhuma meta em ${year}.`}
        </div>
      )}
    </Card>
  );
}
