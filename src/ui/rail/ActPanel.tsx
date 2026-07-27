import { useStore } from '../../store/store';
import { useBoardData } from '../board/BoardData';
import { RuleEditor } from './RuleEditor';
import { COMFORTABLE, heatLevel } from '../../domain/adjacency';
import { positionOf } from '../../domain/arrangement';
import type { ActId } from '../../domain/ids';
import { bucketSet, bucketShow, type ClassConstraint } from '../../domain/model';

const dotColor = (level: ReturnType<typeof heatLevel>): string =>
  level === 'alarm'
    ? 'var(--heat-0)'
    : level === 'gap1'
      ? 'var(--heat-1)'
      : level === 'gap2'
        ? 'var(--heat-2)'
        : level === 'gap3'
          ? 'var(--heat-3)'
          : 'var(--plum-a25)';

export const describeConstraint = (c: ClassConstraint, actName: (id: ActId) => string): string => {
  switch (c.type) {
    case 'mustBeInShow':
      return `Must be in the ${c.show} show`;
    case 'mustBeInSet':
      return `Must be in ${c.set === 'set1' ? 'set 1' : 'set 2'}`;
    case 'preferOpening':
      return 'Prefer opening the show';
    case 'preferClosing':
      return 'Prefer closing the show';
    case 'sameShowAs':
      return `Same show as ${actName(c.other)}`;
    case 'notSameSetAs':
      return `Not in the same set as ${actName(c.other)}`;
    case 'notAdjacentTo':
      return `Not adjacent to ${actName(c.other)}`;
  }
};

