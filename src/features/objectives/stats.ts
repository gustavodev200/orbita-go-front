import type { Objective, ObjectiveArea } from "@/lib/api/schemas";
import { addDaysISO, addMonthsISO, diffDays, parseISODate, todayISO } from "@/lib/dates";
import { AREAS, formatAmount, formatMinutes, objectiveProgress, plural, shortDay, unitKind } from "./catalog";

// Contas do painel de metas. Tudo puro: recebe as metas e "hoje", devolve números.

export const startOf = (o: Objective) => o.startDate ?? todayISO(new Date(o.createdAt));
const completedDay = (o: Objective) => (o.completed && o.completedAt ? todayISO(new Date(o.completedAt)) : null);
const clamp = (n: number) => Math.max(0, Math.min(100, n));
const mean = (ns: number[]) => (ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : 0);

export const isLevel = (o: Objective) => o.kind === "level";
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Alvo na unidade da meta; em checklist, o tamanho da lista. */
export const targetOf = (o: Objective) => (o.metric === "checklist" ? o.milestones.length + o.tasks.length : (o.target ?? 0));

/** Valor da meta no fim do dia `day`. */
export function valueAt(o: Objective, day: string): number {
  if (o.metric === "checklist") return [...o.milestones, ...o.tasks].filter((i) => i.done && (i.doneAt ?? startOf(o)) <= day).length;
  const entries = o.entries.filter((e) => e.day <= day);
  if (isLevel(o)) return entries.reduce((last, e) => (e.day >= last.day ? e : last), { day: "", amount: 0 }).amount;
  return round2(entries.reduce((s, e) => s + e.amount, 0));
}

/** Maior valor que a meta já teve: marco batido continua batido. */
export const peakOf = (o: Objective) => activityDays(o).reduce((max, day) => Math.max(max, valueAt(o, day)), 0);

/** % que a meta tinha no fim do dia `day` (sem arredondar, no máximo 100). */
export function progressAt(o: Objective, day: string): number {
  const end = completedDay(o);
  if (end && end <= day) return 100;
  const target = targetOf(o);
  return target ? clamp((valueAt(o, day) / target) * 100) : 0;
}

/**
 * % esperada em `day`; null = meta sem prazo. Linha reta do início ao prazo (o próprio
 * dia conta); em "valor atual", curva que começa devagar: 25% na metade do prazo.
 */
export function expectedAt(o: Objective, day: string): number | null {
  if (!o.deadline) return null;
  const start = startOf(o);
  if (day >= o.deadline) return 100;
  if (day < start) return 0;
  const f = (diffDays(start, day) + 1) / (diffDays(start, o.deadline) + 1);
  return clamp((isLevel(o) ? f * f : f) * 100);
}

export type PaceStatus = "done" | "ahead" | "on_track" | "attention" | "late" | "waiting" | "missed" | "no_deadline";

/** Abaixo de 3% do caminho ideal é cedo para comparar. */
const EARLY = 3;

/** Situação pela razão progresso ÷ ideal: ≥ 1,05 à frente, ≥ 0,9 no ritmo, ≥ 0,7 atenção, abaixo atrasada. */
export function statusOf(o: Objective, today: string): PaceStatus {
  const progress = progressAt(o, today);
  if (o.completed || objectiveProgress(o) >= 100) return "done";
  if (today < startOf(o)) return progress > 0 ? "ahead" : "waiting";
  const expected = expectedAt(o, today);
  if (expected === null) return "no_deadline";
  if (o.deadline && today > o.deadline) return "missed";
  if (expected < EARLY) return progress >= EARLY ? "ahead" : progress > 0 && progress >= expected * 0.9 ? "on_track" : "waiting";
  const ratio = progress / expected;
  return ratio >= 1.05 ? "ahead" : ratio >= 0.9 ? "on_track" : ratio >= 0.7 ? "attention" : "late";
}

