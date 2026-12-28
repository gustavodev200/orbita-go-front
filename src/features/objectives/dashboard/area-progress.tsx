import { Card, CardTitle } from "@/components/ui/card";
import type { Objective } from "@/lib/api/schemas";
import { plural } from "../catalog";
import { areaRows, yearClock } from "../stats";

/** Progresso médio por tipo de meta, com um traço marcando quanto do ano já passou. */
export function AreaProgress({ goals, year, today, className }: { goals: Objective[]; year: number; today: string; className?: string }) {
  const rows = areaRows(goals, today);
  const { pct } = yearClock(year, today);
  return (
    <Card className={className}>
      <CardTitle>Por área</CardTitle>
      <p className="mt-1.5 mb-3 text-[13px] leading-[1.35] text-mut">Traço vertical = onde o ano está</p>
      {rows.length ? (
        <ul className="m-0 list-none p-0">
          {rows.map((r) => (
            <li key={r.area} className="flex items-center gap-3 py-3 not-first:border-t">
              <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: r.color }} />
              <div className="w-28 shrink-0">
                <div className="truncate text-sm leading-none font-medium">{r.label}</div>
                <div className="mt-1 text-xs leading-none text-mut">{plural(r.count, "meta", "metas")}</div>
              </div>
              <div className="relative h-2.5 min-w-0 flex-1" aria-hidden>
                <div className="h-full overflow-hidden rounded-full bg-sf2">
                  <div className="h-full rounded-full" style={{ width: `${r.progress}%`, minWidth: r.progress > 0 ? 3 : 0, background: r.color }} />
                </div>
                <span className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-ink" style={{ left: `${pct}%` }} />
              </div>
              <span className="num w-10 text-right text-sm leading-none font-semibold">{Math.round(r.progress)}%</span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="py-8 text-center text-sm text-mut">Nenhuma meta em {year}.</div>
      )}
    </Card>
  );
}
