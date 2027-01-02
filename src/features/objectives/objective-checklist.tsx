"use client";

import { useState } from "react";

import { CheckCircle } from "@/components/orbita/check-circle";
import { Icon } from "@/components/orbita/icon";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { Objective } from "@/lib/api/schemas";
import { cn } from "@/lib/utils";
import { canCountItems, plural, shortDay } from "./catalog";
import { useMilestoneActions } from "./hooks";
import { MAX_ITEMS, freshItems, hostOf } from "./list-items";

/** Lista da meta (livros, artigos, etapas): nome e, se quiser, link. Usada no card e no detalhe. */
export function ObjectiveChecklist({ objective: o }: { objective: Objective }) {
  const items = useMilestoneActions();
  const [text, setText] = useState("");
  const [message, setMessage] = useState("");
  const countable = canCountItems(o);
  const sorted = [...o.milestones].sort((a, b) => Number(a.done) - Number(b.done));

  const add = () => {
    if (!text.trim() || items.add.isPending) return;
    const { fresh, repeated } = freshItems(o.milestones, text);
    const already = repeated ? `${plural(repeated, "já estava", "já estavam")} na lista` : "";
    if (o.milestones.length + fresh.length > MAX_ITEMS) return setMessage(`Cada lista guarda até ${MAX_ITEMS} itens.`);
    if (!fresh.length) return setMessage(already || "Escreva pelo menos um nome ou link.");
    items.add.mutate(
      { id: o.id, items: fresh },
      {
        onSuccess: () => {
          setText("");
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
        <ul className="m-0 flex max-h-80 list-none flex-col gap-1 overflow-y-auto p-0">
          {sorted.map((m) => {
            const sub = [m.url && hostOf(m.url), m.done && m.doneAt && `feito em ${shortDay(m.doneAt)}`].filter(Boolean).join(" · ");
            return (
              <li key={m.id} className="flex items-center gap-3 py-1 pl-1">
                <CheckCircle
                  checked={m.done}
                  disabled={items.toggle.isPending}
                  onCheckedChange={(done) => items.toggle.mutate({ id: o.id, milestoneId: m.id, done })}
                  label={m.title}
                />
                <span className="min-w-0 flex-1">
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
                </span>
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
        className="mt-1 flex items-end gap-2"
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
          placeholder="Nome ou link (cole vários, um por linha)"
          aria-label="Novo item"
          className="min-h-12 min-w-0 flex-1 resize-none rounded-3xl bg-sf2 px-4 py-3 text-[15px] leading-[1.45] text-ink outline-none placeholder:text-mut focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--g)_45%,transparent)]"
        />
        <Button type="submit" variant="secondary" className="px-3.5" disabled={!text.trim() || items.add.isPending} aria-label="Adicionar item">
          <Icon name="add" size={20} />
        </Button>
      </form>
      <div role="status" className="text-xs leading-[1.4] text-mut empty:hidden">
        {message}
      </div>
    </div>
  );
}
