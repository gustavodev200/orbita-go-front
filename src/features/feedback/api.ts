import { z } from "zod";

import { get, send } from "@/lib/api/client";
import { feedbackSchema, type FeedbackKind, type FeedbackStatus } from "@/lib/api/schemas";

export const feedbackKeys = { all: ["feedback"] as const };

export type FeedbackInput = { kind: FeedbackKind; title: string; description: string | null };

export const getFeedback = () => get("/feedback", z.array(feedbackSchema));
export const createFeedback = (input: FeedbackInput) => send("post", "/feedback", feedbackSchema, input);
export const updateFeedback = (id: string, status: FeedbackStatus) => send("patch", `/feedback/${id}`, feedbackSchema, { status });
export const deleteFeedback = (id: string) => send("delete", `/feedback/${id}`, z.object({ ok: z.boolean() }));
