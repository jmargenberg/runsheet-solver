import { useState } from 'react';
import { useStore } from '../store/store';
import type { Weights } from '../domain/model';

const num = (v: string, fallback: number): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

const fieldStyle: React.CSSProperties = {
  width: 90,
  fontSize: 12.5,
  fontFamily: 'var(--font-sans)',
  padding: '5px 8px',
  borderRadius: 8,
  border: '1px solid var(--plum-a25)',
  outline: 'none',
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        fontSize: 12.5,
        color: 'var(--plum-deep)',
        fontWeight: 600,
      }}
    >
      <span style={{ flex: 1 }}>{label}</span>
      {children}
    </label>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontSize: 10.5,
        fontWeight: 800,
        letterSpacing: 1.5,
        color: 'var(--gold)',
        margin: '18px 0 10px',
      }}
    >
      {children}
    </div>
  );
}

const WEIGHT_LABELS: Record<keyof Weights, string> = {
  consecutive: 'Back-to-back appearance (hard conflict)',
  heavyTight: 'Heavy change with gap under 2',
  spacing: 'Uneven spacing within a show',
  twoShow: 'Performer split across both shows',
  critical: 'Critical rule broken',
  medium: 'Medium rule broken',
  low: 'Low rule broken',
};

/** Settings (spec §5 weights, §4.2 thresholds, solver behaviour). Persisted. */
export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const updatePrefThresholds = useStore((s) => s.updatePrefThresholds);
  const [high, setHigh] = useState(String(settings.prefThresholds.high));
  const [medium, setMedium] = useState(String(settings.prefThresholds.medium));

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(61,35,52,0.35)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
      }}
    >
      <div
        data-testid="settings-dialog"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: 'var(--panel)',
          borderRadius: 16,
          boxShadow: '0 8px 40px rgba(61,35,52,0.3)',
          padding: '26px 30px',
          width: 520,
          maxWidth: '92vw',
          maxHeight: '86vh',
          overflowY: 'auto',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <div
            style={{
              fontFamily: 'var(--font-serif)',
              fontWeight: 700,
              fontSize: 24,
              color: 'var(--plum)',
            }}
          >
            Settings
          </div>
          <button
            data-testid="settings-close"
            onClick={onClose}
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

        <SectionTitle>SCORE WEIGHTS — WHAT SHUFFLE AVOIDS HARDEST</SectionTitle>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {(Object.keys(WEIGHT_LABELS) as (keyof Weights)[]).map((k) => (
            <Row key={k} label={WEIGHT_LABELS[k]}>
              <input
                data-testid={`weight-${k}`}
                type="number"
                value={settings.weights[k]}
                onChange={(e) => {
                  updateSettings((s) => {
                    s.weights[k] = num(e.target.value, s.weights[k]);
                  });
                }}
                style={fieldStyle}
              />
            </Row>
          ))}
        </div>

        <SectionTitle>SOLVER</SectionTitle>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Row label="Time budget per Shuffle (ms)">
            <input
              data-testid="solver-timebox"
              type="number"
              value={settings.solverTimeBoxMs}
              onChange={(e) => {
                updateSettings((s) => {
                  s.solverTimeBoxMs = num(e.target.value, s.solverTimeBoxMs);
                });
              }}
              style={fieldStyle}
            />
          </Row>
          <Row label="Fixed seed (blank = explore each press)">
            <input
              data-testid="solver-seed"
              type="text"
              placeholder="random"
              value={settings.solverSeed ?? ''}
              onChange={(e) => {
                updateSettings((s) => {
                  const v = e.target.value.trim();
                  s.solverSeed = v === '' ? null : num(v, 0);
                });
              }}
              style={fieldStyle}
            />
          </Row>
          <Row label="Set boundary worth (slots, spacing only)">
            <input
              data-testid="boundary-slots"
              type="number"
              value={settings.setBoundarySlots}
              onChange={(e) => {
                updateSettings((s) => {
                  s.setBoundarySlots = num(e.target.value, s.setBoundarySlots);
                });
              }}
              style={fieldStyle}
            />
          </Row>
        </div>

        <SectionTitle>SINGLE-SHOW PREFERENCE DEFAULTS (BY CLASS COUNT)</SectionTitle>
        <div style={{ fontSize: 11, color: 'var(--plum-ghost)', marginBottom: 8 }}>
          Up to the first number of classes → High; up to the second → Medium; more → None. Changing
          this re-applies defaults to performers you have not set by hand.
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <Row label="High up to">
            <input
              data-testid="threshold-high"
              type="number"
              value={high}
              onChange={(e) => setHigh(e.target.value)}
              onBlur={() => {
                updatePrefThresholds({
                  high: num(high, settings.prefThresholds.high),
                  medium: num(medium, settings.prefThresholds.medium),
                });
              }}
              style={{ ...fieldStyle, width: 60 }}
            />
          </Row>
          <Row label="Medium up to">
            <input
              data-testid="threshold-medium"
              type="number"
              value={medium}
              onChange={(e) => setMedium(e.target.value)}
              onBlur={() => {
                updatePrefThresholds({
                  high: num(high, settings.prefThresholds.high),
                  medium: num(medium, settings.prefThresholds.medium),
                });
              }}
              style={{ ...fieldStyle, width: 60 }}
            />
          </Row>
        </div>
      </div>
    </div>
  );
}
