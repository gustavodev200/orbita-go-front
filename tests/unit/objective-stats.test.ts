import { describe, expect, it } from "vitest";

import { formatAmount, formatMinutes, objectiveProgress, parseDecimal, shortDay } from "@/features/objectives/catalog";
import { consistency, defaultYear, expectedAt, inYear, mondayOf, parseMarks, planFor, projectionOf, paceSeries, progressAt, savingsPlan, sparkPoints, statusOf, suggestMarks, todayPlan, valueAt, weekReview, yearClock, yearSummary } from "@/features/objectives/stats";
import { readBackup } from "@/features/objectives/backup";
import { achievement } from "@/features/objectives/celebrate";
import { freshItems, parseItems } from "@/features/objectives/list-items";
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

  it("dias: 2º registro do dia vale 0 e guarda só o tempo", () => {
    const o = goal({ metric: "days", target: 4, entries: [entry("2027-01-01"), entry("2027-01-01", 0, 30)] });
    expect(progressAt(o, "2027-01-01")).toBe(25);
  });

  it("checklist usa a data em que o item foi marcado", () => {
    const o = goal({
      milestones: [
        { id: "a", title: "a", url: null, done: true, doneAt: "2027-03-01", entryId: null, page: null, pages: null },
        { id: "b", title: "b", url: null, done: false, doneAt: null, entryId: null, page: null, pages: null },
      ],
    });
    expect(progressAt(o, "2027-02-28")).toBe(0);
    expect(progressAt(o, "2027-03-01")).toBe(50);
  });

  it("99,9% não vira 100% por arredondamento", () => {
    expect(objectiveProgress(goal({ metric: "money", target: 1000, current: 999 }))).toBe(99);
  });

  it("ritmo ideal conta o próprio dia e chega a 100 no prazo", () => {
    const o = goal({ startDate: "2027-01-01", deadline: "2027-01-10" });
    expect(expectedAt(o, "2026-12-28")).toBe(0);
    expect(expectedAt(o, "2027-01-01")).toBe(10);
    expect(expectedAt(o, "2027-01-05")).toBe(50);
    expect(expectedAt({ ...o, kind: "level" }, "2027-01-05")).toBe(25);
    expect(expectedAt(o, "2027-02-01")).toBe(100);
    expect(expectedAt(goal({ deadline: null }), "2027-01-06")).toBeNull();
  });

  it("situação da meta", () => {
    const o = (n: number, extra: Partial<Objective> = {}) =>
      goal({ metric: "count", target: 100, startDate: "2027-01-01", deadline: "2027-04-10", current: n, entries: n ? [entry("2027-01-01", n)] : [], ...extra });
    const mid = "2027-02-19"; // 50º de 100 dias
    expect(statusOf(o(0), "2026-12-28")).toBe("waiting");
    expect(statusOf(o(0), "2027-01-02")).toBe("waiting");
    expect(statusOf(o(1), "2027-01-01")).toBe("on_track");
    expect(statusOf(o(5), "2027-01-01")).toBe("ahead");
    expect(statusOf(o(60), mid)).toBe("ahead");
    expect(statusOf(o(47), mid)).toBe("on_track");
    expect(statusOf(o(35), mid)).toBe("attention");
    expect(statusOf(o(10), mid)).toBe("late");
    expect(statusOf(o(98), "2027-04-12")).toBe("missed");
    expect(statusOf(o(100), "2027-04-12")).toBe("done");
    expect(statusOf(o(10, { deadline: null }), mid)).toBe("no_deadline");
    expect(projectionOf(o(60), mid)).toEqual({ text: "Projeção 10 abr:", percent: 120 });
    expect(projectionOf(o(0), "2027-01-02").text).toBe("Projeção após os primeiros dias");
    expect(projectionOf(o(40), "2027-04-12")).toEqual({ text: "Fechou em", percent: 40 });
    expect(projectionOf(o(100), mid).text).toBe("Batida em 1 jan");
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
    expect(future[0]).toMatchObject({ day: "2027-01-01", actual: null });
    expect(future[0].ideal).toBeCloseTo(100 / 365);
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

describe("valor atual e marcos", () => {
  const mrr = goal({ metric: "money", kind: "level", target: 100_000, marks: [10_000, 30_000], entries: [entry("2027-02-01", 8_000), entry("2027-01-10", 12_000)] });

  it("vale o último registro; marco batido continua batido", () => {
    expect(valueAt(mrr, "2027-01-31")).toBe(12_000);
    expect(valueAt(mrr, "2027-02-02")).toBe(8_000);
    expect(sparkPoints(mrr, "2027-02-03").map((p) => p.value)).toEqual([0, 12_000, 8_000, 8_000]);
  });

  it("lê e sugere marcos", () => {
    expect(parseMarks("600; 100, 1.000 R$300")).toEqual([100, 300, 600, 1000]);
    expect(parseMarks("10; abc")).toBeNull();
    expect(suggestMarks(50_000, false)).toEqual([12_500, 25_000, 37_500]);
    expect(suggestMarks(1000, true)).toEqual([100, 300, 600]);
    expect(suggestMarks(1, false)).toEqual([]);
  });

  it("comemora ao cruzar marco ou alvo, uma vez só", () => {
    const at = (n: number) => goal({ metric: "count", unit: "livros", target: 10, marks: [5], current: n, entries: n ? [entry("2027-01-05", n)] : [] });
    expect(achievement(at(4), at(5))).toBe('Marco batido: 5 livros em "Meta"');
    expect(achievement(at(5), at(6))).toBeNull();
    expect(achievement(at(6), at(10))).toBe("Meta batida: Meta!");
    expect(achievement(at(6), at(4))).toBeNull();
  });
});

describe("hoje", () => {
  const day = "2027-01-06"; // quarta
  it("dias quase diários: hoje; feito some da cobrança", () => {
    const o = goal({ metric: "days", target: 365 });
    expect(planFor(o, "2027-01-01")).toMatchObject({ state: "todo", text: "1 dia hoje" });
    expect(planFor({ ...o, entries: [entry("2027-01-01")] }, "2027-01-01")).toMatchObject({ state: "ok", text: "Feito hoje" });
  });

  it("dinheiro: por mês, arredondado para cima em reais", () => {
    const o = goal({ metric: "money", target: 5_000_000, entries: [entry("2027-01-02", 100_000)] });
    expect(planFor(o, day)).toMatchObject({ text: "R$ 3.247 neste mês", partial: "já fez R$ 1.000" });
  });

  it("horas viram tempo; semana divide o que falta", () => {
    expect(planFor(goal({ metric: "count", unit: "h", target: 365 }), "2027-01-01")?.text).toBe("1 h hoje");
    expect(planFor(goal({ metric: "days", target: 80 }), day)?.text).toBe("2 dias nesta semana");
  });

  it("poucas unidades: prazo da próxima", () => {
    expect(planFor(goal({ metric: "count", unit: "livros", target: 24 }), "2027-01-01")?.text).toBe("1º de 24 livros até 16 jan");
  });

  it("valor atual: próximo marco, senão a curva do mês", () => {
    const o = goal({ metric: "money", kind: "level", target: 1_000_000, marks: [250_000] });
    expect(planFor(o, day)?.text).toBe("Chegar a R$ 2.500 até 2 jul");
    expect(planFor({ ...o, marks: [] }, day)?.text).toBe("Chegar a R$ 73 até 31 jan");
  });

  it("antes de começar mostra o primeiro dia; sem prazo ou vencida fica fora", () => {
    const p = todayPlan([goal({ metric: "days", target: 365 }), goal({ id: "b", deadline: null, metric: "days", target: 5 })], "2026-12-28");
    expect(p).toMatchObject({ day: "2027-01-01", preview: true, active: 1, ok: 0 });
    expect(p.rows).toHaveLength(1);
    expect(todayPlan([goal({ metric: "days", target: 365, deadline: "2027-01-02" })], day).rows).toEqual([]);
  });
});

describe("lista com links", () => {
  it("lê nome, link ou os dois e ignora repetidos", () => {
    expect(parseItems("1. Duna: https://www.exemplo.com/duna\n- Ubik\n\nhttps://blog.com/como-aprender-ingles.html")).toEqual([
      { title: "Duna", url: "https://www.exemplo.com/duna" },
      { title: "Ubik", url: null },
      { title: "Como aprender ingles", url: "https://blog.com/como-aprender-ingles.html" },
    ]);
    expect(parseItems("javascript:alert(1)")).toEqual([{ title: "javascript:alert(1)", url: null }]);
    expect(freshItems([{ title: "ubik", url: null }], "Ubik\nDuna\nduna")).toEqual({ fresh: [{ title: "Duna", url: null }], repeated: 2 });
  });
});

describe("backup", () => {
  it("recusa outros arquivos e lê o do Metas 2027, de acumulado para soma do dia", () => {
    expect(readBackup("{}")).toBeNull();
    expect(readBackup("oi")).toBeNull();
    const old = { title: "Juntar 50k", category: "financas", unit: "R$", target: 50_000, kind: "sum", milestones: [10_000], start: "", end: "", entries: [{ date: "2027-01-01", value: 100.5 }, { date: "2027-01-02", value: 300 }], links: [] };
    const days = { title: "Inglês", category: "aprendizado", unit: "dias", target: 80, start: "2026-12-30", entries: [{ date: "2026-12-30", value: 1, min: 63 }], links: [{ title: "Aula", url: "https://x.com/", done: "2026-12-30" }] };
    const b = readBackup(JSON.stringify({ app: "metas-2027", goals: [old, days] }))!;
    expect(b.mode).toBe("merge");
    expect(b.objectives[0]).toMatchObject({ area: "finance", metric: "money", target: 5_000_000, marks: [1_000_000], startDate: "2027-01-01", deadline: "2027-12-31", entries: [{ amount: 10_050 }, { amount: 19_950 }] });
    expect(b.objectives[1]).toMatchObject({ metric: "days", unit: null, entries: [{ amount: 1, minutes: 63 }], milestones: [{ done: true, doneAt: "2026-12-30" }] });
  });
});

describe("rótulos", () => {
  it("lê números em pt-BR", () => {
    expect(["7,35", "1.234,5", "7.5", "1.000", "R$ 2.500,00", "-3", "−2"].map(parseDecimal)).toEqual([7.35, 1234.5, 7.5, 1000, 2500, -3, -2]);
    expect(["", "abc", "1,2,3"].map(parseDecimal)).toEqual([NaN, NaN, NaN]);
    expect(formatAmount({ metric: "count", unit: "livros" }, 1)).toBe("1 livro");
    expect(formatAmount({ metric: "count", unit: "km" }, 7.35)).toBe("7,35 km");
  });

  it("formata valores, tempo e datas", () => {
    expect(formatAmount({ metric: "days", unit: null }, 1)).toBe("1 dia");
    expect(formatAmount({ metric: "money", unit: null }, 5_000_000)).toBe("R$ 50.000");
    expect(formatAmount({ metric: "count", unit: "livros" }, 3)).toBe("3 livros");
    expect(formatMinutes(63)).toBe("1 h 3 min");
    expect(shortDay("2027-03-31")).toBe("31 mar");
  });
});
