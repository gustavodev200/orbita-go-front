import { describe, expect, it } from "vitest";

import { formatAmount, formatMinutes, objectiveProgress, shortDay } from "@/features/objectives/catalog";
import { consistency, defaultYear, expectedAt, inYear, mondayOf, paceOf, paceSeries, progressAt, savingsPlan, weekReview, yearClock, yearSummary } from "@/features/objectives/stats";
import { objectiveSchema, type Objective } from "@/lib/api/schemas";

function goal(extra: Partial<Objective> = {}): Objective {
  return objectiveSchema.parse({
    id: extra.id ?? "o",
    title: "Meta",
    horizon: "medium",
    icon: "flag",
    color: "#FF6A1F",
    completed: false,
    createdAt: "2026-12-20T12:00:00.000Z",
    progress: 0,
    startDate: "2027-01-01",
    deadline: "2027-12-31",
    ...extra,
  });
}
const entry = (day: string, amount = 1, minutes: number | null = null) => ({ id: day + amount, day, amount, minutes, note: null });

describe("contrato", () => {
  it("resposta antiga da API (sem os campos novos) ainda é aceita", () => {
    const o = goal({ startDate: undefined });
    expect(o).toMatchObject({ area: "personal", metric: "checklist", entries: [], current: 0 });
  });
});

describe("progresso e ritmo", () => {
  it("dinheiro soma até o dia e limita a 100", () => {
    const o = goal({ metric: "money", target: 1000, entries: [entry("2027-01-05", 250), entry("2027-02-01", 2000)] });
    expect(progressAt(o, "2027-01-04")).toBe(0);
    expect(progressAt(o, "2027-01-05")).toBe(25);
    expect(progressAt(o, "2027-02-01")).toBe(100);
  });

  it("dias: mesmo dia conta uma vez", () => {
    const o = goal({ metric: "days", target: 4, entries: [entry("2027-01-01"), { ...entry("2027-01-01"), id: "b" }] });
    expect(progressAt(o, "2027-01-01")).toBe(25);
  });

  it("checklist usa a data em que o item foi marcado", () => {
    const o = goal({
      milestones: [
        { id: "a", title: "a", done: true, doneAt: "2027-03-01" },
        { id: "b", title: "b", done: false, doneAt: null },
      ],
    });
    expect(progressAt(o, "2027-02-28")).toBe(0);
    expect(progressAt(o, "2027-03-01")).toBe(50);
  });

  it("99,9% não vira 100% por arredondamento", () => {
    expect(objectiveProgress(goal({ metric: "money", target: 1000, current: 999 }))).toBe(99);
  });

  it("ritmo ideal vai de 0 no início a 100 no prazo", () => {
    const o = goal({ startDate: "2027-01-01", deadline: "2027-01-11" });
    expect(expectedAt(o, "2026-12-28")).toBe(0);
    expect(expectedAt(o, "2027-01-06")).toBe(50);
    expect(expectedAt(o, "2027-02-01")).toBe(100);
    expect(expectedAt(goal({ deadline: null }), "2027-01-06")).toBeNull();
  });

  it("situação da meta", () => {
    const o = (n: number, extra: Partial<Objective> = {}) =>
      goal({ metric: "count", target: 100, startDate: "2027-01-01", deadline: "2027-04-11", current: n, entries: n ? [entry("2027-01-01", n)] : [], ...extra });
    const mid = "2027-02-20"; // 50 de 100 dias
    expect(paceOf(o(0), "2026-12-28").status).toBe("waiting");
    expect(paceOf(o(1), "2027-01-01").status).toBe("on_track");
    expect(paceOf(o(60), mid).status).toBe("ahead");
    expect(paceOf(o(47), mid).status).toBe("on_track");
    expect(paceOf(o(35), mid).status).toBe("attention");
    expect(paceOf(o(10), mid).status).toBe("late");
    expect(paceOf(o(98), "2027-04-12").status).toBe("late");
    expect(paceOf(o(100), "2027-04-12").status).toBe("done");
    expect(paceOf(o(10, { deadline: null }), mid).status).toBe("no_deadline");
  });
});

