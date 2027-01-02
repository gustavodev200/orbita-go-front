"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";

import { CheckCircle } from "@/components/orbita/check-circle";
import { Icon } from "@/components/orbita/icon";
import { FieldLabel } from "@/components/orbita/panel";
import { EmptyState, QueryState } from "@/components/orbita/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Objective } from "@/lib/api/schemas";
import { formatDM, todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { createTask } from "@/features/tasks/api";
import { useTasks, useToggleTask } from "@/features/tasks/hooks";
import { useHabits } from "@/features/habits/hooks";
import { habitRate } from "@/features/habits/consistency";
import { useApiMutation } from "@/features/rewards/use-api-mutation";
import { taskKeys } from "@/features/tasks/api";
import { linkTask, objectiveKeys } from "./api";
import { areaOf, deadlineLabel, formatAmount, horizonLabel, isReading, objectiveProgress } from "./catalog";
import { StatusPill } from "./dashboard/objective-card";
import { DeleteObjectiveDialog } from "./delete-objective-dialog";
import { EntryDialog, EntryList, HistoryDialog, SavingsPlanBox, planOf, savedAverage } from "./entries";
import { useCompleteObjective, useDeleteObjective, useLinkActions, useObjectives } from "./hooks";
import { objectiveAnchor } from "./list-view";
import { ObjectiveChecklist } from "./objective-checklist";
import { ObjectiveDialog } from "./objective-dialog";
import { statusOf } from "./stats";

const PICK = "__pick";

function SectionTitle({ icon, children, count }: { icon: string; children: React.ReactNode; count?: string }) {
  return (
    <div className="flex items-center gap-2 pt-1">
      <Icon name={icon} size={20} className="text-mut" />
      <div className="flex-1 text-[15px] leading-none font-semibold">{children}</div>
      {count ? <span className="num text-[13px] leading-none text-mut">{count}</span> : null}
    </div>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex size-8 shrink-0 items-center justify-center rounded-full text-mut opacity-70 hover:bg-sf2 hover:text-ink hover:opacity-100"
    >
      <Icon name="close" size={18} />
    </button>
  );
}

/** Página da meta: caminho de volta, resumo, lista, registros, tarefas e hábitos vinculados. */
export function ObjectivePage({ id }: { id: string }) {
  const objectives = useObjectives();
  const router = useRouter();
  const del = useDeleteObjective();
  const [panel, setPanel] = useState<"entry" | "history" | "edit" | "delete" | null>(null);
  const close = () => setPanel(null);
  const o = objectives.data?.find((x) => x.id === id);
  const back = o ? `/metas#${objectiveAnchor(id)}` : "/metas";

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <Button asChild size="sm" variant="secondary" className="no-underline">
          <Link href={back} aria-label="Voltar para metas">
            <Icon name="arrow_back" size={18} />
            Voltar
          </Link>
        </Button>
        <nav aria-label="Caminho" className="min-w-0 flex-1">
          <ol className="m-0 flex list-none items-center gap-1 p-0 text-sm leading-[1.3]">
            <li>
              <Link href={back} className="text-mut no-underline hover:text-ink hover:underline">
                Metas
              </Link>
            </li>
            <li aria-hidden className="flex text-mut">
              <Icon name="chevron_right" size={18} />
            </li>
            <li aria-current="page" className="min-w-0 truncate font-medium text-ink">
              {o?.title ?? "Meta"}
            </li>
          </ol>
        </nav>
      </div>
      <QueryState
        query={objectives}
        rows={4}
        // Ao excluir, a meta some da lista um instante antes de a página trocar.
        isEmpty={!o && !del.isSuccess}
        frame={(node) => <Card>{node}</Card>}
        empty={
          <EmptyState icon="flag" title="Meta não encontrada" text="Ela pode ter sido excluída." ctaLabel="Ver metas" onCta={() => router.push("/metas")} />
        }
      >
        {o ? (
          <ObjectiveSections
            objective={o}
            onRegister={() => setPanel("entry")}
            onHistory={() => setPanel("history")}
            onEdit={() => setPanel("edit")}
            onDelete={() => setPanel("delete")}
          />
        ) : null}
      </QueryState>

      {o && panel === "entry" ? <EntryDialog objective={o} onClose={close} onEdit={() => setPanel("edit")} /> : null}
      {o && panel === "history" ? <HistoryDialog objective={o} onClose={close} /> : null}
      {o && panel === "edit" ? <ObjectiveDialog open onOpenChange={(open) => !open && close()} objective={o} /> : null}
      {o ? (
        <DeleteObjectiveDialog
          objective={panel === "delete" ? o : null}
          busy={del.isPending}
          onClose={close}
          onConfirm={() => del.mutate(o.id, { onSuccess: () => router.replace("/metas") })}
        />
      ) : null}
    </div>
  );
}

