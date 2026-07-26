import { useState } from 'react';
import { useStore } from '../../store/store';
import { CueSheet } from './CueSheet';
import { ActPanel } from './ActPanel';
import { Analytics } from './Analytics';

/** 300px right rail (design 3a): Cue Sheet / Analytics tabs, or the selected
 *  act's panel when an act is open. */
export function Rail() {
  const selectedActId = useStore((s) => s.selectedActId);
  const [tab, setTab] = useState<'cues' | 'analytics'>('cues');
  return (
    <div
      data-testid="rail"
      style={{
        width: 300,
        flexShrink: 0,
        background: 'var(--rail)',
        borderLeft: '1px solid var(--plum-a12)',
        padding: '22px 20px 30px',
        alignSelf: 'stretch',
      }}
    >
      {selectedActId ? (
        <ActPanel actId={selectedActId} />
      ) : (
        <>
          <div
            style={{
              display: 'flex',
              gap: 3,
              background: 'var(--plum-a06)',
              borderRadius: 999,
              padding: 3,
              marginBottom: 16,
            }}
          >
            {(
              [
                { key: 'cues', label: 'Cue sheet' },
                { key: 'analytics', label: 'Analytics' },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                data-testid={`rail-tab-${t.key}`}
                onClick={() => setTab(t.key)}
                style={{
                  flex: 1,
                  padding: '6px 0',
                  borderRadius: 999,
                  border: 'none',
                  cursor: 'pointer',
                  background: tab === t.key ? 'var(--plum)' : 'transparent',
                  color: tab === t.key ? '#fbf2ea' : 'var(--mode-idle)',
                  fontSize: 12,
                  fontWeight: 700,
                  fontFamily: 'var(--font-sans)',
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
          {tab === 'cues' ? <CueSheet /> : <Analytics />}
        </>
      )}
    </div>
  );
}
