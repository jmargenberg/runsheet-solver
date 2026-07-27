import { useMemo } from 'react';
import { useStore } from '../../store/store';
import { useBoardData } from '../board/BoardData';
import { computeAnalytics } from '../../domain/analytics';
import { BUCKET_KEYS, bucketSet, bucketShow, type Priority } from '../../domain/model';
import { Histogram } from './Histogram';

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontSize: 10.5,
        fontWeight: 800,
        letterSpacing: 1.5,
        color: 'var(--gold)',
        margin: '20px 0 10px',
      }}
    >
      {children}
    </div>
  );
}

/** A quiet horizontal ratio bar: kept vs total. */
function RatioBar({
  label,
  kept,
  total,
  testid,
}: {
  label: string;
  kept: number;
  total: number;
  testid: string;
}) {
  const pct = total === 0 ? 1 : kept / total;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }}>
      <span style={{ width: 58, color: 'var(--plum-soft)' }}>{label}</span>
      <div
        style={{
          flex: 1,
          height: 12,
          borderRadius: 3,
          background: 'var(--plum-a08)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${String(Math.round(pct * 100))}%`,
            height: '100%',
            background: 'var(--sage)',
            transition: 'width 0.3s',
          }}
        />
      </div>
      <span data-testid={testid} style={{ fontWeight: 700, color: 'var(--plum-soft)' }}>
        {kept}/{total}
      </span>
    </div>
  );
}

/** Aggregate distribution view (spec §6.4): the whole arrangement at a glance. */
export function Analytics() {
  const doc = useStore((s) => s.doc);
  const { report, performers } = useBoardData();

  const analytics = useMemo(() => {
    if (!doc) return null;
    return computeAnalytics(doc.arrangement, Object.values(doc.acts), performers, report);
  }, [doc, performers, report]);

  if (!doc || !analytics) return null;

  const single = doc.showMode === 'single';
  const loadBuckets = single ? BUCKET_KEYS.filter((b) => bucketShow(b) === 'early') : BUCKET_KEYS;
  const maxLoad = Math.max(1, ...loadBuckets.map((b) => analytics.load[b].performers));
  const priorities: Priority[] = ['critical', 'medium', 'low'];
  const anyRules = priorities.some((p) => analytics.rules[p].met + analytics.rules[p].violated > 0);

  return (
    <div data-testid="analytics">
      <div
        style={{
          fontFamily: 'var(--font-serif)',
          fontWeight: 700,
          fontSize: 22,
          color: 'var(--plum)',
        }}
      >
        Analytics
      </div>
      <div style={{ fontSize: 11, color: 'var(--plum-ghost)', margin: '4px 0 2px' }}>
        The whole arrangement at a glance. Updates with every edit.
      </div>

      <Histogram />

      {!single && (
        <>
          <SectionTitle>SINGLE-SHOW ADHERENCE</SectionTitle>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <RatioBar
              label="High pref"
              kept={analytics.adherence.high.kept}
              total={analytics.adherence.high.total}
              testid="adherence-high"
            />
            <RatioBar
              label="Medium"
              kept={analytics.adherence.medium.kept}
              total={analytics.adherence.medium.total}
              testid="adherence-medium"
            />
          </div>
          <div style={{ fontSize: 10, color: 'var(--plum-ghost)', marginTop: 6, lineHeight: 1.5 }}>
            Of multi-class performers who prefer one show: how many actually sit in one.
          </div>
        </>
      )}

      <SectionTitle>{single ? 'SET LOAD' : 'SHOW / SET LOAD'}</SectionTitle>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11 }}>
        {loadBuckets.map((b) => (
          <div key={b} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 78, color: 'var(--plum-soft)' }}>
              {single
                ? bucketSet(b) === 'set1'
                  ? 'Set 1'
                  : 'Set 2'
                : `${bucketShow(b) === 'early' ? 'Early' : 'Late'} · ${
                    bucketSet(b) === 'set1' ? 'Set 1' : 'Set 2'
                  }`}
            </span>
            <div
              style={{
                height: 12,
                borderRadius: 3,
                background: 'var(--plum-a25)',
                width: `${String(Math.round((analytics.load[b].performers / maxLoad) * 130))}px`,
                transition: 'width 0.3s',
              }}
            />
            <span
              data-testid={`load-${b}`}
              style={{ fontWeight: 700, color: 'var(--plum-soft)', whiteSpace: 'nowrap' }}
            >
              {analytics.load[b].acts} acts · {analytics.load[b].performers}
            </span>
          </div>
        ))}
      </div>

      <SectionTitle>RULES</SectionTitle>
      {anyRules ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {priorities.map((p) => {
            const r = analytics.rules[p];
            if (r.met + r.violated === 0) return null;
            return (
              <RatioBar
                key={p}
                label={p === 'critical' ? 'Critical' : p === 'medium' ? 'Medium' : 'Low'}
                kept={r.met}
                total={r.met + r.violated}
                testid={`rules-${p}`}
              />
            );
          })}
        </div>
      ) : (
        <div style={{ fontSize: 11, color: 'var(--plum-ghost)', fontStyle: 'italic' }}>
          No rules defined yet.
        </div>
      )}

      <SectionTitle>HEAVY CHANGES</SectionTitle>
      <div data-testid="heavy-health" style={{ fontSize: 11, color: 'var(--plum-soft)' }}>
        {analytics.heavy.total === 0 ? (
          <span style={{ fontStyle: 'italic', color: 'var(--plum-ghost)' }}>
            No heavy changes marked. Mark one from an act&apos;s cast list (✦).
          </span>
        ) : (
          <>
            <strong
              style={{
                color: analytics.heavy.tight > 0 ? 'var(--heat-1-ink)' : 'var(--sage)',
              }}
            >
              {analytics.heavy.tight}
            </strong>{' '}
            of {analytics.heavy.total} heavy changes are below gap 2.
          </>
        )}
      </div>
    </div>
  );
}
