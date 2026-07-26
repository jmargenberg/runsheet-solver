import { useStore } from '../../store/store';
import type { Performer } from '../../domain/model';
import type { ActId } from '../../domain/ids';
import { COMFORTABLE, heatLevel, type HeatLevel } from '../../domain/adjacency';
import { useBoardData } from './BoardData';

const levelStyles: Record<HeatLevel, React.CSSProperties> = {
  alarm: { background: 'var(--heat-0)', color: '#fff', fontWeight: 700 },
  gap1: { background: 'var(--heat-1)', color: '#fff', fontWeight: 700 },
  gap2: { background: 'var(--heat-2-a)', color: '#5a3208', fontWeight: 600 },
  gap3: { background: 'var(--heat-3-a)', color: '#6b5313', fontWeight: 600 },
  neutral: {
    background: 'var(--plum-a07)',
    color: 'var(--plum-deep)',
    border: '1px solid var(--plum-a15)',
    fontWeight: 500,
  },
};

/** One performer name inside an act card: heat/multi-show colouring, numeric
 *  gap badge (never colour alone, spec §6.2), click to track across the board. */
export function CastChip({ performer, actId }: { performer: Performer; actId: ActId }) {
  const viewMode = useStore((s) => s.viewMode);
  const tracked = useStore((s) => s.trackedPerformerId);
  const toggleTracked = useStore((s) => s.toggleTrackedPerformer);
  const { report, multiShowColors } = useBoardData();

  const heat = report.heats.get(performer.id);
  const gap = heat?.perAct.get(actId) ?? COMFORTABLE;
  const heavy = performer.enrolments.some((e) => e.actId === actId && e.heavyChange);
  const level = heatLevel(gap, heavy);

  const isTracked = tracked === performer.id;
  const dimmed = tracked !== null && !isTracked;

  let style: React.CSSProperties;
  if (viewMode === 'heat') {
    style = { ...levelStyles[level] };
  } else if (viewMode === 'multi') {
    const color = multiShowColors.get(performer.id);
    style = color
      ? { background: color, color: '#fff', fontWeight: 700 }
      : { ...levelStyles.neutral };
  } else {
    style = { ...levelStyles.neutral };
  }

  const showBadge = viewMode === 'heat' && gap !== COMFORTABLE && gap <= 3;

  return (
    <button
      data-testid={`chip-${performer.name}`}
      data-heat={viewMode === 'heat' ? level : undefined}
      data-tracked={isTracked || undefined}
      onClick={() => toggleTracked(performer.id)}
      title={heavy ? `${performer.name} — heavy costume change in this act` : performer.name}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        fontSize: 11.5,
        lineHeight: 1.2,
        padding: '3px 9px',
        borderRadius: 999,
        border: '1px solid transparent',
        cursor: 'pointer',
        fontFamily: 'var(--font-sans)',
        opacity: dimmed ? 0.35 : 1,
        outline: isTracked ? '2px solid var(--plum)' : 'none',
        outlineOffset: 1,
        ...style,
      }}
    >
      {heavy && <span aria-label="heavy change">✦</span>}
      {performer.name}
      {showBadge && (
        <span
          data-testid="gap-badge"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            minWidth: 14,
            height: 14,
            borderRadius: 999,
            fontSize: 9.5,
            fontWeight: 800,
            background: 'rgba(255,255,255,0.85)',
            color: '#3d2334',
            padding: '0 3px',
          }}
        >
          {gap}
        </span>
      )}
    </button>
  );
}
