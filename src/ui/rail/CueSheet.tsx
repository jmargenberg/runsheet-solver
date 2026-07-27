import { useMemo } from 'react';
import { useStore } from '../../store/store';
import { useBoardData } from '../board/BoardData';
import { COMFORTABLE } from '../../domain/adjacency';
import { evaluateConstraints } from '../../domain/constraints';
import { scoreArrangement } from '../../domain/score';
import { positionOf } from '../../domain/arrangement';
import type { ActId, PerformerId } from '../../domain/ids';
import type { BucketKey, Priority } from '../../domain/model';
import { bucketSet, bucketShow } from '../../domain/model';
import { Histogram } from './Histogram';

const bucketLabel = (b: BucketKey, single: boolean): string => {
  const set = bucketSet(b) === 'set1' ? 'Set 1' : 'Set 2';
  return single ? set : `${bucketShow(b) === 'early' ? 'Early' : 'Late'} show · ${set}`;
};

interface CueEntry {
  readonly key: string;
  readonly who: string;
  readonly label: string;
  readonly labelBg: string;
  readonly labelColor: string;
  readonly edge: string;
  readonly route: string;
  readonly where: string;
  readonly performerId?: PerformerId;
  readonly actId?: ActId;
}

/** Live score breakdown after every edit and solve (spec §5 Reporting). */
function ScoreSummary() {
  const doc = useStore((s) => s.doc);
  const settings = useStore((s) => s.settings);
  const { report, performers } = useBoardData();
  const breakdown = useMemo(() => {
    if (!doc) return null;
    return scoreArrangement(doc.arrangement, Object.values(doc.acts), performers, settings, report);
  }, [doc, performers, settings, report]);
  if (!breakdown) return null;
  const rules =
    breakdown.constraintViolations.critical +
    breakdown.constraintViolations.medium +
    breakdown.constraintViolations.low;
  const split = [...report.heats.values()].filter((h) => h.multiShow).length;
  return (
    <div
      data-testid="score-summary"
      style={{
        background: 'var(--panel)',
        borderRadius: 10,
        padding: '10px 12px',
        boxShadow: 'var(--shadow-chip)',
        fontSize: 11,
        color: 'var(--plum-soft)',
        display: 'flex',
        flexWrap: 'wrap',
        gap: '4px 12px',
      }}
    >
      <span>
        score{' '}
        <strong data-testid="score-total" style={{ color: 'var(--plum)' }}>
          {Math.round(breakdown.total)}
        </strong>
      </span>
      <span>
        <strong style={{ color: breakdown.consecutive > 0 ? 'var(--heat-0)' : 'var(--sage)' }}>
          {breakdown.consecutive}
        </strong>{' '}
        conflicts
      </span>
      <span>
        <strong style={{ color: rules > 0 ? 'var(--heat-1-ink)' : 'var(--sage)' }}>{rules}</strong>{' '}
        rules broken
      </span>
      {doc?.showMode === 'both' && (
        <span>
          <strong style={{ color: 'var(--plum)' }}>{split}</strong> split across shows
        </span>
      )}
    </div>
  );
}

const scrollToAct = (actName: string) => {
  document
    .querySelector(`[data-testid="act-card-${actName}"]`)
    ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
};

