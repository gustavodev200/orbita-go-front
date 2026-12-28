"use client";

import { useState } from "react";

import { CheckCircle } from "@/components/orbita/check-circle";
import { Icon } from "@/components/orbita/icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Objective } from "@/lib/api/schemas";
import { cn } from "@/lib/utils";
import { useMilestoneActions } from "./hooks";

/** Lista da meta pra ir marcando — usada no card e no detalhe. */
export function ObjectiveChecklist({ objective: o }: { objective: Objective }) {
  const items = useMilestoneActions();
  const [title, setTitle] = useState("");

  return (
    <div className="flex flex-col gap-1">
      {o.milestones.map((m) => (
        <div key={m.id} className="flex items-center gap-3 py-1 pl-1">
          <CheckCircle checked={m.done} onCheckedChange={(done) => items.toggle.mutate({ id: o.id, milestoneId: m.id, done })} label={m.title} />
          <span className={cn("min-w-0 flex-1 text-[15px] leading-[1.3] break-words", m.done && "text-mut line-through")}>{m.title}</span>
          <button
            type="button"
            aria-label={`Remover item ${m.title}`}
            onClick={() => items.remove.mutate({ id: o.id, milestoneId: m.id })}
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-mut opacity-70 hover:bg-sf2 hover:text-ink hover:opacity-100"
          >
            <Icon name="close" size={18} />
          </button>
        </div>
      ))}
      <form
        className="mt-1 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim()) items.add.mutate({ id: o.id, title: title.trim() }, { onSuccess: () => setTitle("") });
        }}
      >
        <Input
          tone="raised"
          containerClassName="flex-1"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Novo item"
          aria-label="Novo item"
          maxLength={120}
        />
        <Button type="submit" variant="secondary" className="px-3.5" disabled={!title.trim() || items.add.isPending} aria-label="Adicionar item">
          <Icon name="add" size={20} />
        </Button>
      </form>
    </div>
  );
}
