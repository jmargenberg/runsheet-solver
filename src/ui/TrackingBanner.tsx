import { useEffect } from 'react';
import { useStore } from '../store/store';

/** Prominent floating banner while a performer is tracked: names them, and
 *  offers an unmissable release affordance (button, Escape). */
export function TrackingBanner() {
  const doc = useStore((s) => s.doc);
  const trackedId = useStore((s) => s.trackedPerformerId);
  const setTrackedPerformer = useStore((s) => s.setTrackedPerformer);

  useEffect(() => {
    if (!trackedId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTrackedPerformer(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [trackedId, setTrackedPerformer]);

  if (!trackedId || !doc) return null;
  const performer = doc.performers[trackedId];
  if (!performer) return null;

  return (
    <div
      data-testid="tracking-banner"
      style={{
        position: 'fixed',
        bottom: 58,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 90,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        background: 'var(--plum)',
        color: '#fbf2ea',
        borderRadius: 999,
        padding: '10px 12px 10px 22px',
        boxShadow: '0 6px 24px rgba(61,35,52,0.4)',
        fontSize: 13,
      }}
    >
      <span>
        Tracking <strong>{performer.name}</strong>
        <span style={{ opacity: 0.75 }}> — every act they’re in is ringed</span>
      </span>
      <button
        data-testid="tracking-release"
        onClick={() => setTrackedPerformer(null)}
        style={{
          cursor: 'pointer',
          border: 'none',
          background: 'rgba(251,242,234,0.18)',
          color: '#fbf2ea',
          fontSize: 12.5,
          fontWeight: 700,
          padding: '6px 16px',
          borderRadius: 999,
          fontFamily: 'var(--font-sans)',
        }}
      >
        ✕ Release <span style={{ opacity: 0.65, fontWeight: 500 }}>(Esc)</span>
      </button>
    </div>
  );
}
