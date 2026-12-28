"use client";

import { useEffect, useRef, useState } from "react";

import { Card, CardTitle } from "@/components/ui/card";
import type { Objective } from "@/lib/api/schemas";
import { MONTHS } from "@/lib/dates";
import { plural, shortDay } from "../catalog";
import { consistency } from "../stats";

/** Escala de um tom só; 4 ou mais registros no dia = tom cheio. */
const LEVELS = [0, 35, 55, 78, 100];
const fill = (count: number) => (count ? `color-mix(in srgb, var(--b) ${LEVELS[Math.min(4, count)]}%, var(--sf))` : undefined);

/** Mapa do ano: um quadradinho por dia, mais forte quanto mais registros. No celular rola na horizontal. */
export function ConsistencyMap({ objectives, year, today }: { objectives: Objective[]; year: number; today: string }) {
  const { weeks, active, records, best } = consistency(objectives, year);
  const [picked, setPicked] = useState<{ day: string; count: number } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const currentWeek = weeks.findIndex((w) => w.some((d) => d.day === today));

  // Abre já na semana de hoje quando o mapa não cabe na tela.
  useEffect(() => {
    const el = scroller.current;
    if (el && currentWeek > 0) el.scrollLeft = (el.scrollWidth * currentWeek) / weeks.length - el.clientWidth / 2;
  }, [currentWeek, weeks.length]);

  const columns = `28px repeat(${weeks.length}, minmax(11px, 1fr))`;
  const monthAt = (w: { day: string }[]) => {
    const firstOfMonth = w.find((d) => d.day.endsWith("-01") && d.day.startsWith(String(year)));
    return firstOfMonth ? MONTHS[Number(firstOfMonth.day.slice(5, 7)) - 1].slice(0, 3).toLowerCase() : "";
  };

  return (
    <Card role="region" aria-label="Constância">
      <CardTitle>Constância</CardTitle>
      <p className="mt-1.5 mb-4 text-[13px] leading-none text-mut">Registros de progresso por dia</p>
      <div ref={scroller} className="overflow-x-auto pb-1" onPointerLeave={() => setPicked(null)}>
        <div className="grid min-w-[760px] gap-[3px]" style={{ gridTemplateColumns: columns }} aria-hidden>
          <span />
          {weeks.map((w) => (
            <span key={w[0].day} className="h-4 overflow-visible text-xs leading-none whitespace-nowrap text-mut">
              {monthAt(w)}
            </span>
          ))}
          {[0, 1, 2, 3, 4, 5, 6].map((row) => (
            <div key={row} className="contents">
              <span className="sticky left-0 flex items-center bg-sf text-xs leading-none text-mut">{{ 1: "seg", 3: "qua", 5: "sex" }[row]}</span>
              {weeks.map((w) => {
                const d = w[row];
                return d ? (
                  <span
                    key={d.day}
                    data-day={d.day}
                    onPointerEnter={() => setPicked(d)}
                    onPointerDown={() => setPicked(d)}
                    className={d.count ? "aspect-square rounded-[4px]" : "aspect-square rounded-[4px] border bg-sf2/50"}
                    style={{ background: fill(d.count) }}
                  />
                ) : (
                  <span key={`${w[0].day}-${row}`} />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[13px] leading-none text-mut">
        <span>
          {picked
            ? `${shortDay(picked.day)}: ${picked.count ? plural(picked.count, "registro", "registros") : "sem registro"}`
            : `${plural(active, "dia ativo", "dias ativos")} · ${plural(records, "registro", "registros")} · maior sequência ${plural(best, "dia", "dias")}`}
        </span>
        <span className="flex items-center gap-1 text-xs" aria-hidden>
          menos
          {LEVELS.map((l, i) => (
            <span key={l} className={i ? "size-3 rounded-[3px]" : "size-3 rounded-[3px] border bg-sf2/50"} style={{ background: fill(i) }} />
          ))}
          mais
        </span>
      </div>
    </Card>
  );
}
