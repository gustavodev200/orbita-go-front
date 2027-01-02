"use client";

import { useState } from "react";

import { Icon } from "@/components/orbita/icon";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import type { Objective } from "@/lib/api/schemas";
import { addDaysISO, weekdayShort } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useEnsurePush } from "@/features/push/use-push-status";
import { useCreateReminder, useDeleteReminder, useReminders } from "@/features/reminders/hooks";
import { areaOf, formatMinutes, plural, shortDay } from "../catalog";
import { useStudyTimer } from "@/features/study-timer/timer";
import { activityDays, mondayOf, weekReview } from "../stats";

const REMINDER_TITLE = "Revisar a semana das metas";

/** Liga/desliga um lembrete semanal (domingo, 18h) — aparece também em Lembretes. */
function SundayReminderButton() {
  const reminders = useReminders();
  const create = useCreateReminder();
  const remove = useDeleteReminder();
  const ensurePush = useEnsurePush();
  const existing = reminders.data?.find((r) => r.title === REMINDER_TITLE && r.repeat === "weekly" && r.weekday === 0 && r.enabled);
  return (
    <Button
      size="xs"
      variant="secondary"
      aria-pressed={!!existing}
      disabled={!reminders.data || create.isPending || remove.isPending}
      onClick={() => {
        if (existing) return remove.mutate(existing.id);
        create.mutate({ title: REMINDER_TITLE, kind: "task", time: "18:00", repeat: "weekly", weekday: 0, dayOfMonth: null, date: null });
        void ensurePush();
      }}
    >
      <Icon name={existing ? "notifications_active" : "notifications"} size={18} />
      {existing ? "Avisando aos domingos" : "Avisar aos domingos"}
    </Button>
  );
}

function Stat({ label, value, previous }: { label: string; value: string; previous: string }) {
  return (
    <div className="rounded-2xl border bg-bg/60 px-4 py-3.5">
      <div className="text-[13px] leading-none text-mut">{label}</div>
      <div className="num mt-2.5 text-[22px] leading-none font-bold">{value}</div>
      <div className="mt-2 text-[13px] leading-none text-mut">semana anterior: {previous}</div>
    </div>
  );
}

/** Revisão semanal: tempo de estudo, dias com registro, o que andou e o que parou. */
export function WeekReview({ objectives, today }: { objectives: Objective[]; today: string }) {
  const thisWeek = mondayOf(today);
  const [monday, setMonday] = useState(thisWeek);
  const timerDays = useStudyTimer().data?.days ?? {};
  const r = weekReview(objectives, monday, today, timerDays);
  const oldest = [...Object.keys(timerDays), ...objectives.flatMap(activityDays)].reduce((a, b) => (b < a ? b : a), today);
  const max = Math.max(1, ...r.studyByDay.map((d) => d.minutes));
  const nav = "flex size-8 items-center justify-center rounded-full bg-sf2 text-ink hover:bg-bd disabled:opacity-35";

  return (
    <Card role="region" aria-label="Revisão da semana">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle>Revisão da semana</CardTitle>
          <p className="mt-1.5 mb-0 text-[13px] leading-none text-mut">
            {monday === thisWeek ? "Esta semana · " : ""}
            {shortDay(monday)} a {shortDay(r.sunday)}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <SundayReminderButton />
          <button type="button" aria-label="Semana anterior" className={nav} disabled={monday <= mondayOf(oldest)} onClick={() => setMonday(addDaysISO(monday, -7))}>
            <Icon name="chevron_left" size={20} />
          </button>
          <button type="button" aria-label="Próxima semana" className={nav} disabled={monday >= thisWeek} onClick={() => setMonday(addDaysISO(monday, 7))}>
            <Icon name="chevron_right" size={20} />
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <Stat label="Tempo de estudo" value={formatMinutes(r.study[0])} previous={formatMinutes(r.study[1])} />
        <Stat label="Dias com registro" value={String(r.activeDays[0])} previous={String(r.activeDays[1])} />
        <Stat label="Metas que avançaram" value={String(r.moved[0])} previous={String(r.moved[1])} />
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-3">
        <div>
          <div className="mb-3 text-[13px] leading-none font-medium text-mut">Estudo por dia</div>
          <div className="grid grid-cols-7 gap-1.5">
            {r.studyByDay.map((d) => (
              <div key={d.day} className="group relative flex flex-col items-center" title={`${shortDay(d.day)}: ${formatMinutes(d.minutes)}`}>
                <div className="flex h-24 w-full items-end justify-center border-0 [border-bottom-width:1px]">
                  <div className="w-full max-w-6 rounded-t bg-b" style={{ height: `${(d.minutes / max) * 100}%` }} />
                </div>
                <span className={cn("mt-2 text-xs leading-none", d.day === today ? "font-semibold text-ink" : "text-mut")}>{weekdayShort(d.day).toLowerCase()}</span>
                <span className="sr-only">{formatMinutes(d.minutes)}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="min-w-0">
          <div className="mb-3 text-[13px] leading-none font-medium text-mut">O que mudou</div>
          {r.changes.length ? (
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0 text-sm leading-[1.3]">
              {r.changes.map(({ objective: o, label }) => (
                <li key={o.id} className="flex items-baseline gap-2">
                  <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: areaOf(o.area).color }} />
                  <span className="min-w-0 flex-1 truncate">{o.title}</span>
                  <span className="num shrink-0 text-[13px] font-semibold">{label}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-sm leading-[1.4] text-mut">Nenhum avanço nesta semana.</div>
          )}
        </div>
        <div className="min-w-0">
          <div className="mb-3 text-[13px] leading-none font-medium text-mut">Paradas</div>
          {r.stalled.length ? (
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0 text-sm leading-[1.3]">
              {r.stalled.map(({ objective: o, idle }) => (
                <li key={o.id} className="flex items-baseline gap-2">
                  <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: areaOf(o.area).color }} />
                  <span className="min-w-0 flex-1 truncate">{o.title}</span>
                  <span className="shrink-0 text-[13px] text-mut">há {plural(idle, "dia", "dias")}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-sm leading-[1.4] text-mut">Nenhuma meta parada.</div>
          )}
        </div>
      </div>
    </Card>
  );
}