function ObjectiveSections({
  objective: o,
  onRegister,
  onHistory,
  onEdit,
  onDelete,
}: {
  objective: Objective;
  onRegister: () => void;
  onHistory: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const qc = useQueryClient();
  const tasks = useTasks();
  const habits = useHabits();
  const toggleTask = useToggleTask();
  const links = useLinkActions();
  const complete = useCompleteObjective();
  const [newTask, setNewTask] = useState("");

  const createLinkedTask = useApiMutation({
    mutationFn: async (title: string) => {
      const t = await createTask({ title, priority: "medium", dueDate: null });
      return linkTask(o.id, t.id, true);
    },
    invalidate: [taskKeys.all],
    onSuccess: (updated) => {
      qc.setQueryData<Objective[]>(objectiveKeys.all, (old) => old?.map((x) => (x.id === updated.id ? updated : x)));
      setNewTask("");
    },
  });

  const allTasks = tasks.data ?? [];
  const linkableTasks = allTasks.filter((t) => !t.done && !o.tasks.some((x) => x.id === t.id));
  const linkableHabits = (habits.data ?? []).filter((h) => !o.habits.some((x) => x.id === h.id));
  const doneSteps = o.milestones.filter((m) => m.done).length;
  const doneTasks = o.tasks.filter((t) => t.done).length;
  const progress = objectiveProgress(o);
  const all100 = progress === 100 && !o.completed;

  const today = todayISO();
  const numeric = o.metric !== "checklist";
  const plan = planOf(o, today);
  const average = savedAverage(o, today);

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-5">
        <Card className="flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-full text-white" style={{ background: o.color }}>
              <Icon name={o.icon} size={24} />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="m-0 text-xl leading-[1.25] font-semibold break-words">{o.title}</h2>
              <div className="mt-1.5 text-[13px] leading-[1.4] text-mut">
                {areaOf(o.area).label} · {horizonLabel(o.horizon)}
                {o.deadline ? ` · ${deadlineLabel(o.deadline)}` : ""}
              </div>
              <div className="mt-2.5 flex">
                <StatusPill status={statusOf(o, today)} />
              </div>
            </div>
          </div>

          {o.expectedResult || o.why ? (
            <div className="flex flex-col gap-3 rounded-2xl bg-sf2 px-4 py-3.5">
              {o.expectedResult ? (
                <div>
                  <FieldLabel className="mb-1.5">Resultado esperado</FieldLabel>
                  <div className="text-[15px] leading-[1.4]">{o.expectedResult}</div>
                </div>
              ) : null}
              {o.why ? (
                <div>
                  <FieldLabel className="mb-1.5">Por que importa</FieldLabel>
                  <div className="text-sm leading-[1.45] text-mut">{o.why}</div>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <span className="text-[13px] text-mut">{o.completed ? "Meta concluída" : numeric ? `${formatAmount(o, o.current)} de ${formatAmount(o, o.target ?? 0)}` : "Conclusão"}</span>
              <span className="num text-xl leading-none font-semibold">{progress}%</span>
            </div>
            <Progress value={progress} color={o.color} size="md" aria-label={`${progress}% concluído`} />
            {all100 ? (
              <div className="text-[13px] leading-[1.4] text-mut">Tudo feito por aqui. Marque a meta como alcançada para ela entrar na sua linha do tempo.</div>
            ) : null}
          </div>
          {plan ? <SavingsPlanBox plan={plan} /> : null}
          <div className="flex flex-wrap gap-2">
            <Button
              className="flex-1"
              variant={o.completed ? "secondary" : "primary"}
              disabled={complete.isPending}
              onClick={() => complete.mutate({ id: o.id, completed: !o.completed })}
            >
              <Icon name={o.completed ? "undo" : "flag"} size={20} />
              {o.completed ? "Reabrir meta" : "Marcar como alcançada"}
            </Button>
            <Button variant="secondary" className="flex-1" onClick={onEdit}>
              <Icon name="edit" size={20} />
              Editar
            </Button>
            <Button variant="secondary" className="flex-1" onClick={onDelete}>
              <Icon name="delete" size={20} />
              Excluir
            </Button>
          </div>
        </Card>

        <Card className="flex flex-col gap-4">
          <SectionTitle icon="checklist" count={o.milestones.length ? `${doneSteps}/${o.milestones.length}` : undefined}>
            {isReading(o) ? "Livros" : "Lista"}
          </SectionTitle>
          <ObjectiveChecklist objective={o} />
        </Card>
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        {numeric ? (
          <Card className="flex flex-col gap-4">
            <SectionTitle icon="history" count={o.entries.length ? String(o.entries.length) : undefined}>
              Registros
            </SectionTitle>
            {average ? <div className="text-[13px] leading-[1.4] text-mut">{average}</div> : null}
            <EntryList objective={o} />
            <div className="flex flex-wrap gap-2">
              {o.entries.length ? (
                <Button variant="secondary" className="flex-1" onClick={onHistory}>
                  <Icon name="edit" size={20} />
                  Editar histórico
                </Button>
              ) : null}
              {!o.completed ? (
                <Button variant="secondary" className="flex-1" onClick={onRegister}>
                  <Icon name="add" size={20} />
                  Registrar
                </Button>
              ) : null}
            </div>
          </Card>
        ) : null}
        <Card className="flex flex-col gap-4">
          <SectionTitle icon="task_alt" count={o.tasks.length ? `${doneTasks}/${o.tasks.length}` : undefined}>
            Tarefas vinculadas
          </SectionTitle>
          <div className="flex flex-col gap-1">
            {o.tasks.map((t) => {
              const full = allTasks.find((x) => x.id === t.id);
              const done = full?.done ?? t.done;
              return (
                <div key={t.id} className="flex items-center gap-3 py-1 pl-1">
                  <CheckCircle
                    checked={done}
                    disabled={!full}
                    onCheckedChange={() => {
                      if (!full) return;
                      toggleTask(full);
                      qc.setQueryData<Objective[]>(objectiveKeys.all, (old) =>
                        old?.map((x) => (x.id === o.id ? { ...x, tasks: x.tasks.map((y) => (y.id === t.id ? { ...y, done: !done, doneAt: done ? null : today } : y)) } : x)),
                      );
                    }}
                    label={t.title}
                  />
                  <span className={cn("min-w-0 flex-1 text-[15px] leading-[1.3]", done && "text-mut line-through")}>
                    {t.title}
                    {t.dueDate ? <span className="ml-1.5 text-xs text-mut">{formatDM(t.dueDate)}</span> : null}
                  </span>
                  <RemoveButton label={`Desvincular ${t.title}`} onClick={() => links.task.mutate({ id: o.id, taskId: t.id, linked: false })} />
                </div>
              );
            })}
            <form
              className="mt-1 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (newTask.trim()) createLinkedTask.mutate(newTask.trim());
              }}
            >
              <Input
                tone="raised"
                containerClassName="flex-1"
                value={newTask}
                onChange={(e) => setNewTask(e.target.value)}
                placeholder="Nova tarefa para esta meta"
                aria-label="Nova tarefa para esta meta"
                maxLength={140}
              />
              <Button type="submit" variant="secondary" disabled={!newTask.trim() || createLinkedTask.isPending} aria-label="Criar tarefa">
                <Icon name="add" size={20} />
              </Button>
            </form>
            {linkableTasks.length ? (
              <Select value={PICK} onValueChange={(taskId) => taskId !== PICK && links.task.mutate({ id: o.id, taskId, linked: true })}>
                <SelectTrigger icon="link" aria-label="Vincular tarefa existente" className="mt-1 w-full justify-start">
                  <SelectValue>Vincular tarefa existente</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={PICK} disabled>
                    Escolha uma tarefa
                  </SelectItem>
                  {linkableTasks.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
          </div>
        </Card>
        <Card className="flex flex-col gap-4">
          <SectionTitle icon="self_improvement">Hábitos que sustentam a meta</SectionTitle>
          <div className="flex flex-col gap-2">
            {o.habits.map((h) => {
              const full = habits.data?.find((x) => x.id === h.id);
              const rate = full ? habitRate(full) : null;
              return (
                <div key={h.id} className="flex items-center gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-full text-white" style={{ background: h.color }}>
                    <Icon name={h.icon} size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] leading-none font-medium">{h.name}</div>
                    <div className="mt-1 text-xs leading-none text-mut">
                      {rate === null ? "Sem dados ainda" : `${rate}% nos últimos 30 dias`}
                      {full?.streak ? ` · ${full.streak} seguidos` : ""}
                    </div>
                  </div>
                  <RemoveButton label={`Desvincular ${h.name}`} onClick={() => links.habit.mutate({ id: o.id, habitId: h.id, linked: false })} />
                </div>
              );
            })}
            {linkableHabits.length ? (
              <Select value={PICK} onValueChange={(habitId) => habitId !== PICK && links.habit.mutate({ id: o.id, habitId, linked: true })}>
                <SelectTrigger icon="link" aria-label="Vincular hábito" className="w-full justify-start">
                  <SelectValue>Vincular hábito</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={PICK} disabled>
                    Escolha um hábito
                  </SelectItem>
                  {linkableHabits.map((h) => (
                    <SelectItem key={h.id} value={h.id}>
                      {h.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : o.habits.length === 0 ? (
              <div className="text-[13px] leading-[1.4] text-mut">Crie hábitos em Hábitos e vincule aqui (ex.: estudar inglês 20 min por dia).</div>
            ) : null}
          </div>
        </Card>
      </div>
    </div>
  );
}
