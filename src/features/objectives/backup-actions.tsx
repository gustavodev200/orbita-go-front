"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/orbita/confirm-dialog";
import { Icon } from "@/components/orbita/icon";
import { Button } from "@/components/ui/button";
import type { Objective } from "@/lib/api/schemas";
import { updateTimer, useStudyTimer } from "@/features/study-timer/timer";
import { downloadBackup, readBackup, type Backup } from "./backup";
import { plural } from "./catalog";
import { useRestoreObjectives } from "./hooks";

/** Baixar e restaurar metas, histórico e sessões do timer. */
export function BackupActions({ objectives, today }: { objectives: Objective[]; today: string }) {
  const timer = useStudyTimer();
  const file = useRef<HTMLInputElement>(null);
  const [backup, setBackup] = useState<Backup | null>(null);
  const restore = useRestoreObjectives(() => {
    const saved = backup?.timer;
    // Não mexe numa sessão em andamento.
    if (saved) updateTimer((t) => ({ ...t, sessions: saved.sessions, days: saved.days }));
    setBackup(null);
  });

  const pick = async (f: File) => {
    const read = readBackup(await f.text());
    if (!read) return toast.error("Esse arquivo não é um backup de metas.");
    if (!read.objectives.length) return toast.error("Não há metas nesse arquivo.");
    setBackup(read);
  };
  const count = backup?.objectives.length ?? 0;
  const replacing = backup?.mode === "replace" && objectives.length > 0;

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Button size="sm" variant="ghost" disabled={!objectives.length} onClick={() => downloadBackup(objectives, timer.data, today)}>
        <Icon name="download" />
        Baixar backup
      </Button>
      <Button size="sm" variant="ghost" onClick={() => file.current?.click()}>
        <Icon name="upload" />
        Restaurar
      </Button>
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        aria-label="Arquivo de backup"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void pick(f);
        }}
      />
      <ConfirmDialog
        open={!!backup}
        onOpenChange={(o) => !o && !restore.isPending && setBackup(null)}
        title={replacing ? "Trocar suas metas pelo backup?" : "Restaurar backup?"}
        text={
          replacing
            ? `Suas metas de agora (${objectives.length}) serão trocadas pelas ${count} do arquivo, com o histórico. Não dá para desfazer.`
            : `${plural(count, "meta do arquivo entra", "metas do arquivo entram")} na sua lista, com o histórico. As atuais não mudam.`
        }
        confirmLabel="Restaurar"
        busy={restore.isPending}
        onConfirm={() => backup && restore.mutate({ mode: backup.mode, objectives: backup.objectives })}
      />
    </div>
  );
}
