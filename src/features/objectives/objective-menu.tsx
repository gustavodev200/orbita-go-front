"use client";

import { Icon } from "@/components/orbita/icon";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Objective } from "@/lib/api/schemas";

/** Menu "⋯" da meta, no card e na tabela: editar e excluir. */
export function ObjectiveMenu({ objective: o, onEdit, onDelete }: { objective: Objective; onEdit: () => void; onDelete: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Opções de ${o.title}`}
        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-transparent text-mut outline-none hover:bg-sf2 data-[state=open]:bg-sf2"
      >
        <Icon name="more_horiz" size={20} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem tone="info" onSelect={onEdit}>
          <Icon name="edit" />
          Editar
        </DropdownMenuItem>
        <DropdownMenuItem tone="danger" onSelect={onDelete}>
          <Icon name="delete" />
          Excluir
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
