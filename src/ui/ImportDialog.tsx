import { useMemo, useState } from 'react';
import type { Orientation, ParsedRoster } from '../domain/csv';
import { detectOrientation, parseRoster } from '../domain/csv';
import { tokeniseCsv } from '../io/csvText';
import type { MergeDecision } from '../domain/model';
import { findNearDuplicatePairs, pairKey, type NamePair } from '../domain/similarity';
import { findUndecidedPairs } from '../domain/performers';
import { useStore } from '../store/store';
import { decryptText, type EncryptedPayload } from '../io/crypto';
import exampleCsv from '../assets/example-runsheet.csv?raw';
import realExampleEnc from '../assets/real-example.enc.json';

/** Client-side file download. */
const downloadText = (name: string, text: string) => {
  const blob = new Blob([text], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
};

/* ------------------------------------------------------------------ */
/* Shared bits                                                         */
/* ------------------------------------------------------------------ */

const overlayStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(61,35,52,0.35)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 100,
};

const dialogStyle: React.CSSProperties = {
  background: 'var(--panel)',
  borderRadius: 16,
  boxShadow: '0 8px 40px rgba(61,35,52,0.3)',
  padding: '26px 30px',
  width: 560,
  maxWidth: '92vw',
  maxHeight: '86vh',
  overflowY: 'auto',
};

function DialogTitle({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontFamily: 'var(--font-serif)',
        fontWeight: 700,
        fontSize: 24,
        color: 'var(--plum)',
        marginBottom: 4,
      }}
    >
      {children}
    </div>
  );
}

function PillButton({
  label,
  onClick,
  active = false,
  disabled = false,
  testid,
  solid = false,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  testid?: string;
  solid?: boolean;
}) {
  return (
    <button
      data-testid={testid}
      onClick={onClick}
      disabled={disabled}
      style={{
        fontSize: 12.5,
        fontWeight: 700,
        padding: solid ? '9px 22px' : '6px 14px',
        borderRadius: 999,
        cursor: disabled ? 'default' : 'pointer',
        border: solid ? 'none' : '1.5px solid var(--plum-a25)',
        background: solid
          ? disabled
            ? 'var(--plum-disabled)'
            : 'var(--gold)'
          : active
            ? 'var(--plum)'
            : 'transparent',
        color: solid ? '#fff' : active ? '#fbf2ea' : 'var(--plum)',
        boxShadow: solid && !disabled ? 'var(--shadow-gold)' : 'none',
      }}
    >
      {label}
    </button>
  );
}

/** One near-duplicate pair with a merge / keep-separate choice. */
function PairRow({
  pair,
  value,
  onChange,
}: {
  pair: NamePair;
  value: 'merge' | 'separate' | null;
  onChange: (v: 'merge' | 'separate') => void;
}) {
  return (
    <div
      data-testid={`namepair-${pairKey(pair.a, pair.b)}`}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        background: 'var(--paper-warm)',
        borderRadius: 10,
        padding: '10px 12px',
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--plum-deep)' }}>{pair.a}</div>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--plum-deep)' }}>{pair.b}</div>
      </div>
      <div
        style={{
          display: 'flex',
          gap: 3,
          background: 'var(--plum-a06)',
          borderRadius: 999,
          padding: 3,
        }}
      >
        <button
          data-testid="pair-merge"
          onClick={() => onChange('merge')}
          style={{
            fontSize: 11.5,
            fontWeight: 700,
            padding: '5px 12px',
            borderRadius: 999,
            border: 'none',
            cursor: 'pointer',
            background: value === 'merge' ? 'var(--plum)' : 'transparent',
            color: value === 'merge' ? '#fbf2ea' : 'var(--mode-idle)',
          }}
        >
          Same person
        </button>
        <button
          data-testid="pair-separate"
          onClick={() => onChange('separate')}
          style={{
            fontSize: 11.5,
            fontWeight: 700,
            padding: '5px 12px',
            borderRadius: 999,
            border: 'none',
            cursor: 'pointer',
            background: value === 'separate' ? 'var(--plum)' : 'transparent',
            color: value === 'separate' ? '#fbf2ea' : 'var(--mode-idle)',
          }}
        >
          Keep separate
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Import dialog                                                       */
/* ------------------------------------------------------------------ */

