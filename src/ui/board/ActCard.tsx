import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Act } from '../../domain/model';
import { actHeatLevel } from '../../domain/adjacency';
import { useStore } from '../../store/store';
import { useBoardData } from './BoardData';
import { CastChip } from './CastChip';

export function ActCard({ act, number }: { act: Act; number: number }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: act.id,
  });
  const { report, performers, rosterByAct } = useBoardData();
  const viewMode = useStore((s) => s.viewMode);
  const tracked = useStore((s) => s.trackedPerformerId);
  const selectAct = useStore((s) => s.selectAct);

  const cast = rosterByAct.get(act.id) ?? [];
  const level = actHeatLevel(act.id, performers, report);
  const isQuickChange =
    viewMode === 'heat' && report.conflicts.some((c) => c.a === act.id || c.b === act.id);
  const containsTracked = tracked !== null && cast.some((p) => p.id === tracked);

  return (
    <div
      ref={setNodeRef}
      data-testid={`act-card-${act.name}`}
      data-heat={viewMode === 'heat' ? level : undefined}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.55 : 1,
        display: 'flex',
        gap: 14,
        background: 'var(--panel)',
        borderRadius: 14,
        padding: '14px 20px 15px 12px',
        boxShadow: containsTracked
          ? '0 0 0 2px var(--plum), var(--shadow-card)'
          : 'var(--shadow-card)',
        alignItems: 'flex-start',
        zIndex: isDragging ? 30 : undefined,
        position: 'relative',
      }}
    >
      <div
        data-testid={`act-handle-${act.name}`}
        {...attributes}
        {...listeners}
        style={{
          width: 8,
          alignSelf: 'stretch',
          minHeight: 34,
          borderRadius: 4,
          backgroundImage: 'radial-gradient(var(--plum-a30) 1.3px, transparent 1.4px)',
          backgroundSize: '7px 7px',
          backgroundPosition: 'center',
          cursor: 'grab',
          touchAction: 'none',
        }}
      />
      <div
        style={{
          fontFamily: 'var(--font-serif)',
          fontWeight: 600,
          fontSize: 28,
          color: 'var(--gold)',
          width: 30,
          textAlign: 'center',
          lineHeight: 1.1,
        }}
      >
        {number}
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
          <div
            data-testid={`act-name-${act.name}`}
            onClick={() => selectAct(act.id)}
            style={{
              fontFamily: 'var(--font-serif)',
              fontWeight: 700,
              fontSize: 22,
              color: 'var(--plum-deep)',
              cursor: 'pointer',
            }}
          >
            {act.name}
          </div>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--plum-faint)' }}>
            {cast.length} performers
          </div>
          {act.locked && (
            <span
              style={{
                fontSize: 10,
                fontWeight: 800,
                letterSpacing: 1.2,
                color: 'var(--plum)',
                background: 'var(--plum-a10)',
                border: '1px solid var(--plum-a25)',
                padding: '2px 10px',
                borderRadius: 999,
              }}
            >
              LOCKED
            </span>
          )}
          {isQuickChange && (
            <span
              data-testid={`quick-change-${act.name}`}
              style={{
                fontSize: 10.5,
                fontWeight: 800,
                letterSpacing: 0.5,
                color: '#fff',
                background: 'var(--heat-0)',
                padding: '3px 10px',
                borderRadius: 999,
              }}
            >
              QUICK CHANGE
            </span>
          )}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {cast.map((p) => (
            <CastChip key={p.id} performer={p} actId={act.id} />
          ))}
        </div>
      </div>
    </div>
  );
}
