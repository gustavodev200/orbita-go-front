import type { Objective, StudyTimer } from "@/lib/api/schemas";
import { areaOf } from "./catalog";

const APP = "orbita-metas";

/** Baixa metas, histórico e sessões do timer num arquivo só. */
export function downloadBackup(objectives: Objective[], timer: StudyTimer | undefined, today: string) {
  const data = {
    app: APP,
    version: 1,
    exportedAt: new Date().toISOString(),
    objectives,
    timer: timer ? { sessions: timer.sessions, days: timer.days } : null,
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `orbita-metas-${today}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export type Backup = {
  objectives: unknown[];
  timer: Pick<StudyTimer, "sessions" | "days"> | null;
  /** `merge`: arquivo do app Metas 2027, que só acrescenta. */
  mode: "replace" | "merge";
};

type Old = Record<string, unknown>;
const OLD_AREAS: Record<string, Objective["area"]> = {
  saude: "health",
  financas: "finance",
  carreira: "career",
  aprendizado: "learning",
  pessoal: "personal",
  casa: "home",
};

/** Meta do app Metas 2027 (`artifact`/Electron) no formato do órbitaGO. */
function fromMetas2027(g: Old): unknown {
  const unit = String(g.unit ?? "").trim();
  const money = unit === "R$";
  const days = /^dias?$/i.test(unit);
  const level = g.kind === "level" && !days;
  const scale = (n: unknown) => Math.round(Number(n) * (money ? 100 : days ? 1 : 100)) / (money || days ? 1 : 100);
  const area = OLD_AREAS[String(g.category)] ?? "personal";
  // Lá o registro guarda o acumulado; aqui, quanto somou no dia.
  let last = 0;
  const entries = ((g.entries as Old[] | undefined) ?? []).map((e, i) => {
    const value = scale(e.value);
    const amount = level ? value : Math.round((value - last) * 100) / 100;
    last = value;
    return { id: String(i), day: e.date, amount, minutes: e.min ? Math.round(Number(e.min)) : null, note: null };
  });
  const day = (v: unknown, fallback: string) => (typeof v === "string" && v ? v : fallback);
  return {
    title: String(g.title ?? "").slice(0, 100),
    why: null,
    expectedResult: null,
    horizon: "medium",
    area,
    metric: money ? "money" : days ? "days" : "count",
    kind: level ? "level" : "sum",
    target: scale(g.target),
    marks: ((g.milestones as unknown[] | undefined) ?? []).map(scale),
    countItems: g.linkCount !== false,
    unit: money || days ? null : unit || null,
    startDate: day(g.start, "2027-01-01"),
    deadline: day(g.end, "2027-12-31"),
    icon: areaOf(area).icon,
    color: "#FF6A1F",
    completedAt: null,
    entries,
    milestones: ((g.links as Old[] | undefined) ?? []).map((l) => ({
      title: String(l.title ?? "").slice(0, 120),
      url: l.url || null,
      done: !!l.done,
      doneAt: l.done || null,
      entryId: null,
    })),
  };
}

/** Lê um backup do órbitaGO ou do app Metas 2027; null = não é um backup. */
export function readBackup(text: string): Backup | null {
  try {
    const raw = JSON.parse(text) as Old;
    if (raw.app === APP && Array.isArray(raw.objectives)) {
      const timer = raw.timer as Backup["timer"];
      return { objectives: raw.objectives, timer: timer && Array.isArray(timer.sessions) && timer.days ? timer : null, mode: "replace" };
    }
    if (raw.app === "metas-2027" && Array.isArray(raw.goals)) {
      return { objectives: (raw.goals as Old[]).map(fromMetas2027), timer: null, mode: "merge" };
    }
  } catch {
    // Não é JSON.
  }
  return null;
}