export function ImportDialog({ onClose }: { onClose: () => void }) {
  const commitImport = useStore((s) => s.commitImport);
  const doc = useStore((s) => s.doc);

  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<string[][] | null>(null);
  const [override, setOverride] = useState<Orientation | 'auto'>('auto');
  const [choices, setChoices] = useState<Record<string, 'merge' | 'separate'>>({});
  const [dragOver, setDragOver] = useState(false);
  const [askPassword, setAskPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [decryptError, setDecryptError] = useState(false);
  const [decrypting, setDecrypting] = useState(false);

  const loadRealExample = () => {
    setDecrypting(true);
    setDecryptError(false);
    decryptText(realExampleEnc as EncryptedPayload, password)
      .then((text) => {
        setFileName('2026-august-cherry-poppers-running-order.csv');
        setRows(tokeniseCsv(text));
        setChoices({});
        setAskPassword(false);
        setPassword('');
      })
      .catch(() => {
        setDecryptError(true);
      })
      .finally(() => {
        setDecrypting(false);
      });
  };

  const roster: ParsedRoster | null = useMemo(() => {
    if (!rows) return null;
    return parseRoster(rows, override === 'auto' ? undefined : override);
  }, [rows, override]);

  const pendingPairs = useMemo(() => {
    if (!roster) return [];
    return findUndecidedPairs(roster, doc?.mergeDecisions ?? []);
  }, [roster, doc]);

  const allDecided = pendingPairs.every((p) => choices[pairKey(p.a, p.b)] !== undefined);

  const loadFile = (file: File) => {
    void file.text().then((text) => {
      setFileName(file.name);
      setRows(tokeniseCsv(text));
      setChoices({});
    });
  };

  const submit = () => {
    if (!roster || !allDecided) return;
    const decisions: MergeDecision[] = pendingPairs.map((p) => ({
      nameA: p.a,
      nameB: p.b,
      decision: choices[pairKey(p.a, p.b)] ?? 'separate',
    }));
    const base = fileName?.replace(/\.[^.]+$/, '') ?? 'Imported running order';
    commitImport(roster, decisions, base);
    onClose();
  };

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div style={dialogStyle} onClick={(e) => e.stopPropagation()} data-testid="import-dialog">
        <DialogTitle>Import class lists</DialogTitle>
        <div style={{ fontSize: 12, color: 'var(--plum-ghost)', marginBottom: 16 }}>
          CSV with classes as columns (header row of class names) or as rows (class name first in
          each row). Orientation is detected automatically.
        </div>

        {!rows && (
          <label
            data-testid="import-drop"
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const file = e.dataTransfer.files[0];
              if (file) loadFile(file);
            }}
            style={{
              display: 'block',
              border: `2px dashed ${dragOver ? 'var(--gold)' : 'var(--plum-a25)'}`,
              borderRadius: 12,
              padding: '38px 20px',
              textAlign: 'center',
              cursor: 'pointer',
              background: dragOver ? 'rgba(196,148,58,0.08)' : 'var(--paper-warm)',
              color: 'var(--plum-soft)',
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            Drop a CSV here, or click to choose a file
            <input
              data-testid="import-file"
              type="file"
              accept=".csv,text/csv"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) loadFile(file);
              }}
            />
          </label>
        )}

        {!rows && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              marginTop: 14,
              flexWrap: 'wrap',
            }}
          >
            <button
              data-testid="download-example"
              onClick={() => downloadText('example-runsheet.csv', exampleCsv)}
              style={{
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 700,
                color: 'var(--plum)',
                padding: '7px 13px',
                borderRadius: 999,
                border: '1.5px dashed var(--plum-a35)',
                background: 'transparent',
              }}
            >
              ⤓ Download example CSV
            </button>
            <button
              data-testid="load-real-example"
              onClick={() => setAskPassword((v) => !v)}
              style={{
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 700,
                color: 'var(--plum)',
                padding: '7px 13px',
                borderRadius: 999,
                border: '1.5px dashed var(--plum-a35)',
                background: 'transparent',
              }}
            >
              🔒 Load real example…
            </button>
            {askPassword && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%' }}>
                <div style={{ flex: 1, position: 'relative', display: 'flex' }}>
                  <input
                    data-testid="example-password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Password"
                    value={password}
                    autoFocus
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setDecryptError(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') loadRealExample();
                    }}
                    style={{
                      flex: 1,
                      fontSize: 12.5,
                      padding: '7px 34px 7px 10px',
                      borderRadius: 8,
                      border: `1px solid ${decryptError ? 'var(--heat-0)' : 'var(--plum-a25)'}`,
                      outline: 'none',
                    }}
                  />
                  <button
                    data-testid="toggle-password-visibility"
                    type="button"
                    title={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    style={{
                      position: 'absolute',
                      right: 4,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      border: 'none',
                      background: 'transparent',
                      cursor: 'pointer',
                      fontSize: 13,
                      padding: '2px 6px',
                      color: 'var(--plum-muted)',
                      opacity: showPassword ? 1 : 0.6,
                    }}
                  >
                    👁
                  </button>
                </div>
                <PillButton
                  testid="decrypt-confirm"
                  label={decrypting ? 'Unlocking…' : 'Unlock'}
                  onClick={loadRealExample}
                  disabled={decrypting || password === ''}
                />
                {decryptError && (
                  <span
                    data-testid="decrypt-error"
                    style={{ fontSize: 12, fontWeight: 700, color: 'var(--heat-0)' }}
                  >
                    Wrong password
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {roster && (
          <>
            <div
              data-testid="import-summary"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '10px 14px',
                background: 'var(--paper-warm)',
                borderRadius: 10,
                marginBottom: 14,
                fontSize: 12.5,
                fontWeight: 600,
                color: 'var(--plum-soft)',
              }}
            >
              <span>
                {fileName} — {roster.classes.length} classes,{' '}
                {roster.classes.reduce((n, c) => n + c.students.length, 0)} names
              </span>
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
                {(['auto', 'columns', 'rows'] as const).map((o) => (
                  <PillButton
                    key={o}
                    testid={`orient-${o}`}
                    label={
                      o === 'auto'
                        ? `Auto (${rows ? detectOrientation(rows) : ''})`
                        : o === 'columns'
                          ? 'Columns'
                          : 'Rows'
                    }
                    active={override === o}
                    onClick={() => setOverride(o)}
                  />
                ))}
              </div>
            </div>

            {pendingPairs.length > 0 && (
              <>
                <div
                  style={{
                    fontSize: 10.5,
                    fontWeight: 800,
                    letterSpacing: 1.5,
                    color: 'var(--gold)',
                    margin: '4px 0 8px',
                  }}
                >
                  ARE THESE THE SAME PERSON?
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--plum-ghost)', marginBottom: 10 }}>
                  These names look alike. Treating one person as two would hide their quick changes,
                  so decide each pair before importing.
                </div>
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    marginBottom: 16,
                  }}
                >
                  {pendingPairs.map((p) => (
                    <PairRow
                      key={pairKey(p.a, p.b)}
                      pair={p}
                      value={choices[pairKey(p.a, p.b)] ?? null}
                      onChange={(v) => {
                        setChoices((c) => ({ ...c, [pairKey(p.a, p.b)]: v }));
                      }}
                    />
                  ))}
                </div>
              </>
            )}

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <PillButton label="Cancel" onClick={onClose} />
              <PillButton
                testid="import-confirm"
                label="Import"
                solid
                disabled={!allDecided}
                onClick={submit}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Names review — reachable any time after import (spec §8)            */
