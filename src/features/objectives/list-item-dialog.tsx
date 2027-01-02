"use client";

import { useState } from "react";

import { FieldLabel, PanelBody, PanelFooter, PanelHeader } from "@/components/orbita/panel";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Objective } from "@/lib/api/schemas";
import { useMilestoneActions } from "./hooks";
import { MAX_TITLE, pageError, parsePage, toLink } from "./list-items";

/** Editar item da lista: nome, link e, em livros, página atual e total. */
export function ListItemDialog({ objectiveId, item, book, onClose }: { objectiveId: string; item: Objective["milestones"][number]; book: boolean; onClose: () => void }) {
  const { edit } = useMilestoneActions();
  const [title, setTitle] = useState(item.title);
  const [link, setLink] = useState(item.url ?? "");
  const [page, setPage] = useState(String(item.page ?? ""));
  const [pages, setPages] = useState(String(item.pages ?? ""));

  const url = link.trim() ? toLink(link) : null;
  const error = url === "" ? "Esse link não parece válido. Ex.: teste.com" : pageError(parsePage(page), parsePage(pages));
  const label = book ? "Editar livro" : "Editar item";

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={label}>
      <PanelHeader title={label} onClose={onClose} />
      <form
        className="contents"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim() || error) return;
          const input = { title: title.trim(), url, ...(book ? { page: parsePage(page), pages: parsePage(pages) } : {}) };
          edit.mutate({ id: objectiveId, milestoneId: item.id, input }, { onSuccess: onClose });
        }}
      >
        <PanelBody className="gap-4">
          <div>
            <FieldLabel>Nome</FieldLabel>
            <Input tone="raised" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Nome do item" maxLength={MAX_TITLE} />
          </div>
          <div>
            <FieldLabel>Link (opcional)</FieldLabel>
            <Input tone="raised" inputMode="url" autoCapitalize="none" value={link} onChange={(e) => setLink(e.target.value)} placeholder="Ex.: teste.com" aria-label="Link do item" aria-invalid={url === ""} />
            <div className="mt-2 text-[13px] leading-[1.4] text-mut">Clicar no nome abre esse endereço.</div>
          </div>
          {book ? (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <FieldLabel>Página atual</FieldLabel>
                <Input tone="raised" inputMode="numeric" value={page} onChange={(e) => setPage(onlyDigits(e.target.value))} placeholder="45" aria-label="Página em que parei" />
              </div>
              <div>
                <FieldLabel>Total de páginas</FieldLabel>
                <Input tone="raised" inputMode="numeric" value={pages} onChange={(e) => setPages(onlyDigits(e.target.value))} placeholder="Opcional" aria-label="Total de páginas" />
              </div>
            </div>
          ) : null}
          {error ? (
            <div role="alert" className="text-[13px] leading-[1.4] text-rd">
              {error}
            </div>
          ) : null}
        </PanelBody>
        <PanelFooter>
          <Button type="submit" size="lg" block disabled={!title.trim() || !!error || edit.isPending}>
            Salvar
          </Button>
        </PanelFooter>
      </form>
    </Dialog>
  );
}

const onlyDigits = (s: string) => s.replace(/\D/g, "").slice(0, 5);

/** Página em que a pessoa parou, direto na linha do livro. Salva ao sair do campo ou com Enter. */
export function PageField({ objectiveId, item }: { objectiveId: string; item: Objective["milestones"][number] }) {
  const { edit } = useMilestoneActions();
  const [text, setText] = useState(String(item.page ?? ""));
  const page = parsePage(text);
  const error = pageError(page, item.pages);

  const save = () => {
    if (error || page === item.page) return;
    edit.mutate({ id: objectiveId, milestoneId: item.id, input: { page } }, { onError: () => setText(String(item.page ?? "")) });
  };

  return (
    <div className="mt-1.5">
      <label className="flex w-fit items-center gap-1.5 text-[13px] leading-none text-mut">
        Página
        <input
          inputMode="numeric"
          value={text}
          onChange={(e) => setText(onlyDigits(e.target.value))}
          onBlur={save}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          placeholder="—"
          aria-label={`Página em que parei: ${item.title}`}
          aria-invalid={!!error}
          className="num h-8 w-16 rounded-full bg-sf2 text-center text-[15px] font-semibold text-ink outline-none placeholder:text-mut focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--g)_45%,transparent)]"
        />
        {item.pages ? `de ${item.pages}` : null}
      </label>
      {error ? (
        <div role="alert" className="mt-1 text-xs leading-[1.35] text-rd">
          {error}
        </div>
      ) : null}
    </div>
  );
}
