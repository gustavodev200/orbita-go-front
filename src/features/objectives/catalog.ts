import type { Objective, ObjectiveArea, ObjectiveHorizon, ObjectiveMetric } from "@/lib/api/schemas";
import { MONTHS, addMonthsISO, diffDays, formatDMY, todayISO } from "@/lib/dates";
import { formatBRL, formatNumber } from "@/lib/format";

export const OBJECTIVE_ICONS = [
  "flag",
  "translate",
  "school",
  "fitness_center",
  "work",
  "savings",
  "favorite",
  "flight",
  "menu_book",
  "rocket_launch",
  "health_and_safety",
  "monitor_heart",
  "spa",
  "groups",
  "home",
  "church",
  "two_wheeler",
] as const;

export const OBJECTIVE_COLORS = ["#FF6A1F", "#3B82F6", "#16A34A", "#8B5CF6", "#EC4899", "#F59E0B"] as const;

/** Tipos de meta. A cor segue o tipo no painel, nos filtros e nos cards. */
export const AREAS: { value: ObjectiveArea; label: string; color: string; icon: (typeof OBJECTIVE_ICONS)[number] }[] = [
  { value: "finance", label: "Finanças", color: "var(--area-finance)", icon: "savings" },
  { value: "health", label: "Saúde", color: "var(--area-health)", icon: "health_and_safety" },
  { value: "learning", label: "Aprendizado", color: "var(--area-learning)", icon: "school" },
  { value: "reading", label: "Livros", color: "var(--area-reading)", icon: "menu_book" },
  { value: "career", label: "Carreira", color: "var(--area-career)", icon: "work" },
  { value: "relationships", label: "Relacionamentos", color: "var(--area-relationships)", icon: "groups" },
  { value: "personal", label: "Pessoal", color: "var(--area-personal)", icon: "flag" },
  { value: "home", label: "Casa e família", color: "var(--area-home)", icon: "home" },
];
export const areaOf = (a: ObjectiveArea) => AREAS.find((x) => x.value === a) ?? AREAS[AREAS.length - 1];
/** Nas metas de livros, cada item da lista guarda a página em que a pessoa parou. */
export const isReading = (o: Pick<Objective, "area">) => o.area === "reading";

export const METRICS: { value: ObjectiveMetric; label: string; icon: string; hint: string }[] = [
  { value: "checklist", label: "Checklist", icon: "checklist", hint: "O progresso é a parte da lista que você já marcou." },
  { value: "money", label: "Dinheiro", icon: "payments", hint: "Registre cada valor guardado; o app calcula quanto falta por dia." },
  { value: "days", label: "Dias", icon: "event_available", hint: "Conta os dias em que você fez (ex.: estudar 80 dias)." },
  { value: "count", label: "Quantidade", icon: "tag", hint: "Qualquer unidade (ex.: 24 livros, 100 km, 200 horas)." },
];

export const HORIZONS: { value: ObjectiveHorizon; label: string; hint: string; months: number }[] = [
  { value: "short", label: "Curto prazo", hint: "até 3 meses", months: 3 },
  { value: "medium", label: "Médio prazo", hint: "3 a 12 meses", months: 6 },
  { value: "long", label: "Longo prazo", hint: "mais de 1 ano", months: 24 },
];

export const horizonLabel = (h: ObjectiveHorizon) => HORIZONS.find((x) => x.value === h)?.label ?? "";

/** Horizonte sugerido pelo prazo escolhido. */
export function horizonForDeadline(deadline: string, today = todayISO()): ObjectiveHorizon {
  if (deadline <= addMonthsISO(today, 3)) return "short";
  if (deadline <= addMonthsISO(today, 12)) return "medium";
  return "long";
}