describe("ano", () => {
  it("relógio antes, durante e depois do ano", () => {
    expect(yearClock(2027, "2026-12-28")).toMatchObject({ phase: "before", startsIn: 4, left: 365, weeksLeft: 53, pct: 0 });
    expect(yearClock(2027, "2027-12-31")).toMatchObject({ phase: "during", left: 1 });
    expect(yearClock(2027, "2028-01-01")).toMatchObject({ phase: "after", left: 0, pct: 100 });
  });

  it("no fim de dezembro abre no ano em que as metas vencem", () => {
    expect(defaultYear([goal()], "2026-12-28")).toBe(2027);
    expect(defaultYear([goal({ startDate: "2026-11-01", deadline: "2027-05-30" })], "2026-12-28")).toBe(2027);
    expect(defaultYear([goal({ startDate: "2026-11-01", deadline: "2027-05-30" })], "2026-11-20")).toBe(2026);
    expect(defaultYear([], "2026-12-28")).toBe(2026);
  });

  it("meta vencida sem concluir continua no ano atual; concluída antes, não", () => {
    const old = { startDate: "2026-01-01", deadline: "2026-06-01" };
    expect(inYear(goal(old), 2027, "2027-02-01")).toBe(true);
    expect(inYear(goal({ ...old, completed: true, completedAt: "2026-05-01T12:00:00Z" }), 2027, "2027-02-01")).toBe(false);
    expect(inYear(goal(), 2026, "2026-12-28")).toBe(false);
  });

  it("resumo conta quem saiu na frente", () => {
    const s = yearSummary([goal(), goal({ metric: "days", target: 80, current: 1, entries: [entry("2026-12-28")] })], "2026-12-28");
    expect(s).toMatchObject({ total: 2, onTrack: 1, done: 0, withProgress: 1 });
  });

  it("série: ideal o ano todo, real só até hoje", () => {
    const future = paceSeries([goal()], 2027, "2026-12-28");
    expect(future[0]).toMatchObject({ day: "2027-01-01", ideal: 0, actual: null });
    expect(future.at(-1)).toMatchObject({ day: "2027-12-31", ideal: 100, actual: null });
    const during = paceSeries([goal()], 2027, "2027-01-10");
    expect(during.filter((p) => p.actual !== null).map((p) => p.day)).toEqual(["2027-01-01", "2027-01-08", "2027-01-10"]);
    expect(paceSeries([goal({ deadline: null })], 2027, "2027-01-10")).toEqual([]);
  });
});

describe("quanto guardar", () => {
  it("divide o que falta pelos dias, contando do início se ainda não começou", () => {
    const p = savingsPlan({ target: 5_000_000, current: 0, start: "2027-01-01", deadline: "2027-12-31" }, "2026-12-28");
    expect(p).toMatchObject({ remaining: 5_000_000, days: 365, perDay: 13_699, perWeek: 95_891 });
    expect(p!.perDay * p!.days).toBeGreaterThanOrEqual(5_000_000);
  });

  it("no último dia pede só o que falta; vencida, batida ou sem prazo não tem plano", () => {
    const m = { target: 1000, current: 400, start: "2027-01-01", deadline: "2027-02-01" };
    expect(savingsPlan(m, "2027-02-01")).toMatchObject({ days: 1, perDay: 600, perWeek: 600, perMonth: 600 });
    expect(savingsPlan(m, "2027-02-02")).toBeNull();
    expect(savingsPlan({ ...m, current: 1000 }, "2027-01-10")).toBeNull();
    expect(savingsPlan({ ...m, deadline: null }, "2027-01-10")).toBeNull();
  });
});

describe("semana e constância", () => {
  const study = goal({ id: "en", area: "learning", metric: "days", target: 80, entries: [entry("2026-12-28", 1, 63)] });

  it("revisão da semana compara com a anterior", () => {
    expect(mondayOf("2027-01-03")).toBe("2026-12-28");
    const r = weekReview([study], "2026-12-28", "2026-12-28");
    expect(r).toMatchObject({ sunday: "2027-01-03", study: [63, 0], activeDays: [1, 0], moved: [1, 0], stalled: [] });
    expect(r.changes[0].label).toBe("+1 dia · 1 h 3 min");
    expect(weekReview([study], "2027-01-04", "2027-01-10").study).toEqual([0, 63]);
  });

  it("parada: 7 dias sem avanço depois de começar", () => {
    const o = goal({ startDate: "2027-01-01" });
    expect(weekReview([o], "2027-01-04", "2027-01-07").stalled).toEqual([]);
    expect(weekReview([o], "2027-01-04", "2027-01-08").stalled).toMatchObject([{ idle: 7 }]);
    expect(weekReview([o], "2026-12-21", "2026-12-28").stalled).toEqual([]);
  });

  it("mapa começa no domingo e acha a maior sequência", () => {
    const c = consistency([goal({ metric: "days", target: 9, entries: ["2027-01-01", "2027-01-02", "2027-01-05"].map((d) => entry(d)) })], 2027);
    expect(c.weeks[0][0].day).toBe("2026-12-27");
    expect(c).toMatchObject({ active: 3, records: 3, best: 2 });
  });
});

describe("rótulos", () => {
  it("formata valores, tempo e datas", () => {
    expect(formatAmount({ metric: "days", unit: null }, 1)).toBe("1 dia");
    expect(formatAmount({ metric: "money", unit: null }, 5_000_000)).toBe("R$ 50.000");
    expect(formatAmount({ metric: "count", unit: "livros" }, 3)).toBe("3 livros");
    expect(formatMinutes(63)).toBe("1 h 3 min");
    expect(shortDay("2027-03-31")).toBe("31 mar");
  });
});
