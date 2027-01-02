"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";

import type { Objective } from "@/lib/api/schemas";
import { useApiMutation } from "@/features/rewards/use-api-mutation";
import { habitKeys } from "@/features/habits/api";
import { taskKeys } from "@/features/tasks/api";
import {
  addEntry,
  addMilestones,
  createObjective,
  deleteEntry,
  deleteMilestone,
  deleteObjective,
  getObjectives,
  linkHabit,
  linkTask,
  objectiveKeys,
  restoreObjectives,
  updateEntries,
  updateMilestone,
  updateObjective,
  type EntryEdit,
  type EntryInput,
  type ListItem,
  type ListItemEdit,
  type ObjectiveInput,
} from "./api";
import { celebrate } from "./celebrate";

export function useObjectives() {
  return useQuery({ queryKey: objectiveKeys.all, queryFn: getObjectives });
}

/** Troca a meta atualizada no cache (as rotas de etapa/vínculo devolvem a meta inteira) e comemora marcos. */
function useReplaceObjective() {
  const qc = useQueryClient();
  return (o: Objective) => {
    const before = qc.getQueryData<Objective[]>(objectiveKeys.all)?.find((x) => x.id === o.id);
    qc.setQueryData<Objective[]>(objectiveKeys.all, (old) => old?.map((x) => (x.id === o.id ? o : x)));
    if (before) celebrate(before, o);
  };
}

export function useSaveObjective(onDone?: (o: Objective) => void) {
  return useApiMutation({
    mutationFn: async ({ id, input, items = [] }: { id?: string; input: ObjectiveInput; items?: ListItem[] }) => {
      if (id) return updateObjective(id, input);
      const created = await createObjective(input);
      return items.length ? addMilestones(created.id, items) : created;
    },
    invalidate: [objectiveKeys.all],
    message: (_o, v) => (v.id ? "Meta salva" : "Meta criada"),
    onSuccess: (o) => onDone?.(o),
  });
}

export function useCompleteObjective() {
  const replace = useReplaceObjective();
  return useApiMutation({
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) => updateObjective(id, { completed }),
    invalidate: [["timeline"]],
    message: (o) => (o.completed ? "Meta concluída" : "Meta reaberta"),
    onSuccess: replace,
  });
}

export function useDeleteObjective() {
  return useApiMutation({
    mutationFn: (id: string) => deleteObjective(id),
    invalidate: [objectiveKeys.all, taskKeys.all, habitKeys.all],
    message: () => "Meta excluída",
  });
}

export function useMilestoneActions() {
  const replace = useReplaceObjective();
  const add = useApiMutation({
    mutationFn: ({ id, items }: { id: string; items: ListItem[] }) => addMilestones(id, items),
    onSuccess: replace,
  });
  const toggle = useApiMutation({
    mutationFn: ({ id, milestoneId, done }: { id: string; milestoneId: string; done: boolean }) =>
      updateMilestone(id, milestoneId, { done }),
    onSuccess: replace,
  });
  const edit = useApiMutation({
    mutationFn: ({ id, milestoneId, input }: { id: string; milestoneId: string; input: ListItemEdit }) => updateMilestone(id, milestoneId, input),
    message: (_o, v) => (v.input.title ? "Item salvo" : "Página salva"),
    onSuccess: replace,
  });
  const remove = useApiMutation({
    mutationFn: ({ id, milestoneId }: { id: string; milestoneId: string; counted?: boolean }) => deleteMilestone(id, milestoneId),
    message: (_o, v) => (v.counted ? "Item apagado. O progresso que ele somou continua valendo." : undefined),
    onSuccess: replace,
  });
  const count = useApiMutation({
    mutationFn: ({ id, countItems }: { id: string; countItems: boolean }) => updateObjective(id, { countItems }),
    message: (o) => (o.countItems ? "Vale para os próximos que você marcar." : "Marcar como feito não mexe mais no progresso."),
    onSuccess: replace,
  });
  return { add, toggle, edit, remove, count };
}

export function useAddEntry(onDone?: () => void) {
  const replace = useReplaceObjective();
  return useApiMutation({
    mutationFn: ({ id, input }: { id: string; input: EntryInput }) => addEntry(id, input),
    message: () => "Progresso registrado",
    onSuccess: (o) => {
      replace(o);
      onDone?.();
    },
  });
}

export function useUpdateEntries(onDone?: () => void) {
  const replace = useReplaceObjective();
  return useApiMutation({
    mutationFn: ({ id, ...input }: { id: string; entries: EntryEdit[]; removed: string[] }) => updateEntries(id, input),
    message: () => "Histórico salvo",
    onSuccess: (o) => {
      replace(o);
      onDone?.();
    },
  });
}

export function useRestoreObjectives(onDone?: () => void) {
  const qc = useQueryClient();
  return useApiMutation({
    mutationFn: restoreObjectives,
    invalidate: [taskKeys.all, habitKeys.all, ["timeline"]],
    message: () => "Backup restaurado",
    onSuccess: (list) => {
      qc.setQueryData(objectiveKeys.all, list);
      onDone?.();
    },
  });
}

export function useDeleteEntry() {
  const replace = useReplaceObjective();
  return useApiMutation({
    mutationFn: ({ id, entryId }: { id: string; entryId: string }) => deleteEntry(id, entryId),
    message: () => "Registro excluído",
    onSuccess: replace,
  });
}

export function useLinkActions() {
  const replace = useReplaceObjective();
  const task = useApiMutation({
    mutationFn: ({ id, taskId, linked }: { id: string; taskId: string; linked: boolean }) => linkTask(id, taskId, linked),
    invalidate: [taskKeys.all],
    onSuccess: replace,
  });
  const habit = useApiMutation({
    mutationFn: ({ id, habitId, linked }: { id: string; habitId: string; linked: boolean }) => linkHabit(id, habitId, linked),
    invalidate: [habitKeys.all],
    onSuccess: replace,
  });
  return { task, habit };
}
