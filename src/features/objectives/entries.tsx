"use client";

import { useState } from "react";

import { ChoiceChip } from "@/components/orbita/choice-chip";
import { Icon } from "@/components/orbita/icon";
import { FieldLabel, PanelBody, PanelFooter, PanelHeader } from "@/components/orbita/panel";
import { SegmentedControl } from "@/components/orbita/segmented-control";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Objective, StudySession } from "@/lib/api/schemas";
import { diffDays, formatDMY, todayISO } from "@/lib/dates";
import { formatBRL, maskBRLInput } from "@/lib/format";
import { amountForSession, human } from "@/features/study-timer/logic";
import type { EntryEdit } from "./api";
import { formatAmount, formatMinutes, parseAmount, plural, unitKind } from "./catalog";
import { useAddEntry, useDeleteEntry, useUpdateEntries } from "./hooks";
import { savingsPlan, startOf, valueAt } from "./stats";

export const planOf = (o: Objective, today: string) =>
  o.metric === "money" && o.kind === "sum" && o.target && !o.completed
    ? savingsPlan({ target: o.target, current: o.current, start: startOf(o), deadline: o.deadline }, today)
    : null;

/** Quanto guardar por dia, semana e mês até o prazo. */
export function SavingsPlanBox({ plan }: { plan: NonNullable<ReturnType<typeof savingsPlan>> }) {
  return (
    <div className="rounded-2xl bg-sf2 px-4 py-3.5">
      <div className="text-[13px] leading-[1.4] text-mut">
        Faltam {formatBRL(plan.remaining, { compact: true })} em {plural(plan.days, "dia", "dias")}. Guarde em média:
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {(
          [
            ["por dia", plan.perDay],
            ["por semana", plan.perWeek],
            ["por mês", plan.perMonth],
          ] as const
        ).map(([label, cents]) => (
          <div key={label} className="min-w-0">
            <div className="num text-[15px] leading-tight font-semibold break-words">{formatBRL(cents)}</div>
            <div className="mt-1 text-xs leading-none text-mut">{label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** "+R$ 250", "−2 dias" ou, em valor atual, "R$ 12.000". */
function entryLabel(o: Objective, amount: number): string {
  if (o.kind === "level") return formatAmount(o, amount);
  if (o.metric === "days" && !amount) return "Mais tempo";
  return `${amount < 0 ? "−" : "+"}${formatAmount(o, Math.abs(amount))}`;
}

/** Últimos registros (quantidade + data), com exclusão. */
export function EntryList({ objective: o }: { objective: Objective }) {
  const del = useDeleteEntry();
  if (!o.entries.length) return <div className="text-[13px] leading-[1.4] text-mut">Nenhum registro ainda.</div>;
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {o.entries.slice(0, LIST_PREVIEW).map((e) => (
        <li key={e.id} className="flex items-center gap-3 py-1.5">
          <div className="min-w-0 flex-1">
            <div className="text-[15px] leading-[1.25] font-medium">
              <span className="num">{entryLabel(o, e.amount)}</span>
              {e.minutes ? <span className="font-normal text-mut"> · {formatMinutes(e.minutes)}</span> : null}
            </div>
            <div className="mt-0.5 text-xs leading-[1.35] break-words text-mut">
              {formatDMY(e.day)}
              {e.note ? ` · ${e.note}` : ""}
            </div>
          </div>
          <button
            type="button"
            aria-label={`Excluir registro de ${formatDMY(e.day)}`}
            disabled={del.isPending}
            onClick={() => del.mutate({ id: o.id, entryId: e.id })}
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-mut opacity-70 hover:bg-sf2 hover:text-ink hover:opacity-100"
          >
            <Icon name="delete" size={18} />
          </button>
        </li>
      ))}
    </ul>
  );
}
const LIST_PREVIEW = 8;

/** Tempo faz sentido ao lado da quantidade (não em dinheiro, nem quando a unidade já é tempo). */
const tracksTime = (o: Objective) => {
  const kind = unitKind(o);
  return o.metric !== "money" && o.kind !== "level" && kind !== "h" && kind !== "min";
};

const toField = (o: Objective, n: number) =>
  (o.metric === "money" ? n / 100 : n).toLocaleString("pt-BR", { minimumFractionDigits: o.metric === "money" ? 2 : 0, maximumFractionDigits: 2 });

/** Histórico editável: muda data, quantidade e tempo ou apaga, e salva tudo de uma vez. */
export function HistoryDialog({ objective: o, onClose }: { objective: Objective; onClose: () => void }) {
  const today = todayISO();
  const level = o.kind === "level";
  const timed = tracksTime(o);
  const [rows, setRows] = useState(() => o.entries.map((e) => ({ id: e.id, day: e.day, amount: toField(o, e.amount), minutes: e.minutes ? String(e.minutes) : "", note: e.note })));
  const save = useUpdateEntries(onClose);

  const entries = rows.map((r) => ({ id: r.id, day: r.day, amount: parseAmount(o.metric, r.amount), minutes: Number(r.minutes || 0) || null }));
  const kept = new Set(rows.map((r) => r.id));
  const removed = o.entries.filter((e) => !kept.has(e.id)).map((e) => e.id);
  const error = historyProblem(o, entries, today);
  const draft = { ...o, entries: entries.map((e) => ({ ...e, note: null })) };
  const minutes = entries.reduce((sum, e) => sum + (e.minutes ?? 0), 0);
  const change = (id: string, patch: Partial<(typeof rows)[number]>) => setRows((list) => list.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={`Histórico de ${o.title}`} className="max-w-[520px]">
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          if (!error && !save.isPending) save.mutate({ id: o.id, entries, removed });
        }}
      >
        <PanelHeader title="Histórico" onClose={onClose} />
        <PanelBody>
          <div className="text-sm leading-[1.4] text-mut">
            <b className="text-ink">{o.title}</b>
            <br />
            {level ? "Valor em cada data." : "Quanto foi somado em cada data. Use menos (−) para corrigir o total."}
          </div>
          {rows.length ? (
            <ul aria-label="Registros" className="m-0 flex list-none flex-col gap-2.5 p-0">
              {rows.map((r) => (
                <li key={r.id} className="rounded-2xl border p-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      type="date"
                      tone="raised"
                      max={today}
                      value={r.day}
                      onChange={(e) => change(r.id, { day: e.target.value })}
                      aria-label="Data"
                      containerClassName="min-w-[150px] flex-[2] px-3"
                    />
                    <Input
                      tone="raised"
                      inputMode="text"
                      icon={o.metric === "money" ? <span className="text-sm text-mut">R$</span> : undefined}
                      value={r.amount}
                      onChange={(e) => change(r.id, { amount: e.target.value.replace(/[^\d.,−-]/g, "").slice(0, 16) })}
                      aria-label={o.metric === "days" ? "Dias" : "Quantidade"}
                      containerClassName="min-w-[84px] flex-1 px-3"
                      className="num font-semibold"
                    />
                    {timed ? (
                      <Input
                        tone="raised"
                        inputMode="numeric"
                        value={r.minutes}
                        onChange={(e) => change(r.id, { minutes: e.target.value.replace(/\D/g, "").slice(0, 4) })}
                        placeholder="0"
                        aria-label="Minutos"
                        trailing={<span className="text-xs text-mut">min</span>}
                        containerClassName="min-w-[84px] flex-1 px-3"
                      />
                    ) : null}
                    <button
                      type="button"
                      aria-label={r.day ? `Excluir registro de ${formatDMY(r.day)}` : "Excluir registro"}
                      onClick={() => setRows((list) => list.filter((x) => x.id !== r.id))}
                      className="flex size-9 shrink-0 items-center justify-center rounded-full text-mut hover:bg-sf2 hover:text-ink"
                    >
                      <Icon name="delete" size={18} />
                    </button>
                  </div>
                  {r.note ? <div className="mt-2 px-1 text-xs leading-[1.35] break-words text-mut">{r.note}</div> : null}
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-[13px] leading-[1.4] text-mut">Nenhum registro ainda.</div>
          )}
        </PanelBody>
        <PanelFooter>
          <div role="status" className="mb-3 text-sm leading-[1.4]">
            {error ? (
              <span className="text-rd">{error}</span>
            ) : (
              <>
                {level ? "Valor mais recente" : "Total"}: <b className="num">{formatAmount(o, valueAt(draft, today))}</b>
                {minutes ? ` · ${formatMinutes(minutes)}` : ""}
              </>
            )}
          </div>
          <Button type="submit" size="lg" block disabled={!!error || save.isPending}>
            Salvar
          </Button>
        </PanelFooter>
      </form>
    </Dialog>
  );
}

/** Mesmas regras do back, para avisar antes de salvar. */
export function historyProblem(o: Objective, entries: EntryEdit[], today: string): string | null {
  if (entries.some((e) => !e.day || !Number.isFinite(e.amount))) return "Preencha todas as datas e quantidades.";
  if (entries.some((e) => e.day > today)) return "Não dá para registrar no futuro.";
  if (entries.some((e) => (e.minutes ?? 0) > 1440)) return "Um dia tem no máximo 1440 minutos.";
  if (o.metric === "days" && entries.some((e) => !Number.isInteger(e.amount))) return "Dias são números inteiros.";
  if (o.kind === "level") {
    if (entries.some((e) => e.amount < 0)) return "O valor não pode ser negativo.";
    return new Set(entries.map((e) => e.day)).size < entries.length ? "Há duas linhas com a mesma data. Deixe só uma." : null;
  }
  const draft = { ...o, entries: entries.map((e) => ({ ...e, note: null })) };
  return entries.some((e) => valueAt(draft, e.day) < 0) ? "O total ficaria negativo. Confira os valores." : null;
}

/** Registrar progresso: somar ou definir o total, com data e tempo. `session` vem do timer. */
export function EntryDialog({
  objective: o,
  session,
  onClose,
  onEdit,
  onSaved,
}: {
  objective: Objective;
  session?: StudySession;
  onClose: () => void;
  onEdit?: () => void;
  onSaved?: () => void;
}) {
  const today = todayISO();
  const money = o.metric === "money";
  const days = o.metric === "days";
  const level = o.kind === "level";
  const timed = tracksTime(o);
  const fromTimer = session ? amountForSession(o, session) : null;
  const sessionMinutes = session && timed ? Math.round(session.ms / 60_000) : 0;

  const [mode, setMode] = useState<"add" | "set">(level ? "set" : "add");
  const [day, setDay] = useState(session ? todayISO(new Date(session.at)) : today);
  /** null = a pessoa ainda não digitou: em dias, sugere 1 (ou 0 se a data já conta). */
  const [typed, setTyped] = useState<string | null>(fromTimer && !days ? fromTimer.amount : null);
  const [hours, setHours] = useState(sessionMinutes >= 60 ? String(Math.floor(sessionMinutes / 60)) : "");
  const [minutes, setMinutes] = useState(sessionMinutes % 60 ? String(sessionMinutes % 60) : "");
  const [note, setNote] = useState("");
  const add = useAddEntry(() => {
    onSaved?.();
    onClose();
  });

  const adding = mode === "add";
  const counted = days && o.entries.some((e) => e.day === day && e.amount > 0);
  const amount = typed ?? (days && adding ? (counted ? "0" : "1") : "");
  const value = amount ? parseAmount(o.metric, amount) : NaN;
  const mins = timed ? Number(hours || 0) * 60 + Number(minutes || 0) : 0;
  const delta = adding || level ? value : Math.round((value - valueAt(o, day || today)) * 100) / 100;
  const plan = adding ? planOf(o, today) : null;

  const error = !day
    ? "Escolha a data."
    : day > today
      ? "Não dá para registrar no futuro."
      : mins > 1440
        ? "Um dia tem no máximo 24 horas."
        : !Number.isFinite(value)
          ? amount
            ? "Digite um número válido."
            : ""
          : days && !Number.isInteger(value)
            ? "Dias são números inteiros. Coloque as horas no campo de tempo."
            : value > 1_000_000_000
              ? "Esse valor é alto demais."
              : !level && !delta && !mins
                ? adding
                  ? days && typed !== null
                    ? "Informe o tempo a mais ou some pelo menos 1 dia."
                    : ""
                  : "O total já é esse."
                : null;

  const unit = o.unit ? ` (${o.unit})` : "";
  const label = level
    ? `Valor atual${unit}`
    : !adding
      ? `Novo total${days ? " (dias)" : unit}`
      : money
        ? "Quanto você guardou"
        : days
          ? "Quantos dias somar"
          : `Quanto somar${unit}`;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={`Registrar em ${o.title}`} className="max-w-[460px]">
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          if (error !== null || add.isPending) return;
          add.mutate({ id: o.id, input: { day, amount: delta, minutes: mins || null, note: note.trim() || null } });
        }}
      >
        <PanelHeader title="Registrar" onClose={onClose} />
        <PanelBody className="gap-4">
          <div className="text-sm leading-[1.45] text-mut">
            <b className="text-ink">{o.title}</b>
            <br />
            Atual: {formatAmount(o, o.current)} de {formatAmount(o, o.target ?? 0)}
            {session ? (
              <>
                <br />
                Sessão de {human(session.ms)}. {fromTimer?.note}
              </>
            ) : null}
          </div>
          {!level ? (
            <SegmentedControl
              ariaLabel="Como registrar"
              value={mode}
              onChange={(m) => {
                setMode(m);
                setTyped(null);
              }}
              options={[
                { value: "add", label: "Somar" },
                { value: "set", label: "Definir total" },
              ]}
            />
          ) : null}
          <div>
            <FieldLabel>{label}</FieldLabel>
            <Input
              size="hero"
              tone="raised"
              autoFocus
              inputMode={money || days ? "numeric" : "decimal"}
              icon={money ? <span className="text-mut">R$</span> : undefined}
              value={amount}
              onChange={(e) => setTyped(money ? maskBRLInput(e.target.value) : e.target.value.replace(days ? /\D/g : /[^\d.,]/g, "").slice(0, 12))}
              placeholder={money ? "0,00" : "0"}
              aria-label="Quantidade"
              className="text-lg font-semibold"
            />
            {days && adding ? (
              <div className="mt-2 text-[13px] leading-[1.4] text-mut">
                {counted ? "Esta data já conta como dia. Deixe 0 e informe só o tempo a mais." : "1 = 1 dia. As horas vão no campo de tempo."}
              </div>
            ) : null}
            {plan ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(
                  [
                    ["1 dia", plan.perDay],
                    ["1 semana", plan.perWeek],
                    ["1 mês", plan.perMonth],
                  ] as const
                ).map(([text, cents]) => (
                  <ChoiceChip key={text} variant="plain" size="xs" onClick={() => setTyped(maskBRLInput(String(cents)))}>
                    {text}: {formatBRL(cents)}
                  </ChoiceChip>
                ))}
              </div>
            ) : null}
          </div>
          {timed ? (
            <div>
              <FieldLabel>{days ? "Tempo dedicado" : "Tempo dedicado (opcional)"}</FieldLabel>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  tone="raised"
                  inputMode="numeric"
                  value={hours}
                  onChange={(e) => setHours(e.target.value.replace(/\D/g, "").slice(0, 2))}
                  placeholder="0"
                  aria-label="Horas"
                  trailing={<span className="text-sm text-mut">h</span>}
                />
                <Input
                  tone="raised"
                  inputMode="numeric"
                  value={minutes}
                  onChange={(e) => setMinutes(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  placeholder="0"
                  aria-label="Minutos"
                  trailing={<span className="text-sm text-mut">min</span>}
                />
              </div>
            </div>
          ) : null}
          <div>
            <FieldLabel>Data</FieldLabel>
            <Input type="date" tone="raised" value={day} max={today} onChange={(e) => setDay(e.target.value)} aria-label="Data do registro" />
          </div>
          <div>
            <FieldLabel>Observação (opcional)</FieldLabel>
            <Input tone="raised" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} aria-label="Observação" />
          </div>
        </PanelBody>
        <PanelFooter>
          {error ? (
            <div role="status" className="mb-3 text-[13px] leading-[1.4] text-rd">
              {error}
            </div>
          ) : null}
          <div className="flex gap-2">
            {onEdit && !session ? (
              <Button size="lg" variant="secondary" onClick={onEdit}>
                Editar meta
              </Button>
            ) : null}
            <Button type="submit" size="lg" className="flex-1" disabled={error !== null || add.isPending}>
              Registrar
            </Button>
          </div>
        </PanelFooter>
      </form>
    </Dialog>
  );
}

/** "Sua média até agora: R$ 40,00 por dia." */
export function savedAverage(o: Objective, today: string): string | null {
  if (o.metric !== "money" || o.kind === "level" || !o.entries.length) return null;
  const first = o.entries.reduce((min, e) => (e.day < min ? e.day : min), startOf(o));
  const days = Math.max(1, diffDays(first, today) + 1);
  return `Sua média até agora: ${formatBRL(Math.round(o.current / days))} por dia.`;
}
