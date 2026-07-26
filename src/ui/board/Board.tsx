import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useDroppable } from '@dnd-kit/core';
import { useStore } from '../../store/store';
import { asActId } from '../../domain/ids';
import type { BucketKey, RunDocument, ShowKey } from '../../domain/model';
import { BUCKET_KEYS, bucketKey } from '../../domain/model';
import { positionOf } from '../../domain/arrangement';
import { bucketSizes, bucketWarnings } from '../../domain/balance';
import { MetaInput } from './MetaInput';
import { ActCard } from './ActCard';

const isBucketKey = (s: string): s is BucketKey => (BUCKET_KEYS as string[]).includes(s);

/** The running order board (design 3a): stacked EARLY/LATE shows, SET 1/SET 2
 *  inside each, drag-and-drop between all four buckets. */
export function Board() {
  const doc = useStore((s) => s.doc);
  const moveActTo = useStore((s) => s.moveActTo);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  if (!doc) return null;

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const actId = asActId(String(active.id));
    const overId = String(over.id);
    if (isBucketKey(overId)) {
      moveActTo(actId, overId, doc.arrangement.buckets[overId].length);
      return;
    }
    const overPos = positionOf(doc.arrangement, asActId(overId));
    if (!overPos) return;
    moveActTo(actId, overPos.bucket, overPos.index);
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={onDragEnd}>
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
        <ShowSection doc={doc} show="early" />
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
        <ShowSection doc={doc} show="late" />
      </div>
    </DndContext>
  );
}

/** Editable show-day print metadata (design 2a; spec §2/§9.1 — display only,
 *  never affects scheduling). */
function MetaCard() {
  const fields: {
    label: string;
    field: Parameters<typeof MetaInput>[0]['field'];
    width: number;
  }[] = [
    { label: 'TITLE', field: 'title', width: 200 },
    { label: 'DATE', field: 'date', width: 170 },
    { label: 'VENUE', field: 'venue', width: 150 },
    { label: 'CALL TIME · ALL STUDENTS', field: 'callTime', width: 90 },
    { label: 'TECH RUN · BOTH SHOWS', field: 'techRun', width: 120 },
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

function ShowSection({ doc, show }: { doc: RunDocument; show: ShowKey }) {
  const set1 = bucketKey(show, 'set1');
  const set2 = bucketKey(show, 'set2');
  const set1Count = doc.arrangement.buckets[set1].length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, marginTop: 2 }}>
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
        <span style={{ fontSize: 13, color: 'var(--plum-faint)', fontWeight: 600 }}>Doors</span>
        <MetaInput field={show === 'early' ? 'earlyDoors' : 'lateDoors'} width={70} />
        <span style={{ fontSize: 13, color: 'var(--plum-faint)', fontWeight: 600 }}>Show</span>
        <MetaInput field={show === 'early' ? 'earlyShow' : 'lateShow'} width={110} />
      </div>

      <SetSection doc={doc} bucket={set1} label="Set 1" numberOffset={0} />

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

      <SetSection doc={doc} bucket={set2} label="Set 2" numberOffset={set1Count} />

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
  bucket,
  label,
  numberOffset,
}: {
  doc: RunDocument;
  bucket: BucketKey;
  label: string;
  numberOffset: number;
}) {
  const ids = doc.arrangement.buckets[bucket];
  const warnings = bucketWarnings(bucketSizes(doc.arrangement));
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
