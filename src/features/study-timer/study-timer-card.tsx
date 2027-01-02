"use client";

import { useEffect, useState } from "react";

import { ConfirmDialog } from "@/components/orbita/confirm-dialog";
import { Icon } from "@/components/orbita/icon";
import { SegmentedControl } from "@/components/orbita/segmented-control";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Objective, StudySession } from "@/lib/api/schemas";
import { TZ, todayISO } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { shortDay } from "@/features/objectives/catalog";
import { setFloatingGoal, toggleFloating, useFloating } from "./floating";
import { EMPTY_TIMER, deleteSession, faceOf, finish, human } from "./logic";
import { cancelChimes } from "./chime";
import { toggleTimer, updateTimer, useNow, useStudyTimer } from "./timer";

const NONE = "__none";
const timeOf = (at: number) => new Date(at).toLocaleTimeString("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });

function GoalSelect({
  goals,
  value,
  onChange,
  label,
  disabled,
}: {
  goals: Objective[];
  value: string | null;
  onChange: (id: string | null) => void;
  label: string;
  disabled?: boolean;
}) {
  const selected = goals.find((g) => g.id === value);
  return (
    <Select value={selected?.id ?? NONE} onValueChange={(v) => onChange(v === NONE ? null : v)} disabled={disabled || !goals.length}>
      <SelectTrigger aria-label={label} className="w-full min-w-0 justify-between bg-sf2 shadow-none">
        <span className="min-w-0 truncate">
          <SelectValue>{selected?.title ?? (goals.length ? "Escolher meta" : "Nenhuma meta aberta")}</SelectValue>
        </span>
      </SelectTrigger>
      <SelectContent className="max-w-[calc(100vw-32px)]">
        <SelectItem value={NONE}>Escolher meta</SelectItem>
        {goals.map((g) => (
          <SelectItem key={g.id} value={g.id}>
            {g.title}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Timer de estudo: cronômetro ou Pomodoro. Cada sessão finalizada espera na lista até ir para uma meta. */
export function StudyTimerCard({ objectives, onRegister }: { objectives: Objective[]; onRegister: (objectiveId: string, session: StudySession) => void }) {
  const query = useStudyTimer();
  const ready = !!query.data;
  const timer = query.data ?? EMPTY_TIMER;
  const now = useNow(timer.startedAt > 0 || timer.breakUntil > 0);
  const face = faceOf(timer, Math.max(now, timer.startedAt));
  const floating = useFloating();
  const [deleting, setDeleting] = useState<StudySession | null>(null);

  const goals = objectives.filter((o) => !o.completed && o.metric !== "checklist");
  const goalTitle = goals.find((g) => g.id === timer.objectiveId)?.title ?? "";
  useEffect(() => setFloatingGoal(goalTitle), [goalTitle]);

  const waiting = timer.sessions.reduce((s, x) => s + x.ms, 0);

  return (
    <Card id="timer-de-estudo" role="region" aria-label="Timer de estudo" className="flex scroll-mt-24 flex-col">
      <div className="flex items-center justify-between gap-3">
        <CardTitle>Timer de estudo</CardTitle>
        <Button size="xs" variant="secondary" disabled={!ready} aria-pressed={floating} onClick={() => void toggleFloating(goalTitle)}>
          <Icon name="picture_in_picture_alt" size={16} />
          {floating ? "Fechar flutuante" : "Flutuar"}
        </Button>
      </div>

      <SegmentedControl
        ariaLabel="Modo do timer"
        className={cn("mt-4", (face.active || face.resting || !ready) && "pointer-events-none opacity-50")}
        value={timer.mode}
        onChange={(mode) => !face.active && updateTimer((t) => ({ ...t, mode }))}
        options={[
          { value: "free", label: "Livre" },
          { value: "pomodoro", label: "Pomodoro 25/5" },
        ]}
      />

      <div className="mt-5 text-center" aria-live="off">
        <div className={cn("text-[13px] leading-none", face.running ? "font-semibold text-g" : face.resting ? "font-semibold text-gd" : "text-mut")}>{face.state}</div>
        <div role="timer" aria-label="Tempo" className={cn("num mt-2.5 text-[52px] leading-none font-bold tracking-[-.02em]", !face.running && !face.resting && "text-mut")}>
          {face.clock}
        </div>
        {face.total ? <div className="mt-2.5 text-[13px] leading-none text-mut">{face.total}</div> : null}
      </div>

      <div className="mt-5 flex gap-2">
        <Button size="md" className="flex-1" variant={face.running ? "secondary" : "primary"} disabled={!ready} onClick={toggleTimer}>
          <Icon name={face.running ? "pause" : face.resting ? "skip_next" : "play_arrow"} />
          {face.action}
        </Button>
        {face.active ? (
          <Button
            size="md"
            variant="dark"
            className="flex-1"
            onClick={() => {
              cancelChimes();
              updateTimer((t) => finish(t, Date.now(), crypto.randomUUID()));
            }}
          >
            <Icon name="stop" />
            Finalizar
          </Button>
        ) : null}
      </div>

      <div className="mt-4">
        <div className="mb-2 text-[13px] leading-none font-medium text-mut">Estou estudando para</div>
        <GoalSelect goals={goals} value={timer.objectiveId} disabled={!ready} label="Meta do timer" onChange={(objectiveId) => updateTimer((t) => ({ ...t, objectiveId }))} />
      </div>

      <div className="mt-4 pt-4 [border-top-width:1px]">
        <div className="text-[13px] leading-none font-medium text-mut">Para registrar</div>
        <div className="mt-1.5 text-[13px] leading-[1.4] text-mut">
          {query.isError && !ready
            ? "Não consegui carregar o timer. Recarregue a página."
            : timer.sessions.length
              ? `${human(waiting)} esperando registro`
              : "Ao finalizar, a sessão aparece aqui para você registrar quando quiser."}
        </div>
        {timer.sessions.length ? (
          <ul aria-label="Sessões para registrar" className="m-0 mt-3 flex max-h-72 list-none flex-col gap-3 overflow-y-auto p-0">
            {[...timer.sessions].reverse().map((s) => (
              <li key={s.id} className="flex flex-col gap-2 rounded-2xl border p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm leading-none">
                    <b className="num">{human(s.ms)}</b>
                    <span className="ml-2 text-[13px] text-mut">
                      {shortDay(todayISO(new Date(s.at)))} · {timeOf(s.at)}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Apagar sessão de ${human(s.ms)}`}
                    onClick={() => setDeleting(s)}
                    className="flex size-8 shrink-0 items-center justify-center rounded-full text-mut hover:bg-sf2 hover:text-ink"
                  >
                    <Icon name="close" size={18} />
                  </button>
                </div>
                <div className="flex gap-2">
                  <div className="min-w-0 flex-1">
                    <GoalSelect
                      goals={goals}
                      value={s.objectiveId}
                      label="Meta desta sessão"
                      onChange={(objectiveId) => updateTimer((t) => ({ ...t, sessions: t.sessions.map((x) => (x.id === s.id ? { ...x, objectiveId } : x)) }))}
                    />
                  </div>
                  <Button size="sm" disabled={!goals.some((g) => g.id === s.objectiveId)} onClick={() => s.objectiveId && onRegister(s.objectiveId, s)}>
                    Registrar
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Apagar sessão?"
        text={`${deleting ? human(deleting.ms) : ""} de estudo somem sem ir para nenhuma meta.`}
        confirmLabel="Apagar"
        onConfirm={() => {
          if (deleting) updateTimer((t) => deleteSession(t, deleting.id));
          setDeleting(null);
        }}
      />
    </Card>
  );
}
