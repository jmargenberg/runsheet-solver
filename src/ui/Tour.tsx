import { useEffect, useState } from 'react';
import { storage } from '../persistence/storage';
import { useStore } from '../store/store';

interface Step {
  readonly target: string | null; // data-testid to spotlight; null = centred
  readonly title: string;
  readonly body: string;
  /** Alternative copy shown when the document is in single-show mode. */
  readonly singleBody?: string;
}

const STEPS: Step[] = [
  {
    target: null,
    title: 'Welcome to RunSheet Solver',
    body: 'This example showcase is loaded with real (anonymised) class lists so you can explore. RunSheet Solver helps you find a running order that gives every performer time to change costume — it spots the tight changeovers for you and can rearrange the acts itself.',
  },
  {
    target: 'act-card-Burlesque Boas',
    title: 'Acts and their casts',
    body: 'Each card is one class. Names are coloured by how tight that performer’s quickest changeover is — red means back-to-back. Drag the dotted handle to move an act; click a name to track that performer everywhere.',
  },
  {
    target: 'bucket-count-early/set1',
    title: 'Balance',
    body: 'Both shows sell the same ticket, so act counts must stay even. These badges turn gold when a set or show is uneven.',
    // single-show documents have no show-vs-show balance to explain
    singleBody:
      'The two sets should stay roughly even. These badges turn gold when the sets drift apart.',
  },
  {
    target: 'rail',
    title: 'The cue sheet',
    body: 'Every current problem, worst first — quick changes, broken rules, tight heavy costumes. Click one to spotlight it on the board. The Analytics tab summarises the whole arrangement.',
  },
  {
    target: 'shuffle',
    title: 'Shuffle',
    body: 'The solver rebuilds the running order to clear conflicts, keeping balance and any acts you’ve locked. Press it again to explore a different solution — undo always brings you back.',
  },
  {
    target: 'import-csv',
    title: 'Your own showcase',
    body: 'Import your class lists as a CSV (there’s a downloadable example inside), review any look-alike names, and export a printable run sheet PDF when you’re done.',
  },
];

/** First-run guided tour (D-TOUR): dependency-free spotlight + tooltip card.
 *  Shown once (flag `runsheet.tourDone`); re-runnable from the ? button. */
export function Tour() {
  const doc = useStore((s) => s.doc);
  const [step, setStep] = useState<number | null>(() => (storage.getFlag('tourDone') ? null : 0));
  const [rect, setRect] = useState<DOMRect | null>(null);

  const active = doc !== null && Object.keys(doc.acts).length > 0 && step !== null;
  const current = step !== null ? STEPS[step] : undefined;

  useEffect(() => {
    if (!active || !current) return;
    if (!current.target) {
      setRect(null);
      return;
    }
    const el = document.querySelector(`[data-testid="${current.target}"]`);
    if (!el) {
      setRect(null);
      return;
    }
    el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
    const update = () => {
      setRect(el.getBoundingClientRect());
    };
    update();
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('resize', update);
    };
  }, [active, current]);

  if (!active || !current) return null;

  const finish = () => {
    storage.setFlag('tourDone');
    setStep(null);
  };
  const next = () => {
    if (step < STEPS.length - 1) setStep(step + 1);
    else finish();
  };

  const pad = 8;
  const cardTop = rect ? Math.min(rect.bottom + 14, window.innerHeight - 220) : '30%';

  return (
    <div data-testid="tour" style={{ position: 'fixed', inset: 0, zIndex: 200 }}>
      {/* dimmer with a punched-out spotlight */}
      <div
        onClick={next}
        style={{
          position: 'absolute',
          inset: 0,
          background: 'rgba(61,35,52,0.45)',
          ...(rect
            ? {
                clipPath: `polygon(0 0, 100% 0, 100% 100%, 0 100%, 0 ${rect.top - pad}px,
                  ${rect.left - pad}px ${rect.top - pad}px, ${rect.left - pad}px ${rect.bottom + pad}px,
                  ${rect.right + pad}px ${rect.bottom + pad}px, ${rect.right + pad}px ${rect.top - pad}px,
                  0 ${rect.top - pad}px)`,
              }
            : {}),
        }}
      />
      {rect && (
        <div
          style={{
            position: 'absolute',
            left: rect.left - pad,
            top: rect.top - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            borderRadius: 12,
            border: '2px solid var(--gold)',
            boxShadow: '0 0 0 4px rgba(196,148,58,0.25)',
            pointerEvents: 'none',
          }}
        />
      )}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          transform: 'translateX(-50%)',
          top: cardTop,
          width: 400,
          maxWidth: '90vw',
          background: 'var(--panel)',
          borderRadius: 14,
          boxShadow: '0 8px 40px rgba(61,35,52,0.35)',
          padding: '20px 24px',
        }}
      >
        <div
          style={{
            fontFamily: 'var(--font-serif)',
            fontWeight: 700,
            fontSize: 20,
            color: 'var(--plum)',
            marginBottom: 6,
          }}
        >
          {current.title}
        </div>
        <div
          style={{
            fontSize: 12.5,
            color: 'var(--plum-soft)',
            lineHeight: 1.6,
            marginBottom: 14,
          }}
        >
          {doc.showMode === 'single' && current.singleBody ? current.singleBody : current.body}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 11, color: 'var(--plum-ghost)' }}>
            {step + 1} / {STEPS.length}
          </span>
          <button
            data-testid="tour-skip"
            onClick={finish}
            style={{
              marginLeft: 'auto',
              cursor: 'pointer',
              fontSize: 11.5,
              fontWeight: 700,
              color: 'var(--plum-muted)',
              border: 'none',
              background: 'transparent',
            }}
          >
            Skip tour
          </button>
          <button
            data-testid="tour-next"
            onClick={next}
            style={{
              cursor: 'pointer',
              fontSize: 12.5,
              fontWeight: 700,
              color: '#fff',
              border: 'none',
              background: 'var(--gold)',
              borderRadius: 999,
              padding: '7px 20px',
              boxShadow: 'var(--shadow-gold)',
            }}
          >
            {step === STEPS.length - 1 ? 'Finish' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Small "?" control to re-run the tour any time. */
export function TourRestartButton() {
  return (
    <button
      data-testid="tour-restart"
      title="Show the guided tour"
      onClick={() => {
        try {
          localStorage.removeItem('runsheet.tourDone');
        } catch {
          /* storage unavailable */
        }
        window.location.reload();
      }}
      style={{
        cursor: 'pointer',
        border: 'none',
        background: 'transparent',
        fontSize: 14,
        fontWeight: 800,
        color: 'var(--plum-muted)',
        padding: '4px 6px',
      }}
    >
      ?
    </button>
  );
}
