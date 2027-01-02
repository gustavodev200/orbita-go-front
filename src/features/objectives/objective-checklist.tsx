"use client";

import { useState } from "react";

import { CheckCircle } from "@/components/orbita/check-circle";
import { Icon } from "@/components/orbita/icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { Objective } from "@/lib/api/schemas";
import { cn } from "@/lib/utils";
import { canCountItems, isReading, plural, shortDay } from "./catalog";
import { useMilestoneActions } from "./hooks";
import { ListItemDialog, PageField } from "./list-item-dialog";
import { MAX_ITEMS, MAX_TITLE, freshItems, hostOf, nameFromUrl, newItems, toLink } from "./list-items";

/** Lista da meta (livros, artigos, etapas): nome e, se quiser, link. Usada na página da meta. */
export function ObjectiveChecklist({ objective: o }: { objective: Objective }) {
  const items = useMilestoneActions();
  const [text, setText] = useState("");
  const [link, setLink] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const countable = canCountItems(o);
  const book = isReading(o);
  const edited = o.milestones.find((m) => m.id === editing);
  const sorted = [...o.milestones].sort((a, b) => Number(a.done) - Number(b.done));

  const add = () => {
    if ((!text.trim() && !link.trim()) || items.add.isPending) return;
    const url = link.trim() ? toLink(link) : null;
    if (url === "") return setMessage("Esse link não parece válido. Ex.: teste.com");
    const lines = text.split("\n").filter((l) => l.trim());
    if (url && lines.length > 1) return setMessage("Para usar o campo de link, adicione um item por vez.");
    const { fresh, repeated } = url
      ? newItems(o.milestones, [{ url, title: (lines[0]?.trim() || nameFromUrl(url)).slice(0, MAX_TITLE) }])
      : freshItems(o.milestones, text);
    const already = repeated ? `${plural(repeated, "já estava", "já estavam")} na lista` : "";
    if (o.milestones.length + fresh.length > MAX_ITEMS) return setMessage(`Cada lista guarda até ${MAX_ITEMS} itens.`);
    if (!fresh.length) return setMessage(already || "Escreva pelo menos um nome ou link.");
    items.add.mutate(
      { id: o.id, items: fresh },
      {
        onSuccess: () => {
          setText("");
          setLink("");
          setMessage([plural(fresh.length, "item guardado", "itens guardados"), already].filter(Boolean).join(" · "));
        },
      },
    );
  };

  return (
    <div className="flex flex-col gap-1">
      {countable ? (
        <label className="mb-1 flex items-center justify-between gap-3 text-[13px] leading-[1.35] text-mut">
          Marcar como feito soma 1 em {o.unit || "quantidade"}
          <Switch checked={o.countItems} disabled={items.count.isPending} onCheckedChange={(countItems) => items.count.mutate({ id: o.id, countItems })} />
        </label>
      ) : null}
      {sorted.length ? (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {sorted.map((m) => {
            const sub = [m.url && hostOf(m.url), m.done && m.doneAt && `feito em ${shortDay(m.doneAt)}`].filter(Boolean).join(" · ");
            return (
              <li key={m.id} className="flex items-center gap-1 py-1 pl-1">
                <CheckCircle
                  checked={m.done}
                  disabled={items.toggle.isPending}
                  onCheckedChange={(done) => items.toggle.mutate({ id: o.id, milestoneId: m.id, done })}
                  label={m.title}
                />
                <div className="ml-2 min-w-0 flex-1">
                  {m.url ? (
                    <a
                      href={m.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn("text-[15px] leading-[1.3] break-words text-ink underline underline-offset-2", m.done && "text-mut line-through")}
                    >
                      {m.title}
                    </a>
                  ) : (
                    <span className={cn("text-[15px] leading-[1.3] break-words", m.done && "text-mut line-through")}>{m.title}</span>
                  )}
                  {sub ? <span className="mt-0.5 block truncate text-xs leading-[1.35] text-mut">{sub}</span> : null}
                  {book && !m.done ? <PageField key={m.page} objectiveId={o.id} item={m} /> : null}
                </div>
                <button
                  type="button"
                  aria-label={`Editar item ${m.title}`}
                  onClick={() => setEditing(m.id)}
                  className="flex size-8 shrink-0 items-center justify-center rounded-full text-mut opacity-70 hover:bg-sf2 hover:text-ink hover:opacity-100"
                >
                  <Icon name="edit" size={18} />
                </button>
                <button
                  type="button"
                  aria-label={`Remover item ${m.title}`}
                  onClick={() => items.remove.mutate({ id: o.id, milestoneId: m.id, counted: !!m.entryId })}
                  className="flex size-8 shrink-0 items-center justify-center rounded-full text-mut opacity-70 hover:bg-sf2 hover:text-ink hover:opacity-100"
                >
                  <Icon name="close" size={18} />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      <form
        className="mt-1 flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <textarea
          rows={text.includes("\n") ? 4 : 1}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setMessage("");
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            add();
          }}
          placeholder={book ? "Nome do livro" : "Nome (ou vários, um por linha)"}
          aria-label="Novo item"
          className="min-h-12 w-full resize-none rounded-3xl bg-sf2 px-4 py-3 text-[15px] leading-[1.45] text-ink outline-none placeholder:text-mut focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--g)_45%,transparent)]"
        />
        <div className="flex gap-2">
          <Input
            tone="raised"
            containerClassName="flex-1"
            icon={<Icon name="link" size={20} className="text-mut" />}
            inputMode="url"
            autoCapitalize="none"
            value={link}
            onChange={(e) => {
              setLink(e.target.value);
              setMessage("");
            }}
            placeholder="Link (opcional)"
            aria-label="Link do novo item"
          />
          <Button type="submit" variant="secondary" className="px-3.5" disabled={(!text.trim() && !link.trim()) || items.add.isPending} aria-label="Adicionar item">
            <Icon name="add" size={20} />
          </Button>
        </div>
      </form>
      <div role="status" className="text-xs leading-[1.4] text-mut empty:hidden">
        {message}
      </div>
      {edited ? <ListItemDialog key={edited.id} objectiveId={o.id} item={edited} book={book} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}
