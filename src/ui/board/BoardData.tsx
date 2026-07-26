import { createContext, useContext, useMemo } from 'react';
import type { ActId, PerformerId } from '../../domain/ids';
import type { Performer, RunDocument } from '../../domain/model';
import { computeAdjacency, type AdjacencyReport } from '../../domain/adjacency';
import { multiShowPalette } from '../theme';

export interface BoardData {
  readonly report: AdjacencyReport;
  readonly performers: readonly Performer[];
  /** Cast per act, name-sorted. */
  readonly rosterByAct: ReadonlyMap<ActId, readonly Performer[]>;
  /** Distinct colour per split performer (multi-show mode, spec §6.2b). */
  readonly multiShowColors: ReadonlyMap<PerformerId, string>;
}

const Ctx = createContext<BoardData | null>(null);

export const useBoardData = (): BoardData => {
  const data = useContext(Ctx);
  if (!data) throw new Error('useBoardData outside provider');
  return data;
};

export function BoardDataProvider({
  doc,
  children,
}: {
  doc: RunDocument;
  children: React.ReactNode;
}) {
  const value = useMemo<BoardData>(() => {
    const performers = Object.values(doc.performers);
    const report = computeAdjacency(doc.arrangement, performers);

    const rosterByAct = new Map<ActId, Performer[]>();
    for (const p of performers) {
      for (const e of p.enrolments) {
        const list = rosterByAct.get(e.actId) ?? [];
        list.push(p);
        rosterByAct.set(e.actId, list);
      }
    }
    for (const list of rosterByAct.values()) {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }

    const split = performers
      .filter((p) => report.heats.get(p.id)?.multiShow)
      .sort((a, b) => a.name.localeCompare(b.name));
    const multiShowColors = new Map<PerformerId, string>(
      split.map((p, i) => [p.id, multiShowPalette[i % multiShowPalette.length] ?? '#5c2e4f']),
    );

    return { report, performers, rosterByAct, multiShowColors };
  }, [doc.performers, doc.arrangement]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
