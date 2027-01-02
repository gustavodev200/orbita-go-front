"use client";

import { ConfirmDialog } from "@/components/orbita/confirm-dialog";
import type { Objective } from "@/lib/api/schemas";

/** Confirmação de excluir meta, igual na lista e na página da meta. */
export function DeleteObjectiveDialog({
  objective,
  busy,
  onClose,
  onConfirm,
}: {
  objective: Objective | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <ConfirmDialog
      open={!!objective}
      onOpenChange={(open) => !open && !busy && onClose()}
      title={`Excluir "${objective?.title ?? ""}"?`}
      text="A lista e os registros dela são apagados e não dá para desfazer. Tarefas e hábitos vinculados continuam existindo."
      confirmLabel="Excluir"
      busy={busy}
      onConfirm={onConfirm}
    />
  );
}
