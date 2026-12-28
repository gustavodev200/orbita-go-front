import type { Objective, ObjectiveArea } from "@/lib/api/schemas";
import { addDaysISO, diffDays, parseISODate, todayISO } from "@/lib/dates";
import { AREAS, formatAmount, formatMinutes, objectiveProgress, plural } from "./catalog";

// Contas do painel de metas. Tudo puro: recebe as metas e "hoje", devolve números.

export const startOf = (o: Objective) => o.startDate ?? todayISO(new Date(o.createdAt));
const completedDay = (o: Objective) => (o.completed && o.completedAt ? todayISO(new Date(o.completedAt)) : null);
const clamp = (n: number) => Math.max(0, Math.min(100, n));
const mean = (ns: number[]) => (ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : 0);

/** % que a meta tinha no fim do dia `day` (sem arredondar, no máximo 100). */
export function progressAt(o: Objective, day: string): number {
  const end = completedDay(o);
  if (end && end <= day) return 100;
  if (o.metric === "checklist") {
    const items = [...o.milestones, ...o.tasks];
    if (!items.length) return 0;
    return (items.filter((i) => i.done && (i.doneAt ?? startOf(o)) <= day).length / items.length) * 100;
  }
  if (!o.target) return 0;
  const entries = o.entries.filter((e) => e.day <= day);
  const total = o.metric === "days" ? new Set(entries.map((e) => e.day)).size : entries.reduce((s, e) => s + e.amount, 0);
  return clamp((total / o.target) * 100);
}

/** % esperada em `day` andando em linha reta do início ao prazo; null = meta sem prazo. */
export function expectedAt(o: Objective, day: string): number | null {
  if (!o.deadline) return null;
  const start = startOf(o);
  if (day >= o.deadline) return 100;
  if (day <= start) return 0;
  return clamp((diffDays(start, day) / diffDays(start, o.deadline)) * 100);
}

export type PaceStatus = "done" | "ahead" | "on_track" | "attention" | "late" | "waiting" | "no_deadline";

/** Folga em pontos percentuais: até 5 é "no ritmo"; até 20 atrás é "atenção"; mais que isso, atrasada. */
const ON_TRACK_GAP = 5;
const LATE_GAP = 20;

export function paceOf(o: Objective, today: string): { status: PaceStatus; gap: number } {
  const progress = progressAt(o, today);
  if (o.completed || objectiveProgress(o) >= 100) return { status: "done", gap: 0 };
  if (today < startOf(o)) return { status: progress > 0 ? "ahead" : "waiting", gap: progress };
  const expected = expectedAt(o, today);
  if (expected === null) return { status: "no_deadline", gap: 0 };
  const gap = progress - expected;
  if (o.deadline && today > o.deadline) return { status: "late", gap };
  if (gap > ON_TRACK_GAP) return { status: "ahead", gap };
  if (gap >= -ON_TRACK_GAP) return { status: "on_track", gap };
  return { status: gap >= -LATE_GAP ? "attention" : "late", gap };
}

/** A meta "vive" no ano: começou até o fim dele e não terminou antes (vencida sem concluir continua valendo). */
export function inYear(o: Objective, year: number, today: string): boolean {
  if (startOf(o) > `${year}-12-31`) return false;
  const end = completedDay(o) ?? (o.deadline && o.deadline >= today ? o.deadline : null);
  return !end || end >= `${year}-01-01`;
}

/** Ano atual; no fim do ano, se nenhuma meta aberta vence nele e alguma vence no próximo, já abre no próximo. */
export function defaultYear(list: Objective[], today: string): number {
  const year = Number(today.slice(0, 4));
  const open = list.filter((o) => !o.completed);
  const endsIn = (y: number) => open.some((o) => o.deadline?.startsWith(String(y)));
  const startsNext = open.length > 0 && open.every((o) => startOf(o) > `${year}-12-31`);
  return startsNext || (today.slice(5) >= "12-01" && !endsIn(year) && endsIn(year + 1)) ? year + 1 : year;
}

export function yearClock(year: number, today: string) {
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  const days = diffDays(first, last) + 1;
  const phase = today < first ? ("before" as const) : today > last ? ("after" as const) : ("during" as const);
  const elapsed = phase === "before" ? 0 : phase === "after" ? days : diffDays(first, today);
  const left = days - elapsed;
  return { phase, days, elapsed, left, weeksLeft: Math.ceil(left / 7), pct: (elapsed / days) * 100, startsIn: Math.max(0, diffDays(today, first)) };
}

export function yearSummary(goals: Objective[], today: string) {
  const count = { done: 0, onTrack: 0, attention: 0, late: 0 };
  for (const o of goals) {
    const { status } = paceOf(o, today);
    if (status === "done") count.done++;
    else if (status === "ahead" || status === "on_track") count.onTrack++;
    else if (status === "attention") count.attention++;
    else if (status === "late") count.late++;
  }
  const dated = goals.filter((o) => o.deadline);
  return {
    ...count,
    total: goals.length,
    progress: mean(goals.map((o) => progressAt(o, today))),
    /** Diferença média para o ritmo ideal, em pontos; null sem metas com prazo. */
    gap: dated.length ? mean(dated.map((o) => progressAt(o, today) - (expectedAt(o, today) ?? 0))) : null,
    withProgress: goals.filter((o) => progressAt(o, today) > 0).length,
  };
}

export type PacePoint = { day: string; ideal: number; actual: number | null };

