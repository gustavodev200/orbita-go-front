import { describe, expect, it } from "vitest";

import { BREAK_MS, EMPTY_TIMER, FOCUS_MS, amountForSession, deleteSession, dropSession, faceOf, finish, settle, toggle } from "@/features/study-timer/logic";
import { objectiveSchema } from "@/lib/api/schemas";

const t0 = Date.parse("2027-01-02T15:00:00Z");
const min = 60_000;
const pomodoro = { ...EMPTY_TIMER, mode: "pomodoro" as const };

describe("livre", () => {
  it("pausa, continua e vira sessão no dia em que começou", () => {
    let t = toggle({ ...EMPTY_TIMER, objectiveId: "a" }, t0);
    expect(faceOf(t, t0 + 61_000)).toMatchObject({ clock: "00:01:01", state: "Estudando", action: "Pausar" });
    t = toggle(t, t0 + 10 * min);
    expect(faceOf(t, t0 + 99 * min)).toMatchObject({ clock: "00:10:00", state: "Pausado", action: "Continuar" });
    t = toggle(t, t0 + 20 * min);
    t = finish(t, t0 + 25 * min, "s1");
    expect(t).toMatchObject({ startedAt: 0, accumulated: 0, sessions: [{ id: "s1", at: t0, ms: 15 * min, objectiveId: "a" }], days: { "2027-01-02": 15 * min } });
    expect(dropSession(t, "s1")).toMatchObject({ sessions: [], days: { "2027-01-02": 15 * min } });
    expect(deleteSession(t, "s1")).toMatchObject({ sessions: [], days: {} });
  });
});

describe("pomodoro", () => {
  it("só o foco conta, mesmo com o app fechado, e o próximo espera um clique", () => {
    const t = toggle(pomodoro, t0);
    expect(settle(t, t0 + FOCUS_MS - 1)).toBe(t);
    const rest = settle(t, t0 + FOCUS_MS + min);
    expect(rest).toMatchObject({ startedAt: 0, cycles: 1, accumulated: FOCUS_MS, breakUntil: t0 + FOCUS_MS + BREAK_MS });
    expect(faceOf(rest, t0 + FOCUS_MS + min)).toMatchObject({ resting: true, clock: "04:00", action: "Pular pausa" });
    const later = settle(t, t0 + 600 * min);
    expect(later).toMatchObject({ cycles: 1, accumulated: FOCUS_MS, breakUntil: 0 });
    expect(faceOf(later, t0 + 600 * min)).toMatchObject({ state: "Pausa terminou", action: "Iniciar foco 2", clock: "25:00" });
    expect(finish(t, t0 + 600 * min, "s").sessions[0].ms).toBe(FOCUS_MS);
  });
});

describe("sessão na unidade da meta", () => {
  const goal = (extra: object) =>
    objectiveSchema.parse({ id: "o", title: "M", horizon: "medium", icon: "flag", color: "#FF6A1F", completed: false, createdAt: "2026-12-20T12:00:00Z", progress: 0, target: 80, ...extra });
  const s = { id: "s", at: t0, ms: 90 * min, objectiveId: "o" };
  it("horas, minutos, dias e o resto", () => {
    expect(amountForSession(goal({ metric: "count", unit: "h" }), s).amount).toBe("1,5");
    expect(amountForSession(goal({ metric: "count", unit: "minutos" }), s).amount).toBe("90");
    expect(amountForSession(goal({ metric: "days" }), s).amount).toBe("1");
    expect(amountForSession(goal({ metric: "days", entries: [{ id: "e", day: "2027-01-02", amount: 1 }] }), s).amount).toBe("0");
    expect(amountForSession(goal({ metric: "count", unit: "livros" }), s).amount).toBe("");
    expect(amountForSession(goal({ metric: "count", unit: "h", kind: "level" }), s).amount).toBe("");
  });
});
