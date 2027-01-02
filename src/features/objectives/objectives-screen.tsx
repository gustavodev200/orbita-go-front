"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { ChoiceChip } from "@/components/orbita/choice-chip";
import { ConfirmDialog } from "@/components/orbita/confirm-dialog";
import { Icon } from "@/components/orbita/icon";
import { SectionHeader } from "@/components/orbita/section-header";
import { EmptyState, QueryState } from "@/components/orbita/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Objective, ObjectiveArea, StudySession } from "@/lib/api/schemas";
import { todayISO } from "@/lib/dates";
import { StudyTimerCard } from "@/features/study-timer/study-timer-card";
import { dropSession } from "@/features/study-timer/logic";
import { startTimerFor, updateTimer } from "@/features/study-timer/timer";
import { BackupActions } from "./backup-actions";
import { AREAS } from "./catalog";
import { AreaProgress } from "./dashboard/area-progress";
import { ConsistencyMap } from "./dashboard/consistency-map";
import { ObjectiveCard } from "./dashboard/objective-card";
import { ObjectivesTable } from "./dashboard/objectives-table";
import { PaceChart } from "./dashboard/pace-chart";
import { TodayPanel } from "./dashboard/today-panel";
import { WeekReview } from "./dashboard/week-review";
import { YearHero } from "./dashboard/year-hero";
import { EntryDialog, HistoryDialog } from "./entries";
import { useDeleteObjective, useObjectives } from "./hooks";
import { ObjectiveDetail } from "./objective-detail";
import { ObjectiveDialog } from "./objective-dialog";
import { defaultYear, inYear, startOf } from "./stats";

type Filter = "all" | ObjectiveArea | "done";
type Panel = { kind: "detail" | "entry" | "history"; id: string; session?: StudySession } | null;

