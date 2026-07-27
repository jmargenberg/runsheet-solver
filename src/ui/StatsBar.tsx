import { useMemo } from 'react';
import { useStore } from '../store/store';
import { balanceReport, bucketSizes } from '../domain/balance';
import { computeAdjacency } from '../domain/adjacency';

/** Stats strip under the top bar (design 3a): acts · performers · balance,
 *  with live pills for quick changes, gap-1 tightness and split performers. */
export function StatsBar() {
  const doc = useStore((s) => s.doc);

  const report = useMemo(
    () => (doc ? computeAdjacency(doc.arrangement, Object.values(doc.performers)) : null),
    [doc],
  );

  if (!doc || !report || Object.keys(doc.acts).length === 0) return null;

  const single = doc.showMode === 'single';
  const actCount = Object.keys(doc.acts).length;
  const performerCount = Object.keys(doc.performers).length;
  const sizes = bucketSizes(doc.arrangement);
  const balance = balanceReport(sizes, doc.showMode);
  // both mode compares the shows; single mode compares the two sets
  const balanceText = single
    ? `${sizes['early/set1']}/${sizes['early/set2']}`
    : `${balance.earlyTotal}/${balance.lateTotal}`;
  const quick = report.histogram.g0;
  const tight = report.histogram.g1;
  const both = [...report.heats.values()].filter((h) => h.multiShow).length;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '12px 32px',
        borderBottom: '1px solid var(--plum-a08)',
      }}
    >
      <span
        data-testid="stats-summary"
        style={{ fontSize: 12, color: 'var(--plum-muted)', fontWeight: 600 }}
      >
        {actCount} acts · {performerCount} performers · balance {balanceText}
        {!balance.balanced && (
          <span style={{ color: 'var(--gold)', fontWeight: 800 }}> — uneven</span>
        )}
      </span>
      <span
        data-testid="stat-quick"
        style={{
          marginLeft: 'auto',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '4px 12px',
          borderRadius: 999,
          background: 'var(--heat-0-bg)',
          color: 'var(--heat-0)',
          fontSize: 12,
          fontWeight: 700,
        }}
      >
        <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--heat-0)' }} />
        {quick} quick change{quick === 1 ? '' : 's'}
      </span>
      <span
        data-testid="stat-tight"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '4px 12px',
          borderRadius: 999,
          background: 'var(--heat-1-bg)',
          color: 'var(--heat-1-ink)',
          fontSize: 12,
          fontWeight: 700,
        }}
      >
        <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--heat-1)' }} />
        {tight} at gap 1
      </span>
      {!single && (
        <span
          data-testid="stat-both"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '4px 12px',
            borderRadius: 999,
            background: 'var(--plum-a08)',
            color: 'var(--plum)',
            fontSize: 12,
            fontWeight: 700,
          }}
        >
          {both} in both shows
        </span>
      )}
    </div>
  );
}
