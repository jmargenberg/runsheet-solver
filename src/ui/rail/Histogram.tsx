import { useBoardData } from '../board/BoardData';

/** Tightest-changeover histogram (spec §6.4) — the single most useful summary
 *  of Tier 2 health. Lives under the cue sheet, per design 3a. */
export function Histogram() {
  const { report } = useBoardData();
  const h = report.histogram;
  const max = Math.max(1, h.g0, h.g1, h.g2, h.g3plus);
  const rows = [
    { label: 'gap 0', value: h.g0, color: 'var(--heat-0)', testid: 'hist-g0' },
    { label: 'gap 1', value: h.g1, color: 'var(--heat-1)', testid: 'hist-g1' },
    { label: 'gap 2', value: h.g2, color: 'var(--heat-2)', testid: 'hist-g2' },
    { label: 'gap 3+', value: h.g3plus, color: 'var(--sage)', testid: 'hist-g3' },
  ];
  return (
    <div
      style={{
        marginTop: 20,
        borderTop: '1px solid var(--plum-a15)',
        paddingTop: 16,
      }}
    >
      <div
        style={{
          fontSize: 10.5,
          fontWeight: 800,
          letterSpacing: 1.5,
          color: 'var(--gold)',
          marginBottom: 10,
        }}
      >
        TIGHTEST CHANGEOVERS
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          fontSize: 11,
          color: 'var(--plum-soft)',
        }}
      >
        {rows.map((r) => (
          <div key={r.label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 44 }}>{r.label}</span>
            <div
              style={{
                height: 12,
                borderRadius: 3,
                background: r.color,
                width: `${Math.round((r.value / max) * 150)}px`,
                minWidth: r.value > 0 ? 6 : 0,
                transition: 'width 0.3s',
              }}
            />
            <span data-testid={r.testid} style={{ fontWeight: 700 }}>
              {r.value}
            </span>
          </div>
        ))}
      </div>
      <div
        style={{
          fontSize: 10,
          color: 'var(--plum-ghost)',
          marginTop: 8,
          lineHeight: 1.5,
        }}
      >
        Per performer with 2+ acts: their tightest gap. Interval and the turnaround count as a full
        break.
      </div>
    </div>
  );
}