/** Metas: painel do ano, ritmo ideal, cards por tipo, revisão da semana e constância. */
export function ObjectivesScreen() {
  const objectives = useObjectives();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const today = todayISO();
  const [filter, setFilter] = useState<Filter>("all");
  const [pickedYear, setPickedYear] = useState<number | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [table, setTable] = useState(false);
  const [deleting, setDeleting] = useState<Objective | null>(null);
  const del = useDeleteObjective();
  const [form, setForm] = useState<{ open: boolean; editing?: Objective }>({ open: false });

  // "+ Meta" no menu rápido chega com ?nova=1 (abre o formulário; fechar limpa a URL).
  const fromUrl = params.get("nova") === "1";
  const formOpen = form.open || fromUrl;
  const closeForm = () => {
    setForm({ open: false });
    if (fromUrl) router.replace(pathname, { scroll: false });
  };

  const list = objectives.data ?? [];
  const year = pickedYear ?? defaultYear(list, today);
  const goals = list.filter((o) => inYear(o, year, today));
  const thisYear = Number(today.slice(0, 4));
  const years = list.flatMap((o) => [startOf(o), o.deadline ?? today]).map((d) => Number(d.slice(0, 4)));

  // O filtro escolhido pode sumir (última meta do tipo foi excluída ou mudou de tipo).
  const areas = AREAS.filter((a) => list.some((o) => o.area === a.value));
  const activeFilter: Filter = filter === "all" || filter === "done" || areas.some((a) => a.value === filter) ? filter : "all";
  const shown = list.filter((o) => (activeFilter === "all" ? true : activeFilter === "done" ? o.completed : o.area === activeFilter));
  const opened = panel ? list.find((o) => o.id === panel.id) : undefined;
  const edit = (o: Objective) => {
    setForm({ open: true, editing: o });
    setPanel(null);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <p className="m-0 text-sm text-mut">Transforme objetivos grandes em pequenas entregas.</p>
        <Button size="sm" onClick={() => setForm({ open: true })}>
          <Icon name="add" size={18} />
          Nova meta
        </Button>
      </div>
      <QueryState
        query={objectives}
        rows={3}
        isEmpty={list.length === 0}
        frame={(node) => <Card>{node}</Card>}
        empty={
          <EmptyState
            icon="flag"
            title="Nenhuma meta ainda"
            text="Ex.: juntar R$ 5.000 até dezembro ou estudar inglês por 80 dias. Defina o prazo e acompanhe o ritmo."
            ctaLabel="Criar meta"
            onCta={() => setForm({ open: true })}
          />
        }
      >
        <YearHero
          goals={goals}
          year={year}
          today={today}
          min={Math.min(thisYear, ...years)}
          max={Math.max(thisYear + 1, ...years)}
          onYearChange={setPickedYear}
        />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(320px,1fr)]">
          <TodayPanel
            objectives={list}
            today={today}
            onRegister={(o) => setPanel({ kind: o.metric === "checklist" ? "detail" : "entry", id: o.id })}
            onTimer={(o) => {
              startTimerFor(o.id);
              document.getElementById("timer-de-estudo")?.scrollIntoView({ block: "center", behavior: "smooth" });
            }}
          />
          <StudyTimerCard objectives={list} onRegister={(id, session) => setPanel({ kind: "entry", id, session })} />
        </div>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <PaceChart goals={goals} year={year} today={today} />
          <AreaProgress goals={goals} year={year} today={today} />
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <SectionHeader title="Metas" />
            <Button size="xs" variant="secondary" aria-pressed={table} onClick={() => setTable((v) => !v)}>
              <Icon name={table ? "grid_view" : "table_rows"} size={16} />
              {table ? "Ver como cards" : "Ver como tabela"}
            </Button>
          </div>
          <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
            <ChoiceChip variant="ink" size="xs" selected={activeFilter === "all"} onClick={() => setFilter("all")}>
              Todas
            </ChoiceChip>
            {areas.map((a) => (
              <ChoiceChip key={a.value} variant="ink" size="xs" selected={activeFilter === a.value} onClick={() => setFilter(a.value)}>
                <span aria-hidden className="size-2 rounded-full" style={{ background: a.color }} />
                {a.label}
              </ChoiceChip>
            ))}
            <ChoiceChip variant="ink" size="xs" selected={activeFilter === "done"} onClick={() => setFilter("done")}>
              Alcançadas
            </ChoiceChip>
          </div>
          {shown.length && table ? (
            <ObjectivesTable objectives={shown} today={today} onOpen={(o) => setPanel({ kind: "detail", id: o.id })} onEdit={edit} onDelete={setDeleting} />
          ) : shown.length ? (
            // Cards do mesmo tamanho; com uma lista aberta, só a linha dela cresce.
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:not-has-[[data-list-open]]:auto-rows-fr xl:grid-cols-3">
              {shown.map((o) => (
                <ObjectiveCard
                  key={o.id}
                  objective={o}
                  today={today}
                  onOpen={() => setPanel({ kind: "detail", id: o.id })}
                  onRegister={() => setPanel({ kind: "entry", id: o.id })}
                  onHistory={() => setPanel({ kind: "history", id: o.id })}
                  onEdit={() => edit(o)}
                  onDelete={() => setDeleting(o)}
                />
              ))}
            </div>
          ) : (
            <Card>
              <EmptyState compact icon="emoji_events" title="Nenhuma meta alcançada ainda" text="Quando concluir uma meta, ela aparece aqui e na sua linha do tempo." />
            </Card>
          )}
        </div>

        <WeekReview objectives={list} today={today} />
        <ConsistencyMap objectives={list} year={year} today={today} />
      </QueryState>
      {objectives.data ? <BackupActions objectives={list} today={today} /> : null}

      {opened && panel?.kind === "detail" ? (
        <ObjectiveDetail
          objective={opened}
          onOpenChange={(o) => !o && setPanel(null)}
          onRegister={() => setPanel({ kind: "entry", id: opened.id })}
          onHistory={() => setPanel({ kind: "history", id: opened.id })}
          onEdit={() => edit(opened)}
        />
      ) : null}
      {opened && panel?.kind === "entry" ? (
        <EntryDialog
          objective={opened}
          session={panel.session}
          onClose={() => setPanel(null)}
          onEdit={() => edit(opened)}
          onSaved={() => panel.session && updateTimer((t) => dropSession(t, panel.session!.id))}
        />
      ) : null}
      {opened && panel?.kind === "history" ? <HistoryDialog objective={opened} onClose={() => setPanel(null)} /> : null}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && !del.isPending && setDeleting(null)}
        title={`Excluir "${deleting?.title ?? ""}"?`}
        text="A lista e os registros dela são apagados e não dá para desfazer. Tarefas e hábitos vinculados continuam existindo."
        confirmLabel="Excluir"
        busy={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
      {formOpen ? (
        <ObjectiveDialog key={form.editing?.id ?? "new"} open onOpenChange={(o) => !o && closeForm()} objective={form.editing} />
      ) : null}
    </div>
  );
}
