import { useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { SmartPointerSensor } from './smartSensors';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useDroppable } from '@dnd-kit/core';
import { useStore } from '../../store/store';
import type { ActId } from '../../domain/ids';
import { asActId } from '../../domain/ids';
import type { Arrangement, BucketKey, RunDocument, ShowKey } from '../../domain/model';
import { BUCKET_KEYS, bucketKey } from '../../domain/model';
import { canPlaceInBucket, moveAct, positionOf } from '../../domain/arrangement';
import { bucketSizes, bucketWarnings } from '../../domain/balance';
import { MetaInput } from './MetaInput';
import { ActCard, ActCardOverlay } from './ActCard';

const isBucketKey = (s: string): s is BucketKey => (BUCKET_KEYS as string[]).includes(s);

/** The running order board (design 3a): stacked EARLY/LATE shows, SET 1/SET 2
 *  inside each, drag-and-drop between all four buckets.
 *
 *  Dragging uses the dnd-kit multi-container pattern: a DragOverlay copy
 *  follows the cursor for the whole drag, while a transient preview
 *  arrangement moves the act between buckets live (cards part to make room).
 *  The preview is committed as ONE history entry on drop. */
export function Board() {
  const doc = useStore((s) => s.doc);
  const commitArrangement = useStore((s) => s.commitArrangement);

  const [activeId, setActiveId] = useState<ActId | null>(null);
  const [preview, setPreview] = useState<Arrangement | null>(null);

  const sensors = useSensors(
    // whole-card dragging: a click only becomes a drag after 6px of movement,
    // and never from a button/input (see SmartPointerSensor)
    useSensor(SmartPointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  if (!doc) return null;
  const arrangement = preview ?? doc.arrangement;

  /** Where would this drag-over land the act? null = disallowed/no-op. */
  const dropTarget = (
    event: DragOverEvent | DragEndEvent,
  ): { bucket: BucketKey; index: number } | null => {
    const { over } = event;
    if (!over) return null;
    const overId = String(over.id);
    if (isBucketKey(overId)) {
      return { bucket: overId, index: arrangement.buckets[overId].length };
    }
    const overPos = positionOf(arrangement, asActId(overId));
    return overPos ? { bucket: overPos.bucket, index: overPos.index } : null;
  };

  const onDragStart = (event: DragStartEvent) => {
    setActiveId(asActId(String(event.active.id)));
    setPreview(doc.arrangement);
  };

  const onDragOver = (event: DragOverEvent) => {
    const actId = asActId(String(event.active.id));
    const target = dropTarget(event);
    if (!target) return;
    // "Lock shows": never preview (nor allow) a move out of the announced show
    if (!canPlaceInBucket(doc.arrangement, actId, target.bucket, doc.showsLocked)) return;
    setPreview((p) => moveAct(p ?? doc.arrangement, actId, target.bucket, target.index));
  };

  const onDragEnd = (event: DragEndEvent) => {
    const actId = asActId(String(event.active.id));
    const target = dropTarget(event);
    setActiveId(null);
    setPreview(null);
    // A drop on a disallowed target (or on nothing) bounces back entirely —
    // never commit the intermediate preview positions from the drag path.
    if (!target || !canPlaceInBucket(doc.arrangement, actId, target.bucket, doc.showsLocked)) {
      return;
    }
    const final = moveAct(preview ?? doc.arrangement, actId, target.bucket, target.index);
    commitArrangement(final);
  };

  const onDragCancel = () => {
    setActiveId(null);
    setPreview(null);
  };

  const activeAct = activeId ? doc.acts[activeId] : undefined;
  const activePos = activeId ? positionOf(arrangement, activeId) : null;
  const activeNumber = activePos
    ? (activePos.bucket.endsWith('set2')
        ? arrangement.buckets[
            bucketKey(activePos.bucket.startsWith('early') ? 'early' : 'late', 'set1')
          ].length
        : 0) +
      activePos.index +
      1
    : 0;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
    >
      <div
        style={{
          flex: 1,
          minWidth: 0,
          padding: '22px 28px 40px',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <MetaCard />
        {doc.showMode === 'single' ? (
          <ShowSection doc={doc} arrangement={arrangement} show="early" single />
        ) : (
          <>
            <ShowSection doc={doc} arrangement={arrangement} show="early" />
            <div
              style={{
                margin: '10px 0',
                background: 'var(--plum-a05)',
                border: '1px dashed var(--plum-a25)',
                borderRadius: 12,
                textAlign: 'center',
                padding: 12,
                fontSize: 12.5,
                fontWeight: 700,
                color: 'var(--plum-soft)',
                letterSpacing: 1,
                display: 'flex',
                alignItems: 'baseline',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <MetaInput field="turnaroundMins" width={30} center />
              <span>MINUTE TURNAROUND BETWEEN SHOWS</span>
            </div>
            <ShowSection doc={doc} arrangement={arrangement} show="late" />
          </>
        )}
      </div>
      <DragOverlay>
        {activeAct ? <ActCardOverlay act={activeAct} number={activeNumber} /> : null}
      </DragOverlay>
    </DndContext>
  );
}

/** Editable show-day print metadata (design 2a; spec §2/§9.1 — display only,
 *  never affects scheduling). */
function MetaCard() {
  const single = useStore((s) => s.doc?.showMode === 'single');
  const fields: {
    label: string;
    field: Parameters<typeof MetaInput>[0]['field'];
    width: number;
  }[] = [
    { label: 'TITLE', field: 'title', width: 200 },
    { label: 'DATE', field: 'date', width: 170 },
    { label: 'VENUE', field: 'venue', width: 150 },
    { label: 'CALL TIME · ALL STUDENTS', field: 'callTime', width: 90 },
    { label: single ? 'TECH RUN' : 'TECH RUN · BOTH SHOWS', field: 'techRun', width: 120 },
  ];
  return (
    <div
      style={{
        background: 'var(--panel)',
        borderRadius: 14,
        boxShadow: 'var(--shadow-card)',
        padding: '16px 22px',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px 32px' }}>
        {fields.map((f) => (
          <label key={f.field} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <span
              style={{
                fontSize: 10,
                fontWeight: 800,
                letterSpacing: 1.5,
                color: 'var(--gold)',
              }}
            >
              {f.label}
            </span>
            <MetaInput field={f.field} width={f.width} testid={`meta-${f.field}`} />
          </label>
        ))}
        <label style={{ display: 'flex', flexDirection: 'column', gap: 3, flex: 1, minWidth: 280 }}>
          <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: 1.5, color: 'var(--gold)' }}>
            STANDING NOTE
          </span>
          <MetaInput field="standingNote" width={280} testid="meta-standingNote" />
        </label>
      </div>
      <div style={{ fontSize: 11, color: 'var(--plum-ghost)', fontStyle: 'italic' }}>
        Times print on the run sheet but never move an act — the schedule is yours.
      </div>
    </div>
  );
}

function ShowSection({
  doc,
  arrangement,
  show,
  single = false,
}: {
  doc: RunDocument;
  arrangement: Arrangement;
  show: ShowKey;
  /** Single-show mode: no show heading or lock chip — just plain Doors/Show
   *  times above the sets. Only ever rendered with show="early". */
  single?: boolean;
}) {
  const set1 = bucketKey(show, 'set1');
  const set2 = bucketKey(show, 'set2');
  const set1Count = arrangement.buckets[set1].length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, marginTop: 2 }}>
        {!single && (
          <div
            style={{
              fontFamily: 'var(--font-serif)',
              fontWeight: 700,
              fontSize: 34,
              color: 'var(--plum)',
              letterSpacing: 0.5,
            }}
          >
            {show === 'early' ? 'EARLY SHOW' : 'LATE SHOW'}
          </div>
        )}
        {!single && doc.showsLocked && (
          <span
            data-testid={`show-locked-${show}`}
            title="Shows are locked — acts stay in their announced show"
            style={{
              fontSize: 10,
              fontWeight: 800,
              letterSpacing: 1.2,
              color: 'var(--plum)',
              background: 'var(--plum-a10)',
              border: '1px solid var(--plum-a25)',
              padding: '3px 10px',
              borderRadius: 999,
            }}
          >
            🔒 SHOW LOCKED
          </span>
        )}
        <span style={{ fontSize: 13, color: 'var(--plum-faint)', fontWeight: 600 }}>Doors</span>
        <MetaInput field={show === 'early' ? 'earlyDoors' : 'lateDoors'} width={70} />
        <span style={{ fontSize: 13, color: 'var(--plum-faint)', fontWeight: 600 }}>Show</span>
        <MetaInput field={show === 'early' ? 'earlyShow' : 'lateShow'} width={110} />
      </div>

      <SetSection
        doc={doc}
        arrangement={arrangement}
        bucket={set1}
        label="Set 1"
        numberOffset={0}
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '2px 0' }}>
        <div style={{ flex: 1, height: 1, background: 'var(--plum-a15)' }} />
        <div
          style={{
            fontFamily: 'var(--font-serif)',
            fontStyle: 'italic',
            fontSize: 16,
            color: 'var(--plum-faint)',
            display: 'flex',
            alignItems: 'baseline',
            gap: 6,
          }}
        >
          Interval — approx.
          <MetaInput field="intervalMins" width={30} center />
          min
        </div>
        <div style={{ flex: 1, height: 1, background: 'var(--plum-a15)' }} />
      </div>

      <SetSection
        doc={doc}
        arrangement={arrangement}
        bucket={set2}
        label="Set 2"
        numberOffset={set1Count}
      />

      <div
        style={{
          textAlign: 'center',
          fontSize: 11.5,
          fontWeight: 800,
          letterSpacing: 3,
          color: 'var(--gold)',
          padding: '6px 0 2px',
        }}
      >
        CURTAIN CALL — EVERYONE ON STAGE
      </div>
    </div>
  );
}

