import { useStore } from '../store/store';

const Swatch = ({ style }: { style: React.CSSProperties }) => (
  <span style={{ width: 14, height: 14, borderRadius: 999, ...style }} />
);

/** Bottom legend bar (design 3a). Pairs colour with wording; numeric badges on
 *  the chips carry the same information for colour-blind users (spec §6.2). */
export function HeatKey() {
  const viewMode = useStore((s) => s.viewMode);
  const entries: { swatch: React.CSSProperties; label: string }[] =
    viewMode === 'multi'
      ? [
          { swatch: { background: '#2e6e91' }, label: 'each split performer keeps one colour' },
          {
            swatch: { background: 'var(--plum-a07)', border: '1px solid var(--plum-a15)' },
            label: 'single-show performers',
          },
        ]
      : [
          {
            swatch: { background: 'var(--plum-a07)', border: '1px solid var(--plum-a15)' },
            label: 'comfortable',
          },
          { swatch: { background: 'var(--heat-3-a)' }, label: 'gap 3' },
          { swatch: { background: 'var(--heat-2-a)' }, label: 'gap 2' },
          { swatch: { background: 'var(--heat-1)' }, label: 'gap 1' },
          { swatch: { background: 'var(--heat-0)' }, label: 'back-to-back' },
        ];

  return (
    <div
      data-testid="heat-key"
      style={{
        padding: '12px 32px',
        background: 'var(--panel)',
        borderTop: '1px solid var(--plum-a10)',
        display: 'flex',
        gap: 18,
        alignItems: 'center',
        fontSize: 11.5,
        color: 'var(--plum-muted)',
        fontWeight: 600,
      }}
    >
      <span
        style={{
          fontWeight: 800,
          color: 'var(--plum)',
          letterSpacing: 1,
          fontSize: 10.5,
        }}
      >
        {viewMode === 'multi' ? 'MULTI-SHOW' : 'HEAT KEY'}
      </span>
      {entries.map((e) => (
        <span key={e.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Swatch style={e.swatch} />
          {e.label}
        </span>
      ))}
      <span style={{ marginLeft: 'auto', fontWeight: 500 }}>
        Click any name to track them across the board · click again to release
      </span>
    </div>
  );
}
