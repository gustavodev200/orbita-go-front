import { z } from "zod";

import { send, get } from "@/lib/api/client";
import { objectiveSchema, type ObjectiveArea, type ObjectiveHorizon, type ObjectiveMetric } from "@/lib/api/schemas";

export const objectiveKeys = { all: ["objectives"] as const };

export type ObjectiveInput = {
  title: string;
  why: string | null;
  expectedResult: string | null;
  horizon: ObjectiveHorizon;
  area: ObjectiveArea;
  metric: ObjectiveMetric;
  target: number | null;
  unit: string | null;
  startDate: string | null;
  deadline: string | null;
  icon: string;
  color: string;
};

export const getObjectives = () => get("/objectives", z.array(objectiveSchema));
export const createObjective = (input: ObjectiveInput & { milestones?: string[] }) =>
  send("post", "/objectives", objectiveSchema, input);
export const updateObjective = (id: string, input: Partial<ObjectiveInput> & { completed?: boolean }) =>
  send("patch", `/objectives/${id}`, objectiveSchema, input);
export const deleteObjective = (id: string) => send("delete", `/objectives/${id}`, objectiveSchema);

export const addMilestone = (id: string, title: string) =>
  send("post", `/objectives/${id}/milestones`, objectiveSchema, { title });
export const updateMilestone = (id: string, milestoneId: string, input: { title?: string; done?: boolean }) =>
  send("patch", `/objectives/${id}/milestones/${milestoneId}`, objectiveSchema, input);
export const deleteMilestone = (id: string, milestoneId: string) =>
  send("delete", `/objectives/${id}/milestones/${milestoneId}`, objectiveSchema);

export type EntryInput = { day: string; amount?: number; minutes?: number | null; note?: string | null };
export const addEntry = (id: string, input: EntryInput) => send("post", `/objectives/${id}/entries`, objectiveSchema, input);
export const deleteEntry = (id: string, entryId: string) => send("delete", `/objectives/${id}/entries/${entryId}`, objectiveSchema);

export const linkTask = (id: string, taskId: string, linked: boolean) =>
  send(linked ? "put" : "delete", `/objectives/${id}/tasks/${taskId}`, objectiveSchema);
export const linkHabit = (id: string, habitId: string, linked: boolean) =>
  send(linked ? "put" : "delete", `/objectives/${id}/habits/${habitId}`, objectiveSchema);