function SetSection({
  doc,
  arrangement,
  bucket,
  label,
  numberOffset,
}: {
  doc: RunDocument;
  arrangement: Arrangement;
  bucket: BucketKey;
  label: string;
  numberOffset: number;
}) {
  const ids = arrangement.buckets[bucket];
  const warnings = bucketWarnings(bucketSizes(arrangement), doc.showMode);
  const warned = warnings[bucket];
  const { setNodeRef } = useDroppable({ id: bucket });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div
          style={{
            fontSize: 13,
            fontWeight: 800,
            letterSpacing: 2,
            textTransform: 'uppercase',
            color: 'var(--gold)',
          }}
        >
          {label}
        </div>
        <div style={{ flex: 1, height: 1, background: 'var(--gold-rule)' }} />
        <div
          data-testid={`bucket-count-${bucket}`}
          data-warned={warned}
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: warned ? '#8a5a12' : 'var(--sage)',
            background: warned ? 'rgba(196,148,58,0.22)' : 'var(--sage-bg)',
            border: warned ? '1px dashed var(--gold)' : '1px solid transparent',
            padding: '3px 12px',
            borderRadius: 999,
          }}
        >
          {ids.length} acts{warned ? ' — uneven' : ''}
        </div>
      </div>
      <SortableContext items={[...ids]} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          data-testid={`bucket-${bucket}`}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            minHeight: ids.length === 0 ? 56 : undefined,
            borderRadius: 12,
            border: ids.length === 0 ? '1.5px dashed var(--plum-a25)' : undefined,
          }}
        >
          {ids.map((actId, i) => {
            const act = doc.acts[actId];
            if (!act) return null;
            return <ActCard key={actId} act={act} number={numberOffset + i + 1} />;
          })}
        </div>
      </SortableContext>
    </div>
  );
}
