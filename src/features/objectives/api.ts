import { z } from "zod";

import { send, get } from "@/lib/api/client";
import { objectiveSchema, type ObjectiveArea, type ObjectiveHorizon, type ObjectiveKind, type ObjectiveMetric } from "@/lib/api/schemas";

export const objectiveKeys = { all: ["objectives"] as const };

export type ObjectiveInput = {
  title: string;
  why: string | null;
  expectedResult: string | null;
  horizon: ObjectiveHorizon;
  area: ObjectiveArea;
  metric: ObjectiveMetric;
  kind: ObjectiveKind;
  target: number | null;
  marks: number[];
  unit: string | null;
  startDate: string | null;
  deadline: string | null;
  icon: string;
  color: string;
};

export const getObjectives = () => get("/objectives", z.array(objectiveSchema));
export const createObjective = (input: ObjectiveInput & { milestones?: string[] }) =>
  send("post", "/objectives", objectiveSchema, input);
export const updateObjective = (id: string, input: Partial<ObjectiveInput> & { completed?: boolean; countItems?: boolean }) =>
  send("patch", `/objectives/${id}`, objectiveSchema, input);
export const deleteObjective = (id: string) => send("delete", `/objectives/${id}`, objectiveSchema);

export type ListItem = { title: string; url: string | null };
export type ListItemEdit = Partial<ListItem> & { done?: boolean; page?: number | null; pages?: number | null };
export const addMilestones = (id: string, items: ListItem[]) =>
  send("post", `/objectives/${id}/milestones/batch`, objectiveSchema, { items });
export const updateMilestone = (id: string, milestoneId: string, input: ListItemEdit) =>
  send("patch", `/objectives/${id}/milestones/${milestoneId}`, objectiveSchema, input);
export const deleteMilestone = (id: string, milestoneId: string) =>
  send("delete", `/objectives/${id}/milestones/${milestoneId}`, objectiveSchema);

export type EntryInput = { day: string; amount?: number; minutes?: number | null; note?: string | null };
export const addEntry = (id: string, input: EntryInput) => send("post", `/objectives/${id}/entries`, objectiveSchema, input);
export type EntryEdit = { id: string; day: string; amount: number; minutes: number | null };
export const updateEntries = (id: string, input: { entries: EntryEdit[]; removed: string[] }) =>
  send("patch", `/objectives/${id}/entries`, objectiveSchema, input);
export const deleteEntry = (id: string, entryId: string) => send("delete", `/objectives/${id}/entries/${entryId}`, objectiveSchema);

export const restoreObjectives = (input: { mode: "replace" | "merge"; objectives: unknown[] }) =>
  send("post", "/objectives/restore", z.array(objectiveSchema), input);

export const linkTask = (id: string, taskId: string, linked: boolean) =>
  send(linked ? "put" : "delete", `/objectives/${id}/tasks/${taskId}`, objectiveSchema);
export const linkHabit = (id: string, habitId: string, linked: boolean) =>
  send(linked ? "put" : "delete", `/objectives/${id}/habits/${habitId}`, objectiveSchema);
