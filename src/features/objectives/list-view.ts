import { create } from "zustand";

import type { ObjectiveArea } from "@/lib/api/schemas";

export type ListFilter = "all" | ObjectiveArea | "done";

/** Como a lista de metas estava: abrir uma meta e voltar mantém filtro, tabela e ano. */
export const useListView = create<{ filter: ListFilter; table: boolean; year: number | null }>(() => ({ filter: "all", table: false, year: null }));

/** Página da meta. */
export const objectiveHref = (id: string) => `/metas/${id}`;

/** Âncora do card ou da linha da meta na lista: voltar cai em cima dela. */
export const objectiveAnchor = (id: string) => `meta-${id}`;
