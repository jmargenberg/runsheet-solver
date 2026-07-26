import { useRef, useState } from 'react';
import { useStore } from '../store/store';
import { useClickOutside } from './useClickOutside';

/** Star button + popover: star the current state with an optional label, and
 *  restore/delete starred snapshots (spec §7.4 — only stars survive sessions). */
export function HistoryMenu() {
  const stars = useStore((s) => s.stars);
  const starCurrent = useStore((s) => s.starCurrent);
  const restoreStar = useStore((s) => s.restoreStar);
  const removeStar = useStore((s) => s.removeStar);
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  useClickOutside(rootRef, open, () => {
    setOpen(false);
  });

  const submit = () => {
    starCurrent(label.trim() || new Date().toLocaleString());
    setLabel('');
  };

  return (
    <div ref={rootRef} style={{ position: 'relative' }}>
      <button
        data-testid="star"
        title="Star this state"
        onClick={() => setOpen((v) => !v)}
        style={{
          cursor: 'pointer',
          padding: '5px 10px',
          borderRadius: 8,
          border: 'none',
          background: open ? 'var(--plum-a08)' : 'transparent',
          fontSize: 15,
          color: 'var(--gold)',
        }}
      >
        {stars.length > 0 ? '★' : '☆'}
        {stars.length > 0 && (
          <span
            style={{
              fontSize: 10,
              fontWeight: 800,
              marginLeft: 3,
              color: 'var(--plum-muted)',
            }}
          >
            {stars.length}
          </span>
        )}
      </button>
      {open && (
        <div
          data-testid="star-menu"
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            zIndex: 40,
            marginTop: 6,
            width: 300,
            background: 'var(--panel)',
            borderRadius: 12,
            boxShadow: '0 4px 18px rgba(92,46,79,0.18)',
            border: '1px solid var(--plum-a12)',
            padding: 10,
          }}
        >
          <div style={{ display: 'flex', gap: 6, marginBottom: stars.length > 0 ? 10 : 0 }}>
            <input
              data-testid="star-label"
              placeholder="Label this state (optional)…"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
              style={{
                flex: 1,
                fontSize: 12.5,
                padding: '5px 8px',
                borderRadius: 8,
                border: '1px solid var(--plum-a25)',
                outline: 'none',
              }}
            />
            <button
              data-testid="star-save"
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
              ★ Star
            </button>
          </div>
          {stars.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {[...stars].reverse().map((s) => (
                <div
                  key={s.id}
                  data-testid={`star-item-${s.label}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '6px 8px',
                    borderRadius: 8,
                    background: 'var(--paper-warm)',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color: 'var(--plum-deep)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {s.label}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--plum-ghost)' }}>
                      {new Date(s.at).toLocaleString()}
                    </div>
                  </div>
                  <button
                    data-testid="star-restore"
                    onClick={() => {
                      restoreStar(s.id);
                      setOpen(false);
                    }}
                    style={{
                      cursor: 'pointer',
                      fontSize: 11,
                      fontWeight: 700,
                      color: 'var(--plum)',
                      border: '1.5px solid var(--plum-a25)',
                      background: 'transparent',
                      borderRadius: 999,
                      padding: '3px 10px',
                    }}
                  >
                    Restore
                  </button>
                  <button
                    data-testid="star-remove"
                    title="Remove star"
                    onClick={() => removeStar(s.id)}
                    style={{
                      cursor: 'pointer',
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--plum-muted)',
                      fontSize: 12,
                    }}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