/** Selected act's panel: roster, rules and lock (spec §6.1, design 3a). */
export function ActPanel({ actId }: { actId: ActId }) {
  const doc = useStore((s) => s.doc);
  const selectAct = useStore((s) => s.selectAct);
  const toggleActLock = useStore((s) => s.toggleActLock);
  const removeConstraint = useStore((s) => s.removeConstraint);
  const setTrackedPerformer = useStore((s) => s.setTrackedPerformer);
  const setPerformerPref = useStore((s) => s.setPerformerPref);
  const toggleHeavyChange = useStore((s) => s.toggleHeavyChange);
  const { report, rosterByAct } = useBoardData();

  if (!doc) return null;
  const act = doc.acts[actId];
  if (!act) return null;
  const single = doc.showMode === 'single';
  const pos = positionOf(doc.arrangement, actId);
  const cast = rosterByAct.get(actId) ?? [];
  const actName = (id: ActId) => doc.acts[id]?.name ?? '?';

  return (
    <div data-testid="act-panel">
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
        <div>
          <div
            style={{
              fontFamily: 'var(--font-serif)',
              fontWeight: 700,
              fontSize: 22,
              color: 'var(--plum)',
              lineHeight: 1.15,
            }}
          >
            {act.name}
          </div>
          <div style={{ fontSize: 11, color: 'var(--plum-ghost)', marginTop: 3 }}>
            {pos
              ? `${
                  single ? '' : `${bucketShow(pos.bucket) === 'early' ? 'Early' : 'Late'} show · `
                }${
                  bucketSet(pos.bucket) === 'set1' ? 'Set 1' : 'Set 2'
                } · position ${pos.index + 1}`
              : 'Not placed'}{' '}
            · {cast.length} performers
          </div>
        </div>
        <button
          data-testid="act-panel-close"
          onClick={() => selectAct(null)}
          style={{
            marginLeft: 'auto',
            cursor: 'pointer',
            fontSize: 14,
            color: 'var(--plum-muted)',
            padding: '2px 8px',
            borderRadius: 8,
            background: 'var(--plum-a06)',
            border: 'none',
          }}
        >
          ✕
        </button>
      </div>

      <div style={{ margin: '14px 0 18px' }}>
        <button
          data-testid="act-lock-toggle"
          onClick={() => toggleActLock(actId)}
          style={{
            cursor: 'pointer',
            fontSize: 11.5,
            fontWeight: 800,
            letterSpacing: 1,
            padding: '8px 16px',
            borderRadius: 999,
            border: act.locked ? '1.5px solid var(--plum)' : '1.5px solid var(--plum-a25)',
            background: act.locked ? 'var(--plum)' : 'transparent',
            color: act.locked ? '#fbf2ea' : 'var(--plum)',
          }}
        >
          {act.locked ? '🔒 LOCKED — click to unlock' : '🔓 Lock into this position'}
        </button>
      </div>

      <div
        style={{
          fontSize: 10.5,
          fontWeight: 800,
          letterSpacing: 1.5,
          color: 'var(--gold)',
          marginBottom: 8,
        }}
      >
        RULES
      </div>
      {act.constraints.length === 0 ? (
        <div
          style={{
            fontSize: 11,
            color: 'var(--plum-ghost)',
            fontStyle: 'italic',
            marginBottom: 8,
          }}
        >
          No rules on this act.
        </div>
      ) : (
        <div
          style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 8 }}
          data-testid="act-rules"
        >
          {act.constraints.map((c, i) => (
            <div
              key={i}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: 'var(--panel)',
                borderRadius: 8,
                padding: '8px 10px',
                boxShadow: 'var(--shadow-chip)',
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--plum-deep)', flex: 1 }}>
                {describeConstraint(c, actName)}
              </span>
              <span
                style={{
                  fontSize: 9,
                  fontWeight: 800,
                  letterSpacing: 0.5,
                  padding: '2px 8px',
                  borderRadius: 999,
                  background: c.priority === 'critical' ? 'var(--heat-0-bg)' : 'var(--plum-a08)',
                  color: c.priority === 'critical' ? 'var(--heat-0)' : 'var(--plum)',
                }}
              >
                {c.priority.toUpperCase()}
              </span>
              <button
                data-testid={`remove-rule-${i}`}
                onClick={() => removeConstraint(actId, i)}
                title="Remove rule"
                style={{
                  cursor: 'pointer',
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--plum-muted)',
                  fontSize: 12,
                  padding: '0 2px',
                }}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
      <RuleEditor actId={actId} />
      {/* spacer keeps CAST clear of the editor */}

      <div
        style={{
          fontSize: 10.5,
          fontWeight: 800,
          letterSpacing: 1.5,
          color: 'var(--gold)',
          margin: '20px 0 8px',
        }}
      >
        CAST
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {cast.map((p) => {
          const heat = report.heats.get(p.id);
          const gap = heat?.perAct.get(actId) ?? COMFORTABLE;
          const heavy = p.enrolments.some((e) => e.actId === actId && e.heavyChange);
          const level = heatLevel(gap, heavy);
          const prefLabel =
            p.singleShowPref === 'high'
              ? '1-show: High'
              : p.singleShowPref === 'medium'
                ? '1-show: Med'
                : '1-show: —';
          const nextPref =
            p.singleShowPref === 'high'
              ? 'medium'
              : p.singleShowPref === 'medium'
                ? 'none'
                : 'high';
          return (
            <div
              key={p.id}
              style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '2px 0' }}
            >
              <button
                data-testid={`panel-cast-${p.name}`}
                onClick={() => setTrackedPerformer(p.id)}
                style={{
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 9,
                  padding: '3px 8px',
                  borderRadius: 8,
                  border: 'none',
                  background: 'transparent',
                  textAlign: 'left',
                  fontFamily: 'var(--font-sans)',
                  flex: 1,
                  minWidth: 0,
                }}
              >
                <span
                  style={{
                    width: 9,
                    height: 9,
                    borderRadius: '50%',
                    background: dotColor(level),
                    flexShrink: 0,
                  }}
                />
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: 'var(--plum-deep)',
                      lineHeight: 1.2,
                    }}
                  >
                    {p.name}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--plum-ghost)' }}>
                    {p.enrolments.length} {p.enrolments.length === 1 ? 'class' : 'classes'}
                    {gap !== COMFORTABLE ? ` · tightest gap ${gap}` : ''}
                  </div>
                </div>
              </button>
              {!single && p.enrolments.length > 1 && (
                <button
                  data-testid={`pref-${p.name}`}
                  title="How hard Shuffle keeps them in one show — click to change"
                  onClick={() => setPerformerPref(p.id, nextPref)}
                  style={{
                    cursor: 'pointer',
                    fontSize: 9,
                    fontWeight: 800,
                    letterSpacing: 0.3,
                    padding: '3px 7px',
                    borderRadius: 999,
                    border: p.prefOverridden
                      ? '1px solid var(--plum)'
                      : '1px solid var(--plum-a25)',
                    background: 'transparent',
                    color: 'var(--plum)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {prefLabel}
                </button>
              )}
              <button
                data-testid={`heavy-${p.name}`}
                title="Heavy costume change in this act — needs more than one act to change"
                onClick={() => toggleHeavyChange(p.id, actId)}
                style={{
                  cursor: 'pointer',
                  fontSize: 12,
                  padding: '2px 6px',
                  borderRadius: 999,
                  border: 'none',
                  background: heavy ? 'var(--heat-1-bg)' : 'transparent',
                  color: heavy ? 'var(--heat-1-ink)' : 'var(--plum-disabled)',
                }}
              >
                ✦
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
