"use client";

import { Icon } from "@/components/orbita/icon";
import { Card } from "@/components/ui/card";
import type { Objective } from "@/lib/api/schemas";
import { MONTHS } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { plural } from "../catalog";
import { yearClock, yearSummary } from "../stats";

function headline(year: number, clock: ReturnType<typeof yearClock>, s: ReturnType<typeof yearSummary>): React.ReactNode {
  if (!s.total) return `Nenhuma meta em ${year} ainda.`;
  if (clock.phase === "after") return `${s.done} de ${plural(s.total, "meta concluída", "metas concluídas")}.`;
  if (clock.phase === "before") {
    if (!s.withProgress) return `${plural(s.total, "meta pronta", "metas prontas")} para quando ${year} começar.`;
    return (
      <>
        Você já saiu na frente: <b className="text-ink">{plural(s.withProgress, "meta", "metas")}</b> com progresso antes de {year} começar.
      </>
    );
  }
  if (s.gap === null) return "Coloque prazo nas metas para comparar com o ritmo ideal.";
  const points = Math.round(Math.abs(s.gap));
  if (points === 0) return "Suas metas estão no ritmo ideal.";
  return (
    <>
      Na média, você está <b className="text-ink">{plural(points, "ponto", "pontos")}</b> {s.gap > 0 ? "à frente" : "atrás"} do ritmo ideal.
    </>
  );
}

function Ring({ progress, year }: { progress: number; year: number }) {
  const arc = (r: number, pct: number) => {
    const c = 2 * Math.PI * r;
    return `${Math.max(0.01, (c * pct) / 100)} ${c}`;
  };
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative size-[200px]">
        <svg viewBox="0 0 200 200" className="size-full -rotate-90" role="img" aria-label={`Metas ${Math.round(progress)}%, ano ${Math.round(year)}%`}>
          <circle cx="100" cy="100" r="92" fill="none" strokeWidth="13" className="stroke-sf2" />
          <circle cx="100" cy="100" r="92" fill="none" strokeWidth="13" strokeLinecap="round" stroke="var(--b)" strokeDasharray={arc(92, progress)} />
          <circle cx="100" cy="100" r="74" fill="none" strokeWidth="7" className="stroke-sf2" />
          {year > 0 ? (
            <circle cx="100" cy="100" r="74" fill="none" strokeWidth="7" strokeLinecap="round" stroke="var(--mut)" strokeDasharray={arc(74, year)} />
          ) : null}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden>
          <div className="leading-none">
            <span className="num text-[42px] font-bold">{Math.round(progress)}</span>
            <span className="text-lg text-mut">%</span>
          </div>
          <div className="mt-1.5 text-xs leading-none text-mut">das metas</div>
        </div>
      </div>
      <div className="flex gap-4 text-xs leading-none text-mut" aria-hidden>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-b" />
          Metas {Math.round(progress)}%
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-mut" />
          Ano {Math.round(year)}%
        </span>
      </div>
    </div>
  );
}

function Tile({ icon, color, label, value, suffix }: { icon: string; color: string; label: string; value: number; suffix: string }) {
  return (
    <div className="rounded-2xl border bg-bg/60 px-3.5 py-3.5">
      <div className="flex items-center gap-1.5 text-[13px] leading-none text-mut">
        <span className="flex size-[18px] shrink-0 items-center justify-center rounded-full text-[#0b0b0b]" style={{ background: color }}>
          <Icon name={icon} size={13} />
        </span>
        {label}
      </div>
      <div className="mt-3 flex items-baseline gap-1.5 leading-none">
        <span className="num text-[26px] font-bold">{value}</span>
        <span className="text-[13px] text-mut">{suffix}</span>
      </div>
    </div>
  );
}

function YearButton({ icon, label, disabled, onClick }: { icon: string; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-8 items-center justify-center rounded-full bg-sf2 text-ink hover:bg-bd disabled:opacity-35"
    >
      <Icon name={icon} size={20} />
    </button>
  );
}

