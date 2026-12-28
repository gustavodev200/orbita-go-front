"use client";

import { useState } from "react";

import { ChoiceChip } from "@/components/orbita/choice-chip";
import { Icon } from "@/components/orbita/icon";
import { FieldLabel, PanelBody, PanelFooter, PanelHeader } from "@/components/orbita/panel";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Objective, ObjectiveArea, ObjectiveHorizon, ObjectiveMetric } from "@/lib/api/schemas";
import { addMonthsISO, todayISO } from "@/lib/dates";
import { formatBRL, maskBRLInput, parseBRLToCents } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AREAS, HORIZONS, METRICS, OBJECTIVE_COLORS, OBJECTIVE_ICONS, areaOf, horizonForDeadline } from "./catalog";
import { SavingsPlanBox } from "./entries";
import { useSaveObjective } from "./hooks";
import { savingsPlan, startOf } from "./stats";

const textareaClass =
  "min-h-[76px] w-full resize-none rounded-2xl bg-sf2 px-4 py-3 text-[15px] leading-[1.45] text-ink outline-none placeholder:text-mut focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--g)_45%,transparent)]";

/** Criar/editar meta: título, tipo, medida + alvo, início/prazo, horizonte, resultado esperado, motivo, ícone/cor e checklist inicial. */
export function ObjectiveDialog({
  open,
  onOpenChange,
  objective,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  objective?: Objective;
}) {
  const [title, setTitle] = useState(objective?.title ?? "");
  const [area, setArea] = useState<ObjectiveArea | null>(objective?.area ?? null);
  const [metric, setMetric] = useState<ObjectiveMetric>(objective?.metric ?? "checklist");
  const [target, setTarget] = useState(
    objective?.target ? (objective.metric === "money" ? formatBRL(objective.target).replace("R$ ", "") : String(objective.target)) : "",
  );
  const [unit, setUnit] = useState(objective?.unit ?? "");
  const [startDate, setStartDate] = useState(objective ? startOf(objective) : todayISO());
  const [iconTouched, setIconTouched] = useState(!!objective);
  const [horizon, setHorizon] = useState<ObjectiveHorizon>(objective?.horizon ?? "medium");
  const [deadline, setDeadline] = useState(objective?.deadline ?? "");
  const [expectedResult, setExpectedResult] = useState(objective?.expectedResult ?? "");
  const [why, setWhy] = useState(objective?.why ?? "");
  const [icon, setIcon] = useState<string>(objective?.icon ?? OBJECTIVE_ICONS[0]);
  const [color, setColor] = useState<string>(objective?.color ?? OBJECTIVE_COLORS[0]);
  const [steps, setSteps] = useState("");
  const save = useSaveObjective(() => onOpenChange(false));
  const label = objective ? "Editar meta" : "Nova meta";

  const targetValue = metric === "money" ? parseBRLToCents(target) : Number(target || 0);
  const hasEntries = !!objective?.entries.length;
  const datesOk = !deadline || startDate <= deadline;
  const valid = !!title.trim() && !!startDate && datesOk && (metric === "checklist" || targetValue > 0);
  const plan =
    metric === "money" && targetValue > 0 && startDate
      ? savingsPlan({ target: targetValue, current: objective?.metric === "money" ? objective.current : 0, start: startDate, deadline: deadline || null }, todayISO())
      : null;

  const pickArea = (a: ObjectiveArea) => {
    setArea(a);
    if (!iconTouched) setIcon(areaOf(a).icon);
    // Finanças quase sempre é dinheiro: já sugere, sem prender.
    if (!objective && a === "finance" && metric === "checklist") setMetric("money");
  };
  const pickMetric = (m: ObjectiveMetric) => {
    setMetric(m);
    setTarget("");
  };

  const pickDeadline = (d: string) => {
    setDeadline(d);
    if (d) setHorizon(horizonForDeadline(d));
  };

  const submit = () => {
    const t = title.trim();
    if (!valid) return;
    save.mutate({
      id: objective?.id,
      input: {
        title: t,
        area: area ?? "personal",
        metric,
        target: metric === "checklist" ? null : targetValue,
        unit: metric === "count" ? unit.trim() || null : null,
        startDate,
        horizon,
        deadline: deadline || null,
        expectedResult: expectedResult.trim() || null,
        why: why.trim() || null,
        icon,
        color,
      },
      milestones: steps
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 30),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={label}>
      <PanelHeader title={label} onClose={() => onOpenChange(false)} />
      <PanelBody className="gap-4">
        <Input
          size="hero"
          tone="raised"
          autoFocus={!objective}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex.: alcançar inglês B1"
          aria-label="Nome da meta"
          maxLength={100}
          className="text-base font-medium"
        />
        <div>
          <FieldLabel>Tipo</FieldLabel>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tipo da meta">
            {AREAS.map((a) => (
              <ChoiceChip key={a.value} variant="ink" selected={area === a.value} onClick={() => pickArea(a.value)}>
                <Icon name={a.icon} />
                {a.label}
              </ChoiceChip>
            ))}
          </div>
        </div>
        <div>
          <FieldLabel>Como medir</FieldLabel>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="group" aria-label="Como medir">
            {METRICS.map((m) => (
              <button
                key={m.value}
                type="button"
                aria-pressed={metric === m.value}
                disabled={hasEntries && metric !== m.value}
                onClick={() => pickMetric(m.value)}
                className={cn(
                  "flex h-11 items-center justify-center gap-1.5 rounded-2xl px-2 text-[13px] leading-none font-medium transition-colors disabled:opacity-40",
                  metric === m.value ? "bg-ink text-bg" : "bg-sf2 text-ink hover:bg-bd",
                )}
              >
                <Icon name={m.icon} size={18} />
                {m.label}
              </button>
            ))}
          </div>
          <div className="mt-2 text-[13px] leading-[1.4] text-mut">
            {hasEntries ? "Para mudar a medida, apague antes os registros desta meta." : METRICS.find((m) => m.value === metric)?.hint}
          </div>
          {metric !== "checklist" ? (
            <div className="mt-2.5 flex gap-2">
              <Input
                size="hero"
                tone="raised"
                inputMode="numeric"
                containerClassName="flex-1"
                icon={metric === "money" ? <span className="text-mut">R$</span> : undefined}
                trailing={metric === "days" ? <span className="text-sm text-mut">dias</span> : undefined}
                value={target}
                onChange={(e) => setTarget(metric === "money" ? maskBRLInput(e.target.value) : e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 7))}
                placeholder={metric === "money" ? "50.000,00" : metric === "days" ? "80" : "3"}
                aria-label="Alvo da meta"
                className="font-semibold"
              />
              {metric === "count" ? (
                <Input
                  size="hero"
                  tone="raised"
                  containerClassName="flex-1"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="livros, km…"
                  aria-label="Unidade"
                  maxLength={20}
                />
              ) : null}
            </div>
          ) : null}
        </div>
        <div>
          <FieldLabel>Início</FieldLabel>
          <Input type="date" tone="raised" value={startDate} onChange={(e) => setStartDate(e.target.value)} aria-label="Início da meta" className="text-[15px] font-medium" />
        </div>
        <div>
          <FieldLabel>Prazo</FieldLabel>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {[
              { label: "3 meses", months: 3 },
              { label: "6 meses", months: 6 },
              { label: "1 ano", months: 12 },
              { label: "2 anos", months: 24 },
            ].map((q) => {
              const d = addMonthsISO(todayISO(), q.months);
              return (
                <ChoiceChip key={q.months} variant="ink" selected={deadline === d} onClick={() => pickDeadline(d)}>
                  {q.label}
                </ChoiceChip>
              );
            })}
            {deadline ? (
              <ChoiceChip variant="ink" selected={false} onClick={() => setDeadline("")}>
                Sem prazo
              </ChoiceChip>
            ) : null}
          </div>
          <Input
            type="date"
            tone="raised"
            value={deadline}
            min={startDate || todayISO()}
            onChange={(e) => pickDeadline(e.target.value)}
            aria-label="Prazo da meta"
            className="text-[15px] font-medium"
          />
          {!datesOk ? <div className="mt-2 text-[13px] leading-[1.4] text-rd">O prazo precisa ser depois do início.</div> : null}
          {plan ? (
            <div className="mt-2.5">
              <SavingsPlanBox plan={plan} />
            </div>
          ) : metric === "money" && !deadline ? (
            <div className="mt-2 text-[13px] leading-[1.4] text-mut">Escolha um prazo para ver quanto guardar por dia.</div>
          ) : null}
        </div>
        <div>
          <FieldLabel>Horizonte</FieldLabel>
          <div className="grid grid-cols-3 gap-1.5">
            {HORIZONS.map((h) => (
              <button
                key={h.value}
                type="button"
                aria-pressed={horizon === h.value}
                onClick={() => setHorizon(h.value)}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-2xl px-2 py-2.5 transition-colors",
                  horizon === h.value ? "bg-ink text-bg" : "bg-sf2 text-ink hover:bg-bd",
                )}
              >
                <span className="text-[13px] leading-none font-medium">{h.label}</span>
                <span className={cn("text-[11px] leading-none", horizon === h.value ? "text-bg/70" : "text-mut")}>{h.hint}</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <FieldLabel>Resultado esperado</FieldLabel>
          <Input
            tone="raised"
            value={expectedResult}
            onChange={(e) => setExpectedResult(e.target.value)}
            placeholder="Ex.: conversar 30 min em inglês sem travar"
            aria-label="Resultado esperado"
            maxLength={200}
          />
        </div>
        <div>
          <FieldLabel>Por que isso importa? (opcional)</FieldLabel>
          <textarea
            value={why}
            onChange={(e) => setWhy(e.target.value)}
            placeholder="Ex.: crescer na carreira e viajar sem medo"
            aria-label="Motivo"
            maxLength={300}
            className={textareaClass}
          />
        </div>
        {!objective ? (
          <div>
            <FieldLabel>Checklist (um item por linha, opcional)</FieldLabel>
            <textarea
              value={steps}
              onChange={(e) => setSteps(e.target.value)}
              placeholder={"Terminar o livro A2\nFazer 20 aulas de conversação\nPassar no simulado B1"}
              aria-label="Checklist inicial"
              className={cn(textareaClass, "min-h-[96px]")}
            />
          </div>
        ) : null}
        <div>
          <FieldLabel>Ícone</FieldLabel>
          <div className="grid grid-cols-5 gap-2">
            {OBJECTIVE_ICONS.map((i) => (
              <button
                key={i}
                type="button"
                aria-label={i}
                aria-pressed={icon === i}
                onClick={() => {
                  setIcon(i);
                  setIconTouched(true);
                }}
                className={cn(
                  "flex aspect-square items-center justify-center rounded-full transition-colors",
                  icon === i ? "text-white" : "bg-sf2 text-mut hover:text-ink",
                )}
                style={icon === i ? { background: color } : undefined}
              >
                <Icon name={i} size={22} />
              </button>
            ))}
          </div>
        </div>
        <div>
          <FieldLabel>Cor</FieldLabel>
          <div className="flex gap-2">
            {OBJECTIVE_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Cor ${c}`}
                aria-pressed={color === c}
                onClick={() => setColor(c)}
                className="size-8 rounded-full transition-shadow"
                style={{ background: c, boxShadow: color === c ? `0 0 0 3px var(--sf), 0 0 0 5px ${c}` : undefined }}
              />
            ))}
          </div>
        </div>
      </PanelBody>
      <PanelFooter>
        <Button size="lg" block disabled={!valid || save.isPending} onClick={submit}>
          {objective ? "Salvar" : "Criar meta"}
        </Button>
      </PanelFooter>
    </Dialog>
  );
}
