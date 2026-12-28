"use client";

import { useState } from "react";

import { ConfirmDialog } from "@/components/orbita/confirm-dialog";
import { Icon } from "@/components/orbita/icon";
import { FieldLabel, PanelBody, PanelFooter, PanelHeader } from "@/components/orbita/panel";
import { SegmentedControl, type SegmentOption } from "@/components/orbita/segmented-control";
import { EmptyState, QueryState } from "@/components/orbita/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Feedback, FeedbackKind, FeedbackStatus } from "@/lib/api/schemas";
import { formatDMY, todayISO } from "@/lib/dates";
import { useCreateFeedback, useDeleteFeedback, useFeedback, useFeedbackStatus } from "./hooks";

const STATUSES: SegmentOption<FeedbackStatus>[] = [
  { value: "todo", label: "A fazer" },
  { value: "in_progress", label: "Em progresso" },
  { value: "done", label: "Feita" },
];

const KINDS: SegmentOption<FeedbackKind>[] = [
  { value: "improvement", label: "Melhoria", icon: "lightbulb" },
  { value: "bug", label: "Bug", icon: "bug_report" },
];

function FeedbackDialog({ onClose }: { onClose: () => void }) {
  const [kind, setKind] = useState<FeedbackKind>("improvement");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const create = useCreateFeedback(onClose);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="Reportar" className="max-w-[480px]">
      <PanelHeader title="Reportar" onClose={onClose} />
      <PanelBody className="gap-4">
        <SegmentedControl value={kind} onChange={setKind} options={KINDS} ariaLabel="Tipo do relato" />
        <Input
          size="hero"
          tone="raised"
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={kind === "bug" ? "Ex.: botão salvar não responde" : "Ex.: exportar o extrato"}
          aria-label="Título"
          maxLength={120}
        />
        <div>
          <FieldLabel>Detalhes (opcional)</FieldLabel>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={kind === "bug" ? "O que você fez, o que aconteceu e o que esperava" : "Como isso ajudaria no seu dia"}
            aria-label="Detalhes"
            maxLength={2000}
            className="min-h-[110px] w-full resize-none rounded-2xl bg-sf2 px-4 py-3 text-[15px] leading-[1.45] text-ink outline-none placeholder:text-mut focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--g)_45%,transparent)]"
          />
        </div>
        <div className="text-[13px] leading-[1.4] text-mut">Todos que usam o app veem este relato com o seu primeiro nome.</div>
      </PanelBody>
      <PanelFooter>
        <Button
          size="lg"
          block
          disabled={!title.trim() || create.isPending}
          onClick={() => create.mutate({ kind, title: title.trim(), description: description.trim() || null })}
        >
          Enviar
        </Button>
      </PanelFooter>
    </Dialog>
  );
}

function FeedbackCard({ item, onDelete }: { item: Feedback; onDelete: () => void }) {
  const status = useFeedbackStatus();
  // Enquanto salva, já mostra o status escolhido.
  const current = status.isPending ? status.variables.status : item.status;
  return (
    <Card padding="md" role="article" aria-label={item.title}>
      <div className="flex items-center justify-between gap-2">
        <Badge tone={item.kind === "bug" ? "overdue" : "info"}>
          <Icon name={item.kind === "bug" ? "bug_report" : "lightbulb"} size={14} />
          {item.kind === "bug" ? "Bug" : "Melhoria"}
        </Badge>
        {item.mine ? (
          <button
            type="button"
            aria-label={`Excluir ${item.title}`}
            onClick={onDelete}
            className="flex size-8 items-center justify-center rounded-full text-mut hover:bg-sf2 hover:text-ink"
          >
            <Icon name="delete" size={18} />
          </button>
        ) : null}
      </div>
      <div className="mt-2.5 text-[15px] leading-[1.35] font-semibold break-words">{item.title}</div>
      {item.description ? <p className="mt-1.5 mb-0 text-sm leading-[1.45] break-words whitespace-pre-line text-mut">{item.description}</p> : null}
      <div className="mt-2.5 text-xs leading-none text-mut">
        {item.mine ? "Você" : (item.authorName ?? "Alguém")} · {formatDMY(todayISO(new Date(item.createdAt)))}
      </div>
      <SegmentedControl
        className="mt-3.5"
        itemClassName="h-8 text-xs"
        value={current}
        onChange={(s) => s !== current && status.mutate({ id: item.id, status: s })}
        options={STATUSES}
        ariaLabel={`Status de ${item.title}`}
      />
    </Card>
  );
}

/** Melhorias e bugs: lista única, todos veem e mudam o status. */
export function FeedbackScreen() {
  const feedback = useFeedback();
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Feedback | null>(null);
  const del = useDeleteFeedback(() => setDeleting(null));
  const list = feedback.data ?? [];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <p className="m-0 text-sm leading-[1.4] text-mut">Achou um problema ou teve uma ideia? Conte aqui.</p>
        <Button size="sm" onClick={() => setCreating(true)}>
          <Icon name="add" size={18} />
          Reportar
        </Button>
      </div>
      <QueryState
        query={feedback}
        isEmpty={list.length === 0}
        frame={(node) => <Card>{node}</Card>}
        empty={
          <EmptyState icon="bug_report" title="Nada reportado ainda" text="Bugs e ideias de melhoria aparecem aqui para todos." ctaLabel="Reportar" onCta={() => setCreating(true)} />
        }
      >
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2 xl:grid-cols-3">
          {STATUSES.map((s) => {
            const items = list.filter((f) => f.status === s.value);
            return (
              <section key={s.value} aria-label={s.label} className="flex min-w-0 flex-col gap-3">
                <h2 className="m-0 flex items-center gap-2 px-1 text-base leading-none font-semibold">
                  {s.label}
                  <span className="num text-[13px] font-normal text-mut">{items.length}</span>
                </h2>
                {items.length ? (
                  items.map((f) => <FeedbackCard key={f.id} item={f} onDelete={() => setDeleting(f)} />)
                ) : (
                  <div className="rounded-3xl border border-dashed px-4 py-6 text-center text-[13px] text-mut">Nada aqui.</div>
                )}
              </section>
            );
          })}
        </div>
      </QueryState>
      {creating ? <FeedbackDialog onClose={() => setCreating(false)} /> : null}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Excluir relato?"
        text="Ele some da lista para todos."
        confirmLabel="Excluir"
        busy={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting.id)}
      />
    </div>
  );
}
