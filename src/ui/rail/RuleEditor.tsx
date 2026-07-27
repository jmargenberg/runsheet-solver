import { useState } from 'react';
import { useStore } from '../../store/store';
import type { ActId } from '../../domain/ids';
import { asActId } from '../../domain/ids';
import type { ClassConstraint, Priority } from '../../domain/model';

type RuleType = ClassConstraint['type'];

const RULE_LABELS: Record<RuleType, string> = {
  mustBeInShow: 'Must be in show…',
  mustBeInSet: 'Must be in set…',
  preferOpening: 'Prefer opening the show',
  preferClosing: 'Prefer closing the show',
  sameShowAs: 'Same show as…',
  notSameSetAs: 'Not same set as…',
  notAdjacentTo: 'Not adjacent to…',
};

const needsOther = (t: RuleType): boolean =>
  t === 'sameShowAs' || t === 'notSameSetAs' || t === 'notAdjacentTo';

const selectStyle: React.CSSProperties = {
  fontSize: 12,
  fontFamily: 'var(--font-sans)',
  padding: '6px 8px',
  borderRadius: 8,
  border: '1px solid var(--plum-a25)',
  background: 'var(--panel)',
  color: 'var(--plum-deep)',
  outline: 'none',
  maxWidth: '100%',
};

/** "+ Add rule" form in the act panel (spec §3 Tier 3, chunk 7). */
export function RuleEditor({ actId }: { actId: ActId }) {
  const doc = useStore((s) => s.doc);
  const addConstraint = useStore((s) => s.addConstraint);
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<RuleType>('mustBeInShow');
  const [priority, setPriority] = useState<Priority>('medium');
  const [showParam, setShowParam] = useState<'early' | 'late'>('early');
  const [setParam, setSetParam] = useState<'set1' | 'set2'>('set1');
  const [otherParam, setOtherParam] = useState<string>('');

  if (!doc) return null;
  const otherActs = Object.values(doc.acts).filter((a) => a.id !== actId);

  // show-assignment rules make no sense with a single show
  const single = doc.showMode === 'single';
  const ruleTypes = (Object.keys(RULE_LABELS) as RuleType[]).filter(
    (t) => !single || (t !== 'mustBeInShow' && t !== 'sameShowAs'),
  );
  const effectiveType = ruleTypes.includes(type) ? type : (ruleTypes[0] ?? type);

  const submit = () => {
    let constraint: ClassConstraint;
    switch (effectiveType) {
      case 'mustBeInShow':
        constraint = { type: effectiveType, show: showParam, priority };
        break;
      case 'mustBeInSet':
        constraint = { type: effectiveType, set: setParam, priority };
        break;
      case 'preferOpening':
      case 'preferClosing':
        constraint = { type: effectiveType, priority };
        break;
      default: {
        const other = otherParam === '' ? otherActs[0]?.id : asActId(otherParam);
        if (!other) return;
        constraint = { type: effectiveType, other, priority };
      }
    }
    addConstraint(actId, constraint);
    setOpen(false);
  };

  if (!open) {
    return (
      <button
        data-testid="add-rule"
        onClick={() => setOpen(true)}
        style={{
          cursor: 'pointer',
          fontSize: 11.5,
          fontWeight: 700,
          color: 'var(--plum)',
          border: '1.5px dashed var(--plum-a35)',
          background: 'transparent',
          borderRadius: 999,
          textAlign: 'center',
          padding: 7,
          width: '100%',
          marginBottom: 20,
        }}
      >
        + Add rule
      </button>
    );
  }

  return (
    <div
      data-testid="rule-editor"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        background: 'var(--panel)',
        borderRadius: 10,
        padding: 12,
        boxShadow: 'var(--shadow-chip)',
        marginBottom: 20,
      }}
    >
      <select
        data-testid="rule-type"
        value={effectiveType}
        onChange={(e) => setType(e.target.value as RuleType)}
        style={selectStyle}
      >
        {ruleTypes.map((t) => (
          <option key={t} value={t}>
            {RULE_LABELS[t]}
          </option>
        ))}
      </select>

      {effectiveType === 'mustBeInShow' && (
        <select
          data-testid="rule-show"
          value={showParam}
          onChange={(e) => setShowParam(e.target.value as 'early' | 'late')}
          style={selectStyle}
        >
          <option value="early">Early show</option>
          <option value="late">Late show</option>
        </select>
      )}
      {effectiveType === 'mustBeInSet' && (
        <select
          data-testid="rule-set"
          value={setParam}
          onChange={(e) => setSetParam(e.target.value as 'set1' | 'set2')}
          style={selectStyle}
        >
          <option value="set1">Set 1</option>
          <option value="set2">Set 2</option>
        </select>
      )}
      {needsOther(effectiveType) && (
        <select
          data-testid="rule-other"
          value={otherParam === '' ? (otherActs[0]?.id ?? '') : otherParam}
          onChange={(e) => setOtherParam(e.target.value)}
          style={selectStyle}
        >
          {otherActs.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      )}

      <select
        data-testid="rule-priority"
        value={priority}
        onChange={(e) => setPriority(e.target.value as Priority)}
        style={selectStyle}
      >
        <option value="critical">Critical — the solver treats this as hard</option>
        <option value="medium">Medium — weighted heavily</option>
        <option value="low">Low — weighted lightly</option>
      </select>

      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button
          onClick={() => setOpen(false)}
          style={{
            cursor: 'pointer',
            fontSize: 11.5,
            fontWeight: 700,
            color: 'var(--plum)',
            border: '1.5px solid var(--plum-a25)',
            background: 'transparent',
            borderRadius: 999,
            padding: '5px 12px',
          }}
        >
          Cancel
        </button>
        <button
          data-testid="rule-save"
          onClick={submit}
          style={{
            cursor: 'pointer',
            fontSize: 11.5,
            fontWeight: 700,
            color: '#fff',
            border: 'none',
            background: 'var(--gold)',
            borderRadius: 999,
            padding: '5px 14px',
            boxShadow: 'var(--shadow-gold)',
          }}
        >
          Add rule
        </button>
      </div>
    </div>
  );
}