/** Rodapé do card: onde a meta termina se o ritmo de hoje continuar. `percent` sai em negrito. */
export function projectionOf(o: Objective, today: string): { text: string; percent?: number } {
  const year = today.slice(0, 4);
  const progress = progressAt(o, today);
  if (statusOf(o, today) === "done") {
    const reached = activityDays(o).sort().find((d) => valueAt(o, d) >= targetOf(o));
    const day = completedDay(o) ?? reached;
    return { text: day ? `Batida em ${shortDay(day, year)}` : "Batida!" };
  }
  const start = startOf(o);
  if (today < start) return { text: progress > 0 ? `Adiantada: o ritmo conta a partir de ${shortDay(start, year)}` : `Começa em ${shortDay(start, year)}` };
  const expected = expectedAt(o, today);
  if (expected === null || !o.deadline) return { text: "Coloque um prazo para medir o ritmo" };
  if (today > o.deadline) return { text: "Fechou em", percent: Math.round(progress) };
  if (expected < EARLY) return { text: isLevel(o) ? "Cedo para projetar" : "Projeção após os primeiros dias" };
  return { text: `Projeção ${shortDay(o.deadline, year)}:`, percent: Math.round(((valueAt(o, today) / (targetOf(o) || 1)) * 10_000) / expected) };
}

/** Dia em que o ritmo ideal chega a essa fração do alvo. */
export function idealDate(o: Objective, share: number): string {
  const start = startOf(o);
  const days = diffDays(start, o.deadline ?? start) + 1;
  return addDaysISO(start, Math.max(0, Math.ceil((isLevel(o) ? Math.sqrt(share) : share) * days - 1e-6) - 1));
}

export type Plan = { state: "todo" | "ok" | "wait"; rank: number; text: string; partial?: string };

/**
 * O que fazer agora para ficar no ritmo. Divide o que falta pelos dias que restam:
 * atraso se espalha, não vira cobrança de um dia só. null = nada a cobrar.
 */
export function planFor(o: Objective, day: string): Plan | null {
  const target = targetOf(o);
  const value = valueAt(o, day);
  if (o.completed || !target || !o.deadline || value >= target || day > o.deadline) return null;
  const start = startOf(o);
  const year = day.slice(0, 4);
  const date = (d: string) => shortDay(d, year);
  if (day < start) return { state: "wait", rank: 5, text: `Começa em ${date(start)}` };
  const endOf = (d: string) => (d > o.deadline! ? o.deadline! : d);
  const monthEnd = addDaysISO(addMonthsISO(`${day.slice(0, 7)}-01`, 1), -1);

  if (isLevel(o)) {
    const next = o.marks.find((m) => m > value);
    if (next) {
      const when = idealDate(o, next / target);
      return { state: "todo", rank: 3, text: `Chegar a ${formatAmount(o, next)} ${when < day ? "o quanto antes" : `até ${date(when)}`}` };
    }
    const end = endOf(monthEnd);
    const unit = o.metric === "money" ? 100 : 1;
    const goal = Math.min(target, Math.ceil((((expectedAt(o, end) ?? 0) / 100) * target) / unit) * unit);
    return value >= goal
      ? { state: "ok", rank: 4, text: `Acima da curva até ${date(end)}` }
      : { state: "todo", rank: 3, text: `Chegar a ${formatAmount(o, goal)} até ${date(end)}` };
  }

  const kind = unitKind(o);
  const money = o.metric === "money";
  const time = kind === "h" || kind === "min";
  const whole = !money && !time && kind !== "km" && Number.isInteger(target) && o.entries.every((e) => Number.isInteger(e.amount));
  const left = target - value;
  const rate = left / (diffDays(day, o.deadline) + 1);

  // Poucas unidades no período: vale mais o prazo da próxima.
  if (whole && rate < 1 / 7) {
    const next = Math.floor(value) + 1;
    let when = idealDate(o, next / target);
    if (when < day) when = addDaysISO(day, Math.max(0, Math.ceil((next - value) / rate) - 1));
    return { state: "todo", rank: 3, text: target === 1 ? `Concluir até ${date(when)}` : `${next}º de ${formatAmount(o, target)} até ${date(when)}` };
  }

  const monday = mondayOf(day);
  const [from, to, label, rank] = money
    ? [`${day.slice(0, 7)}-01`, monthEnd, "neste mês", 2]
    : time || (whole && rate >= 0.95)
      ? [day, day, "hoje", 0]
      : [monday, addDaysISO(monday, 6), "nesta semana", 1];
  const a = from < start ? start : from;
  const b = endOf(to);
  const base = valueAt(o, addDaysISO(a, -1));
  const done = value - base;
  let plan = ((target - base) / (diffDays(a, o.deadline) + 1)) * (diffDays(a, b) + 1);
  if (kind === "days") plan = Math.min(plan, diffDays(day, b) + 1 + done);
  if (money) plan = Math.ceil(plan / 100 - 1e-6) * 100;
  else if (whole || kind === "min") plan = Math.ceil(plan - 1e-6);
  const need = Math.min(left, plan - done);
  if (need <= (kind === "h" ? 0.008 : 1e-6)) return { state: "ok", rank: 4, text: `Feito ${label}` };
  const show = (n: number) => (time ? formatMinutes(kind === "h" ? n * 60 : n) : formatAmount(o, whole || money ? n : Math.ceil(n * 10 - 1e-6) / 10));
  return { state: "todo", rank, text: `${show(need)} ${label}`, partial: done > 0 ? `já fez ${show(done)}` : undefined };
}