/* ------------------------------------------------------------------ */

export function NamesReviewDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const applyMergeReview = useStore((s) => s.applyMergeReview);

  const pairs = useMemo(() => {
    if (!doc?.roster) return [];
    const allNames = doc.roster.classes.flatMap((c) => c.students);
    return findNearDuplicatePairs(allNames);
  }, [doc]);

  const [choices, setChoices] = useState<Record<string, 'merge' | 'separate'>>(() => {
    const initial: Record<string, 'merge' | 'separate'> = {};
    for (const d of doc?.mergeDecisions ?? []) {
      initial[pairKey(d.nameA, d.nameB)] = d.decision;
    }
    return initial;
  });

  const submit = () => {
    const decisions: MergeDecision[] = pairs
      .filter((p) => choices[pairKey(p.a, p.b)] !== undefined)
      .map((p) => ({
        nameA: p.a,
        nameB: p.b,
        decision: choices[pairKey(p.a, p.b)] ?? 'separate',
      }));
    applyMergeReview(decisions);
    onClose();
  };

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div style={dialogStyle} onClick={(e) => e.stopPropagation()} data-testid="names-dialog">
        <DialogTitle>Similar names</DialogTitle>
        <div style={{ fontSize: 12, color: 'var(--plum-ghost)', marginBottom: 16 }}>
          Every look-alike pair in the imported lists. A missed merge means a hidden conflict —
          change a decision any time and the roster rebuilds.
        </div>
        {pairs.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--plum-soft)', fontStyle: 'italic' }}>
            No similar names found.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
            {pairs.map((p) => (
              <PairRow
                key={pairKey(p.a, p.b)}
                pair={p}
                value={choices[pairKey(p.a, p.b)] ?? null}
                onChange={(v) => {
                  setChoices((c) => ({ ...c, [pairKey(p.a, p.b)]: v }));
                }}
              />
            ))}
          </div>
        )}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <PillButton label="Cancel" onClick={onClose} />
          <PillButton testid="names-save" label="Save" solid onClick={submit} />
        </div>
      </div>
    </div>
  );
}
