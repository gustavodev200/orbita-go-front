"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useApiMutation } from "@/features/rewards/use-api-mutation";
import { notificationKeys } from "@/features/notifications/api";
import type { Feedback, FeedbackStatus } from "@/lib/api/schemas";
import { createFeedback, deleteFeedback, feedbackKeys, getFeedback, updateFeedback, type FeedbackInput } from "./api";

export function useFeedback() {
  return useQuery({ queryKey: feedbackKeys.all, queryFn: getFeedback });
}

export function useCreateFeedback(onDone: () => void) {
  return useApiMutation({
    mutationFn: (input: FeedbackInput) => createFeedback(input),
    invalidate: [feedbackKeys.all],
    message: () => "Enviado. Obrigado!",
    onSuccess: onDone,
  });
}

export function useFeedbackStatus() {
  const qc = useQueryClient();
  return useApiMutation({
    mutationFn: ({ id, status }: { id: string; status: FeedbackStatus }) => updateFeedback(id, status),
    onSuccess: (f) => {
      qc.setQueryData<Feedback[]>(feedbackKeys.all, (old) => old?.map((x) => (x.id === f.id ? f : x)));
      // O aviso de "Feita" vai para quem reportou.
      if (f.mine) void qc.invalidateQueries({ queryKey: notificationKeys.all });
    },
    onError: () => qc.invalidateQueries({ queryKey: feedbackKeys.all }),
  });
}

export function useDeleteFeedback(onDone: () => void) {
  return useApiMutation({
    mutationFn: (id: string) => deleteFeedback(id),
    invalidate: [feedbackKeys.all],
    message: () => "Relato excluído",
    onSuccess: onDone,
  });
}
