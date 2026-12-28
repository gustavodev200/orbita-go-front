"use client";

import { useState } from "react";

import { ChoiceChip } from "@/components/orbita/choice-chip";
import { Icon } from "@/components/orbita/icon";
import { FieldLabel, PanelBody, PanelFooter, PanelHeader } from "@/components/orbita/panel";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Objective } from "@/lib/api/schemas";
import { diffDays, formatDMY, todayISO } from "@/lib/dates";
import { formatBRL, maskBRLInput, parseBRLToCents } from "@/lib/format";
import { formatAmount, formatMinutes, plural } from "./catalog";
import { useAddEntry, useDeleteEntry } from "./hooks";
import { savingsPlan, startOf } from "./stats";

export const planOf = (o: Objective, today: string) =>
  o.metric === "money" && o.target && !o.completed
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

/** Lista de registros (quantidade + data), com exclusão. */
export function EntryList({ objective: o }: { objective: Objective }) {
  const del = useDeleteEntry();
  if (!o.entries.length) return <div className="text-[13px] leading-[1.4] text-mut">Nenhum registro ainda.</div>;
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {o.entries.map((e) => (
        <li key={e.id} className="flex items-center gap-3 py-1.5">
          <div className="min-w-0 flex-1">
            <div className="text-[15px] leading-[1.25] font-medium">
              <span className="num">{o.metric === "days" ? "Feito" : `+${formatAmount(o, e.amount)}`}</span>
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

export function HistoryDialog({ objective: o, onClose }: { objective: Objective; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={`Histórico de ${o.title}`} className="max-w-[460px]">
      <PanelHeader title="Histórico" onClose={onClose} />
      <PanelBody>
        <div className="text-sm leading-[1.4] text-mut">
          {o.title} · {formatAmount(o, o.current)} de {formatAmount(o, o.target ?? 0)}
        </div>
        <EntryList objective={o} />
      </PanelBody>
    </Dialog>
  );
}

/** Registrar progresso: quantidade + data (e tempo, quando faz sentido). */
export function EntryDialog({ objective: o, onClose }: { objective: Objective; onClose: () => void }) {
  const today = todayISO();
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState(today);
  const [minutes, setMinutes] = useState("");
  const [note, setNote] = useState("");
  const add = useAddEntry(onClose);
  const money = o.metric === "money";
  const plan = planOf(o, today);
  const value = money ? parseBRLToCents(amount) : Number(amount || 0);
  const mins = Number(minutes || 0);
  const valid = !!day && day <= today && mins <= 1440 && (o.metric === "days" || (value > 0 && value <= 1_000_000_000));

  const submit = () => {
    if (!valid || add.isPending) return;
    add.mutate({
      id: o.id,
      input: { day, ...(o.metric === "days" ? {} : { amount: value }), minutes: mins || null, note: note.trim() || null },
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={`Registrar em ${o.title}`} className="max-w-[460px]">
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <PanelHeader title="Registrar" onClose={onClose} />
        <PanelBody className="gap-4">
          <div className="text-sm leading-[1.4] text-mut">
            {o.title} · {formatAmount(o, o.current)} de {formatAmount(o, o.target ?? 0)}
          </div>
          {o.metric !== "days" ? (
            <div>
              <FieldLabel>{money ? "Quanto você guardou" : `Quantidade${o.unit ? ` (${o.unit})` : ""}`}</FieldLabel>
              <Input
                size="hero"
                tone="raised"
                autoFocus
                inputMode="numeric"
                icon={money ? <span className="text-mut">R$</span> : undefined}
                value={amount}
                onChange={(e) => setAmount(money ? maskBRLInput(e.target.value) : e.target.value.replace(/\D/g, "").slice(0, 7))}
                placeholder={money ? "0,00" : "0"}
                aria-label="Quantidade"
                className="text-lg font-semibold"
              />
              {plan ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(
                    [
                      ["1 dia", plan.perDay],
                      ["1 semana", plan.perWeek],
                      ["1 mês", plan.perMonth],
                    ] as const
                  ).map(([label, cents]) => (
                    <ChoiceChip key={label} variant="plain" size="xs" onClick={() => setAmount(maskBRLInput(String(cents)))}>
                      {label}: {formatBRL(cents)}
                    </ChoiceChip>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
          <div>
            <FieldLabel>Data</FieldLabel>
            <Input type="date" tone="raised" value={day} max={today} onChange={(e) => setDay(e.target.value)} aria-label="Data do registro" />
          </div>
          {!money ? (
            <div>
              <FieldLabel>Tempo em minutos (opcional)</FieldLabel>
              <Input
                tone="raised"
                inputMode="numeric"
                value={minutes}
                onChange={(e) => setMinutes(e.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder="Ex.: 45"
                aria-label="Tempo em minutos"
              />
            </div>
          ) : null}
          <div>
            <FieldLabel>Observação (opcional)</FieldLabel>
            <Input tone="raised" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} aria-label="Observação" />
          </div>
        </PanelBody>
        <PanelFooter>
          <Button type="submit" size="lg" block disabled={!valid || add.isPending}>
            Registrar
          </Button>
        </PanelFooter>
      </form>
    </Dialog>
  );
}

/** "Sua média até agora: R$ 40,00 por dia." */
export function savedAverage(o: Objective, today: string): string | null {
  if (o.metric !== "money" || !o.entries.length) return null;
  const first = o.entries.reduce((min, e) => (e.day < min ? e.day : min), startOf(o));
  const days = Math.max(1, diffDays(first, today) + 1);
  return `Sua média até agora: ${formatBRL(Math.round(o.current / days))} por dia.`;
}
