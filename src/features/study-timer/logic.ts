import type { Objective, StudySession, StudyTimer } from "@/lib/api/schemas";
import { todayISO } from "@/lib/dates";
import { formatMinutes, unitKind } from "@/features/objectives/catalog";

// Regras do timer de estudo. Guarda o horário de início, não um contador: fechar o app
// não perde tempo. No Pomodoro só o foco conta, e o próximo foco espera um clique.

export const FOCUS_MS = 25 * 60_000;
export const BREAK_MS = 5 * 60_000;

export const EMPTY_TIMER: StudyTimer = {
  mode: "free",
  startedAt: 0,
  firstAt: 0,
  accumulated: 0,
  cycles: 0,
  breakUntil: 0,
  objectiveId: null,
  sessions: [],
  days: {},
};
const STOPPED = { startedAt: 0, firstAt: 0, accumulated: 0, cycles: 0, breakUntil: 0 };

export const elapsedMs = (t: StudyTimer, now: number) => t.accumulated + (t.startedAt ? Math.max(0, now - t.startedAt) : 0);
export const isActive = (t: StudyTimer) => t.startedAt > 0 || t.accumulated > 0;
export const onBreak = (t: StudyTimer, now: number) => t.mode === "pomodoro" && t.breakUntil > now;
/** Ms até o fim do foco atual. */
export const focusLeft = (t: StudyTimer, now: number) => FOCUS_MS - (elapsedMs(t, now) - t.cycles * FOCUS_MS);

/** Fecha o foco ou a pausa que já terminou, inclusive com o app fechado. Mesmo objeto = nada mudou. */
export function settle(t: StudyTimer, now: number): StudyTimer {
  if (t.mode !== "pomodoro") return t;
  if (t.startedAt && focusLeft(t, now) <= 0) {
    const total = (t.cycles + 1) * FOCUS_MS;
    const breakUntil = t.startedAt + (total - t.accumulated) + BREAK_MS;
    return { ...t, accumulated: total, startedAt: 0, cycles: t.cycles + 1, breakUntil: breakUntil > now ? breakUntil : 0 };
  }
  return t.breakUntil && t.breakUntil <= now ? { ...t, breakUntil: 0 } : t;
}

/** Iniciar, pausar, continuar ou pular a pausa. */
export function toggle(timer: StudyTimer, now: number): StudyTimer {
  const t = settle(timer, now);
  if (t.startedAt) return { ...t, accumulated: elapsedMs(t, now), startedAt: 0 };
  return { ...t, firstAt: t.accumulated ? t.firstAt : now, startedAt: now, breakUntil: 0 };
}

/** Finalizar: vira sessão a registrar e soma no dia em que começou. */
export function finish(timer: StudyTimer, now: number, id: string): StudyTimer {
  const t = settle(timer, now);
  const ms = Math.round(elapsedMs(t, now));
  if (!ms) return { ...t, ...STOPPED };
  const at = t.firstAt || now;
  const day = todayISO(new Date(at));
  return {
    ...t,
    ...STOPPED,
    sessions: [...t.sessions, { id, at, ms, objectiveId: t.objectiveId }],
    days: { ...t.days, [day]: (t.days[day] ?? 0) + ms },
  };
}

/** Sessão registrada: sai da lista, o tempo do dia continua. */
export const dropSession = (t: StudyTimer, id: string): StudyTimer => ({ ...t, sessions: t.sessions.filter((s) => s.id !== id) });

/** Sessão apagada: não conta mais como estudo. */
export function deleteSession(t: StudyTimer, id: string): StudyTimer {
  const s = t.sessions.find((x) => x.id === id);
  if (!s) return t;
  const day = todayISO(new Date(s.at));
  const days = { ...t.days, [day]: Math.max(0, (t.days[day] ?? 0) - s.ms) };
  if (!days[day]) delete days[day];
  return dropSession({ ...t, days }, id);
}

/** Quanto a sessão vale na unidade da meta; `amount` vazio = a pessoa digita. */
export function amountForSession(o: Objective, s: StudySession): { amount: string; note: string } {
  if (o.kind === "level") return { amount: "", note: "Esta meta guarda o valor atual: digite o valor de agora." };
  const kind = unitKind(o);
  if (kind === "h") return { amount: (s.ms / 3_600_000).toLocaleString("pt-BR", { maximumFractionDigits: 2, useGrouping: false }), note: "" };
  if (kind === "min") return { amount: String(Math.round(s.ms / 60_000)), note: "" };
  if (kind === "days") {
    const day = todayISO(new Date(s.at));
    return o.entries.some((e) => e.day === day && e.amount > 0)
      ? { amount: "0", note: "Este dia já está contado, então só o tempo é somado." }
      : { amount: "1", note: "Vale 1 dia, com o tempo já preenchido." };
  }
  return { amount: "", note: "Digite quanto você avançou." };
}

export const human = (ms: number) => (ms >= 30_000 ? formatMinutes(ms / 60_000) : "menos de 1 min");

const pad = (n: number) => String(n).padStart(2, "0");
function clock(t: StudyTimer, now: number): string {
  if (t.mode === "free") {
    const s = Math.floor(elapsedMs(t, now) / 1000);
    return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
  }
  const s = Math.ceil(Math.max(0, onBreak(t, now) ? t.breakUntil - now : focusLeft(t, now)) / 1000);
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}

/** Tudo que o relógio mostra, na tela e na janela flutuante. */
export function faceOf(t: StudyTimer, now: number) {
  const running = t.startedAt > 0;
  const active = isActive(t);
  const resting = onBreak(t, now);
  const pomodoro = t.mode === "pomodoro";
  const between = pomodoro && active && !running && !resting && elapsedMs(t, now) === t.cycles * FOCUS_MS;
  return {
    clock: clock(t, now),
    running,
    active,
    resting,
    state: resting
      ? "Pausa: levante, beba água"
      : running
        ? pomodoro
          ? `Foco ${t.cycles + 1}`
          : "Estudando"
        : between
          ? "Pausa terminou"
          : active
            ? "Pausado"
            : "Pronto para começar",
    action: running ? "Pausar" : resting ? "Pular pausa" : between ? `Iniciar foco ${t.cycles + 1}` : active ? "Continuar" : "Iniciar",
    total: pomodoro
      ? `${t.cycles} ${t.cycles === 1 ? "foco completo" : "focos completos"} · ${elapsedMs(t, now) ? human(elapsedMs(t, now)) : "0 min"} de foco`
      : null,
  };
}