/** Every current problem, worst first, clickable to spotlight (spec §6.3). */
export function CueSheet() {
  const doc = useStore((s) => s.doc);
  const setTrackedPerformer = useStore((s) => s.setTrackedPerformer);
  const selectAct = useStore((s) => s.selectAct);
  const { report, performers } = useBoardData();

  const entries = useMemo<CueEntry[]>(() => {
    if (!doc) return [];
    const single = doc.showMode === 'single';
    const actName = (id: ActId) => doc.acts[id]?.name ?? '?';
    const out: CueEntry[] = [];

    // 1. Hard conflicts — back-to-back appearances
    for (const c of report.conflicts) {
      const p = performers.find((x) => x.id === c.performerId);
      out.push({
        key: `conflict-${c.performerId}-${c.a}`,
        who: p?.name ?? '?',
        label: 'QUICK CHANGE',
        labelBg: 'var(--heat-0)',
        labelColor: '#fff',
        edge: 'var(--heat-0)',
        route: `${actName(c.a)} → ${actName(c.b)}`,
        where: bucketLabel(c.bucket, single),
        performerId: c.performerId,
        actId: c.a,
      });
    }

    // 2. Heavy changes running tight (gap < 2)
    for (const p of performers) {
      const heat = report.heats.get(p.id);
      if (!heat) continue;
      for (const e of p.enrolments) {
        if (!e.heavyChange) continue;
        const gap = heat.perAct.get(e.actId) ?? COMFORTABLE;
        if (gap >= 2 || gap <= 0) continue; // gap 0 already listed above
        const pos = positionOf(doc.arrangement, e.actId);
        out.push({
          key: `heavy-${p.id}-${e.actId}`,
          who: p.name,
          label: 'HEAVY CHANGE · TIGHT',
          labelBg: 'var(--heat-1)',
          labelColor: '#fff',
          edge: 'var(--heat-1)',
          route: `${actName(e.actId)} — gap ${gap}`,
          where: pos ? bucketLabel(pos.bucket, single) : '',
          performerId: p.id,
          actId: e.actId,
        });
      }
    }

    // 3. Violated class constraints, critical first
    const violations = evaluateConstraints(doc.arrangement, Object.values(doc.acts));
    const order: Priority[] = ['critical', 'medium', 'low'];
    for (const priority of order) {
      for (const v of violations.filter((x) => x.constraint.priority === priority)) {
        const pos = positionOf(doc.arrangement, v.actId);
        const c = v.constraint;
        const describe = (): string => {
          switch (c.type) {
            case 'mustBeInShow':
              return `must be in the ${c.show} show`;
            case 'mustBeInSet':
              return `must be in ${c.set === 'set1' ? 'set 1' : 'set 2'}`;
            case 'preferOpening':
              return 'prefers to open the show';
            case 'preferClosing':
              return 'prefers to close the show';
            case 'sameShowAs':
              return `same show as ${actName(c.other)}`;
            case 'notSameSetAs':
              return `not same set as ${actName(c.other)}`;
            case 'notAdjacentTo':
              return `not adjacent to ${actName(c.other)}`;
          }
        };
        out.push({
          key: `rule-${v.actId}-${c.type}-${'other' in c ? c.other : ''}`,
          who: actName(v.actId),
          label: `RULE · ${priority.toUpperCase()}`,
          labelBg: priority === 'critical' ? 'var(--heat-0)' : 'rgba(196,148,58,0.22)',
          labelColor: priority === 'critical' ? '#fff' : '#8a5a12',
          edge: priority === 'critical' ? 'var(--heat-0)' : 'var(--gold)',
          route: describe(),
          where: pos ? bucketLabel(pos.bucket, single) : '',
          actId: v.actId,
        });
      }
    }

    // 4. Gap-1 changeovers
    for (const p of performers) {
      const heat = report.heats.get(p.id);
      if (heat?.tightest !== 1) continue;
      const tightActs = [...heat.perAct.entries()].filter(([, g]) => g === 1);
      const first = tightActs[0];
      if (!first) continue;
      const pos = positionOf(doc.arrangement, first[0]);
      out.push({
        key: `tight-${p.id}`,
        who: p.name,
        label: 'GAP 1',
        labelBg: 'var(--heat-1-bg)',
        labelColor: 'var(--heat-1-ink)',
        edge: 'var(--heat-1)',
        route: tightActs.map(([a]) => actName(a)).join(' · '),
        where: pos ? bucketLabel(pos.bucket, single) : '',
        performerId: p.id,
        actId: first[0],
      });
    }

    // 5. Split-show performers whose preference is High
    for (const p of performers) {
      const heat = report.heats.get(p.id);
      if (!heat?.multiShow || p.singleShowPref !== 'high') continue;
      out.push({
        key: `split-${p.id}`,
        who: p.name,
        label: 'IN BOTH SHOWS',
        labelBg: 'var(--plum-a08)',
        labelColor: 'var(--plum)',
        edge: 'var(--plum)',
        route: `${p.enrolments.length} classes, prefers one show`,
        where: '',
        performerId: p.id,
      });
    }

    return out;
  }, [doc, report, performers]);

  if (!doc) return null;

  return (
    <div>
      <div
        style={{
          fontFamily: 'var(--font-serif)',
          fontWeight: 700,
          fontSize: 22,
          color: 'var(--plum)',
        }}
      >
        Cue sheet
      </div>
      <div style={{ fontSize: 11, color: 'var(--plum-ghost)', margin: '4px 0 14px' }}>
        Every current problem, worst first. Click to spotlight on the board.
      </div>
      <ScoreSummary />
      <div style={{ height: 14 }} />
      {entries.length === 0 && (
        <div
          data-testid="cue-clear"
          style={{ fontSize: 12.5, color: 'var(--sage)', fontWeight: 700 }}
        >
          No problems — this arrangement is clean.
        </div>
      )}
      <div data-testid="cue-list" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {entries.map((e) => (
          <button
            key={e.key}
            data-testid={`cue-${e.key}`}
            onClick={() => {
              if (e.performerId) setTrackedPerformer(e.performerId);
              if (e.actId && !e.performerId) selectAct(e.actId);
              const name = e.actId ? (doc.acts[e.actId]?.name ?? null) : null;
              if (name) scrollToAct(name);
            }}
            style={{
              cursor: 'pointer',
              background: 'var(--panel)',
              borderRadius: 10,
              padding: '10px 12px',
              border: 'none',
              borderLeft: `4px solid ${e.edge}`,
              boxShadow: 'var(--shadow-chip)',
              textAlign: 'left',
              fontFamily: 'var(--font-sans)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--plum-deep)' }}>
                {e.who}
              </span>
              <span
                style={{
                  fontSize: 9.5,
                  fontWeight: 800,
                  letterSpacing: 0.5,
                  padding: '2px 8px',
                  borderRadius: 999,
                  background: e.labelBg,
                  color: e.labelColor,
                }}
              >
                {e.label}
              </span>
            </div>
            <div style={{ fontSize: 11, color: 'var(--plum-soft)', marginTop: 3 }}>{e.route}</div>
            {e.where && (
              <div
                style={{
                  fontSize: 10,
                  color: 'var(--plum-ghost)',
                  marginTop: 2,
                  letterSpacing: 0.5,
                }}
              >
                {e.where}
              </div>
            )}
          </button>
        ))}
      </div>
      <Histogram />
    </div>
  );
}