/** Painel do ano: contagem, anel metas × ano e situação das metas. */
export function YearHero({
  goals,
  year,
  today,
  min,
  max,
  onYearChange,
}: {
  goals: Objective[];
  year: number;
  today: string;
  min: number;
  max: number;
  onYearChange: (year: number) => void;
}) {
  const clock = yearClock(year, today);
  const s = yearSummary(goals, today);
  const eyebrow =
    clock.phase === "before"
      ? `Começa em ${plural(clock.startsIn, "dia", "dias")}`
      : clock.phase === "after"
        ? "Ano encerrado"
        : `Dia ${clock.elapsed + 1} de ${clock.days}`;

  return (
    <Card padding="xl" className="grid grid-cols-1 items-center gap-7 md:grid-cols-2 xl:grid-cols-[minmax(0,1.25fr)_auto_minmax(0,1.1fr)]" aria-label={`Painel de ${year}`} role="region">
      <div className="min-w-0 md:col-span-2 xl:col-span-1">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs leading-none tracking-[.12em] text-mut uppercase">{eyebrow}</div>
          <div className="flex gap-1">
            <YearButton icon="chevron_left" label="Ano anterior" disabled={year <= min} onClick={() => onYearChange(year - 1)} />
            <YearButton icon="chevron_right" label="Próximo ano" disabled={year >= max} onClick={() => onYearChange(year + 1)} />
          </div>
        </div>
        <div
          className="num mt-2 w-fit bg-clip-text text-[76px] leading-none font-extrabold tracking-[-.04em] text-transparent sm:text-[96px]"
          style={{ backgroundImage: "linear-gradient(100deg, var(--ink) 25%, color-mix(in srgb, var(--b) 60%, var(--ink)))" }}
        >
          {year}
        </div>
        <p className="mt-3 mb-0 max-w-[420px] text-sm leading-[1.5] text-mut">{headline(year, clock, s)}</p>
        <div className="mt-5" aria-hidden>
          <div className="h-1.5 overflow-hidden rounded-full bg-sf2">
            <div className="h-full rounded-full bg-b" style={{ width: `${clock.pct}%` }} />
          </div>
          <div className="mt-1.5 grid grid-cols-12 text-[11px] leading-none text-mut">
            {MONTHS.map((m, i) => (
              <span key={m} className={cn("border-l pt-0.5 pl-0.5 sm:pl-1", i % 2 && "max-sm:text-transparent")}>
                {m.slice(0, 3).toLowerCase()}
              </span>
            ))}
          </div>
        </div>
      </div>

      <Ring progress={s.progress} year={clock.pct} />

      <div className="grid min-w-0 grid-cols-2 gap-2.5">
        <Tile icon="check" color="#0aac23" label="Concluídas" value={s.done} suffix={`de ${s.total}`} />
        <Tile icon="trending_up" color="#0aac23" label="No ritmo" value={s.onTrack} suffix={s.onTrack === 1 ? "meta" : "metas"} />
        <Tile icon="priority_high" color="#fbb315" label="Atenção" value={s.attention} suffix={s.attention === 1 ? "meta" : "metas"} />
        <Tile icon="arrow_downward" color="#dc3c3d" label="Atrasadas" value={s.late} suffix={s.late === 1 ? "meta" : "metas"} />
        <div className="col-span-2 flex justify-between rounded-2xl border bg-bg/60 px-3.5 py-3.5">
          <div>
            <div className="text-[13px] leading-none text-mut">Dias restantes no ano</div>
            <div className="num mt-2.5 text-[26px] leading-none font-bold">{clock.left}</div>
          </div>
          <div className="text-right">
            <div className="text-[13px] leading-none text-mut">Semanas</div>
            <div className="num mt-2.5 text-[26px] leading-none font-bold">{clock.weeksLeft}</div>
          </div>
        </div>
      </div>
    </Card>
  );
}