/** Painel "Hoje": antes da primeira meta começar, mostra como será o primeiro dia. */
export function todayPlan(list: Objective[], today: string) {
  const open = list.filter((o) => !o.completed && o.deadline && o.deadline >= today);
  const first = open.map(startOf).sort()[0] ?? today;
  const day = first > today ? first : today;
  const rows = open
    .flatMap((o) => {
      const plan = planFor(o, day);
      return plan ? [{ objective: o, plan }] : [];
    })
    .sort((a, b) => a.plan.rank - b.plan.rank);
  const active = rows.filter((r) => r.plan.state !== "wait");
  return { day, preview: day !== today, rows, active: active.length, ok: active.filter((r) => r.plan.state === "ok").length };
}

/** Marcos sugeridos: 25/50/75% do alvo; em "valor atual", 10/30/60%. */
export function suggestMarks(target: number, level: boolean): number[] {
  if (!(target > 1)) return [];
  const round = (n: number) => (target >= 3 ? Math.round(n) : round2(n));
  return [...new Set((level ? [0.1, 0.3, 0.6] : [0.25, 0.5, 0.75]).map((p) => round(target * p)))].filter((n) => n > 0 && n < target);
}

/** "100; 300; 1.000" → [100, 300, 1000]; null = texto inválido. */
export function parseMarks(text: string): number[] | null {
  const out = text
    .split(/[;,\s]+/)
    .map((t) => t.replace(/^R\$/i, ""))
    .filter(Boolean)
    .map((t) => (/^\d{1,3}(\.\d{3})+$/.test(t) ? Number(t.replace(/\./g, "")) : Number(t)));
  if (out.some((n) => !Number.isFinite(n) || n <= 0)) return null;
  return [...new Set(out)].sort((a, b) => a - b);
}

