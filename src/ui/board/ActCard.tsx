import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Act } from '../../domain/model';
import { actHeatLevel } from '../../domain/adjacency';
import { useStore } from '../../store/store';
import { useBoardData } from './BoardData';
import { CastChip } from './CastChip';

/** The sortable card used on the board. */
export function ActCard({ act, number }: { act: Act; number: number }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: act.id,
  });
  return (
    <CardBody
      act={act}
      number={number}
      innerRef={setNodeRef}
      handleProps={{ ...attributes, ...listeners }}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        // the DragOverlay copy follows the cursor; ghost the in-list original
        opacity: isDragging ? 0.35 : 1,
        zIndex: isDragging ? 30 : undefined,
      }}
    />
  );
}

/** Non-sortable copy rendered inside DragOverlay — follows the cursor. */
export function ActCardOverlay({ act, number }: { act: Act; number: number }) {
  return (
    <CardBody
      act={act}
      number={number}
      style={{ boxShadow: '0 12px 32px rgba(61,35,52,0.35)', cursor: 'grabbing' }}
      overlay
    />
  );
}

function CardBody({
  act,
  number,
  innerRef,
  handleProps = {},
  style = {},
  overlay = false,
}: {
  act: Act;
  number: number;
  innerRef?: (node: HTMLElement | null) => void;
  handleProps?: Record<string, unknown>;
  style?: React.CSSProperties;
  overlay?: boolean;
}) {
  const { report, performers, rosterByAct } = useBoardData();
  const viewMode = useStore((s) => s.viewMode);
  const tracked = useStore((s) => s.trackedPerformerId);
  const selectAct = useStore((s) => s.selectAct);
  const toggleActLock = useStore((s) => s.toggleActLock);

  const cast = rosterByAct.get(act.id) ?? [];
  const level = actHeatLevel(act.id, performers, report);
  const isQuickChange =
    viewMode === 'heat' && report.conflicts.some((c) => c.a === act.id || c.b === act.id);
  const containsTracked = tracked !== null && cast.some((p) => p.id === tracked);

  return (
    <div
      ref={innerRef}
      data-testid={overlay ? undefined : `act-card-${act.name}`}
      data-heat={viewMode === 'heat' ? level : undefined}
      {...handleProps}
      title={overlay ? undefined : 'Drag anywhere on the card to move this act'}
      style={{
        display: 'flex',
        gap: 14,
        background: 'var(--panel)',
        borderRadius: 14,
        padding: '14px 20px 15px 12px',
        boxShadow: containsTracked
          ? '0 0 0 2px var(--plum), var(--shadow-card)'
          : 'var(--shadow-card)',
        alignItems: 'flex-start',
        position: 'relative',
        cursor: overlay ? 'grabbing' : 'grab',
        touchAction: 'none',
        ...style,
      }}
    >
      {/* Decorative drag affordance — the whole card is the grab surface now. */}
      <div
        data-testid={overlay ? undefined : `act-handle-${act.name}`}
        style={{
          alignSelf: 'stretch',
          display: 'flex',
          alignItems: 'stretch',
          padding: '0 10px',
          margin: '-8px -10px',
        }}
      >
        <div
          style={{
            width: 8,
            minHeight: 34,
            borderRadius: 4,
            backgroundImage: 'radial-gradient(var(--plum-a30) 1.3px, transparent 1.4px)',
            backgroundSize: '7px 7px',
            backgroundPosition: 'center',
          }}
        />
      </div>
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
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            gap: 10,
            flexWrap: 'wrap',
            paddingRight: 26,
          }}
        >
          <div
            data-testid={overlay ? undefined : `act-name-${act.name}`}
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
              data-testid={overlay ? undefined : `quick-change-${act.name}`}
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
      {/* Corner lock: pin/unpin this exact position. */}
      {!overlay && (
        <button
          data-testid={`card-lock-${act.name}`}
          title={
            act.locked
              ? 'Locked into this position — click to unlock'
              : 'Lock into this position — Shuffle won’t move it'
          }
          onClick={() => toggleActLock(act.id)}
          style={{
            position: 'absolute',
            top: 8,
            right: 10,
            border: 'none',
            background: 'transparent',
            cursor: 'pointer',
            fontSize: 14,
            lineHeight: 1,
            padding: 4,
            borderRadius: 8,
            opacity: act.locked ? 1 : 0.35,
            filter: act.locked ? 'none' : 'grayscale(1)',
          }}
        >
          {act.locked ? '🔒' : '🔓'}
        </button>
      )}
    </div>
  );
}