/** "Até 30/05/2027 · faltam 187 dias" / "Prazo passou há 3 dias". */
export function deadlineLabel(deadline: string, today = todayISO()): string {
  const left = diffDays(today, deadline);
  if (left < 0) return `Prazo era ${formatDMY(deadline)} · passou há ${-left} ${-left === 1 ? "dia" : "dias"}`;
  if (left === 0) return "Prazo é hoje";
  return `Até ${formatDMY(deadline)} · ${left === 1 ? "falta 1 dia" : `faltam ${left} dias`}`;
}

/** Mesmo cálculo do back: registrado ÷ alvo, ou itens feitos ÷ total na checklist; concluída = 100. */
export function objectiveProgress(
  o: Pick<Objective, "completed" | "metric" | "target" | "current"> & { milestones: { done: boolean }[]; tasks: { done: boolean }[] },
): number {
  if (o.completed) return 100;
  const items = [...o.milestones, ...o.tasks];
  const [done, total] = o.metric === "checklist" ? [items.filter((i) => i.done).length, items.length] : [o.current, o.target ?? 0];
  if (total <= 0) return 0;
  if (done >= total) return 100;
  return Math.min(99, Math.round((done / total) * 100));
}

const singular = (unit: string) =>
  /^vezes$/i.test(unit) ? "vez" : /ões$/i.test(unit) ? unit.replace(/ões$/i, "ão") : /[aeiop]s$/i.test(unit) ? unit.slice(0, -1) : unit;

/** Valor na unidade da meta: "R$ 250", "12 dias", "1 livro", "7,35 km". */
export function formatAmount(o: Pick<Objective, "metric" | "unit">, n: number): string {
  if (o.metric === "money") return formatBRL(n, { compact: true });
  const number = n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  const unit = o.metric === "days" ? "dias" : o.metric === "checklist" ? "itens" : o.unit;
  if (!unit) return number;
  return `${number} ${Math.abs(n) !== 1 ? unit : unit === "itens" ? "item" : singular(unit)}`;
}

/** Unidades com significado próprio: dias e tempo conversam com o timer; km não conta item da lista. */
export function unitKind(o: Pick<Objective, "metric" | "unit">): "days" | "h" | "min" | "km" | null {
  if (o.metric === "days") return "days";
  if (o.metric !== "count") return null;
  const u = (o.unit ?? "").trim();
  if (/^(h|hs|hrs?|horas?)$/i.test(u)) return "h";
  if (/^(min|mins|minutos?)$/i.test(u)) return "min";
  return /^kms?$/i.test(u) ? "km" : null;
}

/** Metas em que um item da lista vale 1 (livros, artigos…). Mesma regra do back. */
export const canCountItems = (o: Objective) =>
  o.metric === "count" && o.kind === "sum" && !unitKind(o) && Number.isInteger(o.target) && (o.target ?? 0) > 1;

/** "7,35" | "1.234,5" | "7.5" | "1.000" → número; NaN se não for um. */
export function parseDecimal(text: string): number {
  const t = text.trim().replace(/^R\$\s*/i, "").replace("−", "-");
  if (!/^-?[\d.,]*\d[\d.,]*$/.test(t)) return NaN;
  if (t.includes(",")) return Number(t.replace(/\./g, "").replace(",", "."));
  return Number(/^-?\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "") : t);
}

/** 63 → "1 h 3 min". */
export function formatMinutes(minutes: number): string {
  const min = Math.round(minutes);
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** "2027-01-01" → "1 jan" (com ano quando não é o de referência). */
export function shortDay(iso: string, refYear?: string): string {
  const [y, m, d] = iso.split("-");
  return `${Number(d)} ${MONTHS[Number(m) - 1].slice(0, 3).toLowerCase()}${refYear && refYear !== y ? ` ${y}` : ""}`;
}

export function plural(n: number, one: string, many: string) {
  return `${formatNumber(n)} ${n === 1 ? one : many}`;
}

/** Texto de um campo de quantidade na unidade guardada (centavos em dinheiro). */
export function parseAmount(metric: ObjectiveMetric, text: string): number {
  const n = parseDecimal(text);
  return metric === "money" ? Math.round(n * 100) : Math.round(n * 100) / 100;
}