/** Degraus do minigráfico: valor em cada dia com registro, do começo até hoje. */
export function sparkPoints(o: Objective, today: string): { day: string; value: number }[] {
  const days = [...new Set(activityDays(o))].filter((d) => d <= today).sort();
  if (!days.length) return [];
  const from = days[0] < startOf(o) ? days[0] : startOf(o) < today ? startOf(o) : today;
  return [{ day: from, value: 0 }, ...days.map((day) => ({ day, value: valueAt(o, day) })), { day: today, value: valueAt(o, today) }];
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
    const status = statusOf(o, today);
    if (status === "done") count.done++;
    else if (status === "ahead" || status === "on_track") count.onTrack++;
    else if (status === "attention") count.attention++;
    else if (status === "late" || status === "missed") count.late++;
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

export function areaRows(goals: Objective[], today: string): { area: ObjectiveArea; label: string; color: string; count: number; progress: number; ideal: number | null }[] {
  return AREAS.flatMap((a) => {
    const own = goals.filter((o) => o.area === a.value);
    const ideals = own.map((o) => expectedAt(o, today)).filter((n) => n !== null);
    return own.length
      ? [
          {
            area: a.value,
            label: a.label,
            color: a.color,
            count: own.length,
            progress: mean(own.map((o) => progressAt(o, today))),
            ideal: ideals.length ? mean(ideals) : null,
          },
        ]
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

/** Minutos de estudo de um registro; em meta de horas/minutos, a própria quantidade é tempo. */
function studyOf(o: Objective, e: Objective["entries"][number]): number {
  const kind = isLevel(o) ? null : unitKind(o);
  return (e.minutes ?? 0) + (kind === "h" ? e.amount * 60 : kind === "min" ? e.amount : 0);
}

/** `timerDays`: ms por dia no timer. Timer e registro podem ser o mesmo estudo: vale o maior do dia. */
function weekTotals(list: Objective[], monday: string, timerDays: Record<string, number>) {
  const sunday = addDaysISO(monday, 6);
  const inWeek = (d: string) => d >= monday && d <= sunday;
  const studyByDay = Array.from({ length: 7 }, (_, i) => {
    const day = addDaysISO(monday, i);
    const logged = list
      .filter((o) => o.area === "learning" || o.area === "reading")
      .reduce((s, o) => s + o.entries.reduce((t, e) => t + (e.day === day ? studyOf(o, e) : 0), 0), 0);
    return { day, minutes: Math.round(Math.max(logged, (timerDays[day] ?? 0) / 60_000)) };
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

function changeLabel(o: Objective, monday: string, inWeek: (d: string) => boolean): string {
  const entries = o.entries.filter((e) => inWeek(e.day));
  const minutes = entries.reduce((s, e) => s + (e.minutes ?? 0), 0);
  const items = [...o.milestones, ...o.tasks].filter((i) => i.done && i.doneAt && inWeek(i.doneAt)).length;
  const amount = o.metric === "checklist" ? 0 : round2(valueAt(o, addDaysISO(monday, 6)) - valueAt(o, addDaysISO(monday, -1)));
  return [
    amount ? `${amount > 0 ? "+" : "−"}${formatAmount(o, Math.abs(amount))}` : null,
    items ? `+${plural(items, "item", "itens")}` : null,
    minutes ? formatMinutes(minutes) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Meta aberta, já começada, sem nenhum avanço nos últimos 7 dias. */
const STALLED_DAYS = 7;

export function weekReview(list: Objective[], monday: string, today: string, timerDays: Record<string, number> = {}) {
  const now = weekTotals(list, monday, timerDays);
  const before = weekTotals(list, addDaysISO(monday, -7), timerDays);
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
    changes: now.moved.map((o) => ({ objective: o, label: changeLabel(o, monday, now.inWeek) })),
    stalled,
  };
}

/** Semanas (dom→sáb) que cobrem o ano, com o nº de avanços em cada dia. */
export function consistency(list: Objective[], year: number) {
  const counts = new Map<string, number>();
  for (const d of list.flatMap(activityDays)) counts.set(d, (counts.get(d) ?? 0) + 1);
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  // Quem começou em dezembro vê esses dias também.
  const early = [...counts.keys()].filter((d) => d >= `${year - 1}-12-01` && d < first).sort()[0] ?? first;
  const start = addDaysISO(early, -parseISODate(early).getUTCDay());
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
