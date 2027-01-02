"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { get, send } from "@/lib/api/client";
import { studyTimerSchema, type StudyTimer } from "@/lib/api/schemas";
import { getQueryClient } from "@/lib/query-client";
import { END_BREAK, END_FOCUS, cancelChimes, scheduleChimes } from "./chime";
import { BREAK_MS, focusLeft, isActive, onBreak, settle, toggle } from "./logic";

// O estado vive no cache do React Query e é salvo no servidor a cada ação (não a cada
// segundo). Fica fora do React para seguir valendo ao trocar de tela.

const KEY = ["study-timer"] as const;
const RETRY_MS = 10_000;

/** Última versão ainda não salva no servidor. */
let pending: StudyTimer | null = null;
let saving = false;

const current = () => getQueryClient().getQueryData<StudyTimer>(KEY);

async function flush() {
  if (saving) return;
  saving = true;
  let warned = false;
  while (pending) {
    const data = pending;
    try {
      await send("put", "/study-timer", studyTimerSchema, data);
      if (pending === data) pending = null;
    } catch {
      if (!warned) toast.error("Não consegui salvar o timer. Deixe o app aberto: vou tentar de novo.");
      warned = true;
      await new Promise((r) => setTimeout(r, RETRY_MS));
      // Saiu da conta nesse meio-tempo: não grava na conta de outra pessoa.
      if (!current()) pending = null;
    }
  }
  saving = false;
}

export function updateTimer(change: (t: StudyTimer) => StudyTimer) {
  const before = current();
  if (!before) return;
  const after = change(before);
  if (after === before) return;
  void getQueryClient().cancelQueries({ queryKey: KEY });
  getQueryClient().setQueryData(KEY, after);
  pending = after;
  void flush();
}

export function toggleTimer() {
  updateTimer((t) => {
    const next = toggle(t, Date.now());
    if (next.startedAt && next.mode === "pomodoro") {
      const left = focusLeft(next, next.startedAt);
      scheduleChimes([
        { inMs: left, notes: END_FOCUS },
        { inMs: left + BREAK_MS, notes: END_BREAK },
      ]);
    } else cancelChimes();
    return next;
  });
}

/** Começa a contar para uma meta; com sessão aberta, só avisa. */
export function startTimerFor(objectiveId: string) {
  const t = current();
  if (!t) return;
  if (isActive(t) || onBreak(t, Date.now())) {
    toast("Já há uma sessão aberta. Finalize antes de começar outra.");
    return;
  }
  updateTimer((x) => ({ ...x, objectiveId }));
  toggleTimer();
}

/** Fecha foco/pausa vencidos e avisa. */
export function beat() {
  const before = current();
  if (!before) return;
  const after = settle(before, Date.now());
  if (after === before) return;
  updateTimer(() => after);
  if (after.breakUntil) toast.success("Foco concluído! Pausa de 5 minutos.");
  else if (before.breakUntil) toast("A pausa terminou. Bora para o próximo foco?");
}

let ticking = false;
function keepTicking() {
  if (ticking) return;
  ticking = true;
  setInterval(beat, 1000);
}

export function useStudyTimer() {
  const query = useQuery({
    queryKey: KEY,
    queryFn: async () => pending ?? (await get("/study-timer", studyTimerSchema)),
    staleTime: 0,
    // Outro aparelho pode ter pausado ou registrado.
    refetchOnWindowFocus: true,
  });
  useEffect(keepTicking, []);
  return query;
}

/** Relógio de parede, atualizado enquanto `on`. */
export function useNow(on: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [on]);
  return now;
}

export const timerNow = current;
