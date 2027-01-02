"use client";

import { Card } from "@/components/ui/card";
import type { Objective } from "@/lib/api/schemas";
import { areaOf, formatAmount, objectiveProgress } from "../catalog";
import { ObjectiveMenu } from "../objective-menu";
import { expectedAt, statusOf, targetOf, valueAt } from "../stats";
import { STATUS, periodLabel } from "./objective-card";

/** As mesmas metas dos cards, em tabela, para comparar números. */
export function ObjectivesTable({
  objectives,
  today,
  onOpen,
  onEdit,
  onDelete,
}: {
  objectives: Objective[];
  today: string;
  onOpen: (o: Objective) => void;
  onEdit: (o: Objective) => void;
  onDelete: (o: Objective) => void;
}) {
  const th = "px-3 py-3 text-left text-xs leading-none font-medium whitespace-nowrap text-mut";
  const td = "px-3 py-3 whitespace-nowrap";
  return (
    <Card padding="none" className="overflow-x-auto">
      <table className="w-full border-collapse text-sm leading-[1.3]">
        <thead>
          <tr>
            <th className={th}>Meta</th>
            <th className={th}>Área</th>
            <th className={`${th} text-right`}>Atual</th>
            <th className={`${th} text-right`}>Alvo</th>
            <th className={`${th} text-right`}>%</th>
            <th className={`${th} text-right`}>Ideal hoje</th>
            <th className={th}>Período</th>
            <th className={th}>Situação</th>
            <th className={th} aria-label="Opções" />
          </tr>
        </thead>
        <tbody>
          {objectives.map((o) => {
            const ideal = expectedAt(o, today);
            return (
              <tr key={o.id} className="border-t">
                <td className="min-w-[180px] px-3 py-3">
                  <button type="button" onClick={() => onOpen(o)} className="text-left font-semibold hover:underline">
                    {o.title}
                  </button>
                </td>
                <td className={td}>
                  <span aria-hidden className="mr-1.5 inline-block size-2 rounded-full" style={{ background: areaOf(o.area).color }} />
                  {areaOf(o.area).label}
                </td>
                <td className={`${td} num text-right`}>{formatAmount(o, valueAt(o, today))}</td>
                <td className={`${td} num text-right`}>{targetOf(o) ? formatAmount(o, targetOf(o)) : "—"}</td>
                <td className={`${td} num text-right font-semibold`}>{objectiveProgress(o)}%</td>
                <td className={`${td} num text-right`}>{ideal === null ? "—" : `${Math.round(ideal)}%`}</td>
                <td className={td}>{periodLabel(o, today)}</td>
                <td className={td}>{STATUS[statusOf(o, today)].label}</td>
                <td className="py-1 pr-3">
                  <ObjectiveMenu objective={o} onEdit={() => onEdit(o)} onDelete={() => onDelete(o)} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}