/** Média semanal das metas com prazo × ritmo ideal. `actual` é null no futuro. */
export function paceSeries(goals: Objective[], year: number, today: string): PacePoint[] {
  const dated = goals.filter((o) => o.deadline);
  if (!dated.length) return [];
  const last = `${year}-12-31`;
  const days = new Set<string>([last]);
  for (let d = `${year}-01-01`; d < last; d = addDaysISO(d, 7)) days.add(d);
  if (today.startsWith(String(year))) days.add(today);
  return [...days].sort().map((day) => ({
    day,
    ideal: mean(dated.map((o) => expectedAt(o, day) ?? 0)),
    actual: day <= today ? mean(dated.map((o) => progressAt(o, day))) : null,
  }));
}

export function areaRows(goals: Objective[], today: string): { area: ObjectiveArea; label: string; color: string; count: number; progress: number }[] {
  return AREAS.flatMap((a) => {
    const own = goals.filter((o) => o.area === a.value);
    return own.length
      ? [{ area: a.value, label: a.label, color: a.color, count: own.length, progress: mean(own.map((o) => progressAt(o, today))) }]
      : [];
  });
}

/** Quanto guardar por dia/semana/mês para chegar no alvo até o prazo (centavos, arredondado para cima). */
export function savingsPlan(
  m: { target: number; current: number; start: string; deadline: string | null },
  today: string,
): { remaining: number; days: number; perDay: number; perWeek: number; perMonth: number } | null {
  const remaining = m.target - m.current;
  if (!m.deadline || m.deadline < today || remaining <= 0) return null;
  const days = diffDays(m.start > today ? m.start : today, m.deadline) + 1;
  if (days < 1) return null;
  const per = (n: number) => Math.min(remaining, Math.ceil((remaining * n) / days));
  return { remaining, days, perDay: per(1), perWeek: per(7), perMonth: per(365.25 / 12) };
}

export const minutesOf = (o: Objective) => o.entries.reduce((s, e) => s + (e.minutes ?? 0), 0);

/** Dias em que a meta andou: registros + itens marcados. */
export function activityDays(o: Objective): string[] {
  return [
    ...o.entries.map((e) => e.day),
    ...[...o.milestones, ...o.tasks].flatMap((i) => (i.done && i.doneAt ? [i.doneAt] : [])),
  ];
}

export function mondayOf(day: string): string {
  return addDaysISO(day, -((parseISODate(day).getUTCDay() + 6) % 7));
}

function weekTotals(list: Objective[], monday: string) {
  const sunday = addDaysISO(monday, 6);
  const inWeek = (d: string) => d >= monday && d <= sunday;
  const studyByDay = Array.from({ length: 7 }, (_, i) => {
    const day = addDaysISO(monday, i);
    const minutes = list
      .filter((o) => o.area === "learning")
      .flatMap((o) => o.entries)
      .reduce((s, e) => s + (e.day === day ? (e.minutes ?? 0) : 0), 0);
    return { day, minutes };
  });
  const moved = list.filter((o) => activityDays(o).some(inWeek));
  return {
    sunday,
    inWeek,
    studyByDay,
    studyMinutes: studyByDay.reduce((s, d) => s + d.minutes, 0),
    activeDays: new Set(moved.flatMap(activityDays).filter(inWeek)).size,
    moved,
  };
}

function changeLabel(o: Objective, inWeek: (d: string) => boolean): string {
  const entries = o.entries.filter((e) => inWeek(e.day));
  const minutes = entries.reduce((s, e) => s + (e.minutes ?? 0), 0);
  const items = [...o.milestones, ...o.tasks].filter((i) => i.done && i.doneAt && inWeek(i.doneAt)).length;
  const amount = o.metric === "days" ? new Set(entries.map((e) => e.day)).size : entries.reduce((s, e) => s + e.amount, 0);
  return [
    amount && o.metric !== "checklist" ? `+${formatAmount(o, amount)}` : null,
    items ? `+${plural(items, "item", "itens")}` : null,
    minutes ? formatMinutes(minutes) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Meta aberta, já começada, sem nenhum avanço nos últimos 7 dias. */
const STALLED_DAYS = 7;

export function weekReview(list: Objective[], monday: string, today: string) {
  const now = weekTotals(list, monday);
  const before = weekTotals(list, addDaysISO(monday, -7));
  const ref = now.sunday < today ? now.sunday : today;
  const stalled = list.flatMap((o) => {
    const end = completedDay(o);
    if (end && end <= ref) return [];
    if (objectiveProgress(o) >= 100) return [];
    const last = activityDays(o).filter((d) => d <= ref).reduce((a, b) => (a > b ? a : b), startOf(o));
    const idle = diffDays(last, ref);
    return idle >= STALLED_DAYS ? [{ objective: o, idle }] : [];
  });
  return {
    sunday: now.sunday,
    studyByDay: now.studyByDay,
    study: [now.studyMinutes, before.studyMinutes] as const,
    activeDays: [now.activeDays, before.activeDays] as const,
    moved: [now.moved.length, before.moved.length] as const,
    changes: now.moved.map((o) => ({ objective: o, label: changeLabel(o, now.inWeek) })),
    stalled,
  };
}

/** Semanas (dom→sáb) que cobrem o ano, com o nº de avanços em cada dia. */
export function consistency(list: Objective[], year: number) {
  const counts = new Map<string, number>();
  for (const d of list.flatMap(activityDays)) counts.set(d, (counts.get(d) ?? 0) + 1);
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  const start = addDaysISO(first, -parseISODate(first).getUTCDay());
  const weeks: { day: string; count: number }[][] = [];
  let active = 0;
  let records = 0;
  let streak = 0;
  let best = 0;
  for (let d = start, i = 0; d <= last; d = addDaysISO(d, 1), i++) {
    const count = counts.get(d) ?? 0;
    if (i % 7 === 0) weeks.push([]);
    weeks[weeks.length - 1].push({ day: d, count });
    records += count;
    if (count) active++;
    streak = count ? streak + 1 : 0;
    best = Math.max(best, streak);
  }
  return { weeks, active, records, best };
}
