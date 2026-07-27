import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store/store';
import type { DocShowMode } from '../domain/model';
import { useClickOutside } from './useClickOutside';
import { canRedo, canUndo } from '../domain/history';
import { DocMenu } from './DocMenu';
import { ImportDialog, NamesReviewDialog } from './ImportDialog';
import { SettingsDialog } from './SettingsDialog';
import { HistoryMenu } from './HistoryMenu';
import { TourRestartButton } from './Tour';
import { exportCsvRows } from '../domain/export';
import { toCsvText } from '../io/csvText';

/** Top bar per design 3a: brand · doc switcher · undo/redo/star · import.
 *  Mode pills, export and Shuffle join in later chunks as they gain function. */
export function TopBar() {
  const doc = useStore((s) => s.doc);
  const timeline = useStore((s) => s.timeline);
  const undoAction = useStore((s) => s.undo);
  const redoAction = useStore((s) => s.redo);
  const [importOpen, setImportOpen] = useState(false);
  const [namesOpen, setNamesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const undoable = timeline ? canUndo(timeline) : false;
  const redoable = timeline ? canRedo(timeline) : false;

  return (
    <header
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        padding: '14px 32px',
        background: 'var(--panel)',
        borderBottom: '1px solid var(--plum-a12)',
      }}
    >
      <div
        style={{
          fontFamily: 'var(--font-serif)',
          fontStyle: 'italic',
          fontWeight: 600,
          fontSize: 26,
          color: 'var(--plum)',
        }}
      >
        RunSheet Solver
      </div>
      <div style={{ width: 1, height: 24, background: 'var(--plum-a15)' }} />
      <DocMenu />
      {doc && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 2, marginLeft: 6 }}>
          <IconButton
            testid="undo"
            title="Undo"
            onClick={undoAction}
            disabled={!undoable}
            glyph="↺"
          />
          <IconButton
            testid="redo"
            title="Redo"
            onClick={redoAction}
            disabled={!redoable}
            glyph="↻"
          />
          <HistoryMenu />
        </div>
      )}
      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
        {doc && <ShowModeSwitch />}
        {doc && Object.keys(doc.acts).length > 0 && <ModePills />}
        {doc?.roster && (
          <OutlineButton testid="names-review" label="Names" onClick={() => setNamesOpen(true)} />
        )}
        <OutlineButton testid="import-csv" label="Import CSV" onClick={() => setImportOpen(true)} />
        {doc && Object.keys(doc.acts).length > 0 && <ExportMenu />}
        <TourRestartButton />
        <button
          data-testid="open-settings"
          title="Settings"
          onClick={() => setSettingsOpen(true)}
          style={{
            cursor: 'pointer',
            border: 'none',
            background: 'transparent',
            fontSize: 17,
            color: 'var(--plum-muted)',
            padding: '4px 6px',
          }}
        >
          ⚙
        </button>
        {doc && doc.showMode === 'both' && Object.keys(doc.acts).length > 0 && <LockShowsButton />}
        {doc && Object.keys(doc.acts).length > 0 && <ShuffleButton />}
      </div>
      {importOpen && <ImportDialog onClose={() => setImportOpen(false)} />}
      {namesOpen && <NamesReviewDialog onClose={() => setNamesOpen(false)} />}
      {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
    </header>
  );
}

/** The single-show / two-show mode switcher. Rendered from the document's
 *  stored mode (never local state) so cancelling the confirm dialog reverts
 *  the select without extra bookkeeping. */
function ShowModeSwitch() {
  const doc = useStore((s) => s.doc);
  const setShowMode = useStore((s) => s.setShowMode);
  const [confirming, setConfirming] = useState(false);
  if (!doc) return null;
  return (
    <>
      <label
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 7,
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: 'var(--plum-muted)',
        }}
      >
        Mode
        <select
          data-testid="show-mode"
          value={doc.showMode}
          onChange={(e) => {
            const next = e.target.value as DocShowMode;
            if (next === doc.showMode) return;
            if (next === 'single') setConfirming(true);
            else setShowMode('both');
          }}
          style={{
            cursor: 'pointer',
            fontFamily: 'var(--font-sans)',
            fontSize: 12.5,
            fontWeight: 700,
            letterSpacing: 'normal',
            textTransform: 'none',
            color: 'var(--plum)',
            padding: '7px 10px',
            borderRadius: 999,
            border: '1.5px solid var(--plum-a25)',
            background: 'transparent',
          }}
        >
          {/* the closed control sizes to the widest option, so shorten the
              two-show label while single mode is active to save header space */}
          <option value="both">
            {doc.showMode === 'single' ? 'Two shows' : 'Two shows (early + late)'}
          </option>
          <option value="single">One show</option>
        </select>
      </label>
      {confirming && (
        <ConfirmSingleShowDialog
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setShowMode('single');
            setConfirming(false);
          }}
        />
      )}
    </>
  );
}

/** Both -> single is the one mode change that rearranges acts, so it warns
 *  first. The merge itself is a single history entry and fully undoable. */
function ConfirmSingleShowDialog({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const doc = useStore((s) => s.doc);
  const lateCount = doc
    ? doc.arrangement.buckets['late/set1'].length + doc.arrangement.buckets['late/set2'].length
    : 0;
  return (
    <div style={confirmOverlayStyle} onClick={onCancel}>
      <div
        style={confirmDialogStyle}
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        <div
          style={{
            fontFamily: 'var(--font-serif)',
            fontWeight: 700,
            fontSize: 24,
            color: 'var(--plum)',
            marginBottom: 10,
          }}
        >
          Switch to one show?
        </div>
        <div style={{ fontSize: 13.5, lineHeight: 1.55, color: 'var(--plum-deep)' }}>
          {lateCount > 0 ? (
            <>
              The <b>{lateCount}</b> act{lateCount === 1 ? '' : 's'} currently in the late show will
              be merged into the single show: in each set they keep their order, placed after the
              acts already there from the early show.
            </>
          ) : (
            <>The late show is empty, so no acts need to move.</>
          )}{' '}
          Any locks pinning acts to a specific show are cleared. You can undo this, or switch back
          to two shows at any time.
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 22 }}>
          <button data-testid="show-mode-cancel" onClick={onCancel} style={confirmCancelStyle}>
            Cancel
          </button>
          <button data-testid="show-mode-confirm" onClick={onConfirm} style={confirmSolidStyle}>
            Switch to one show
          </button>
        </div>
      </div>
    </div>
  );
}

const confirmOverlayStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(61,35,52,0.35)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 100,
};

const confirmDialogStyle: React.CSSProperties = {
  background: 'var(--panel)',
  borderRadius: 16,
  boxShadow: '0 8px 40px rgba(61,35,52,0.3)',
  padding: '26px 30px',
  width: 460,
  maxWidth: '92vw',
};

const confirmCancelStyle: React.CSSProperties = {
  cursor: 'pointer',
  fontSize: 12.5,
  fontWeight: 700,
  color: 'var(--plum)',
  padding: '8px 16px',
  borderRadius: 999,
  border: '1.5px solid var(--plum-a25)',
  background: 'transparent',
};

const confirmSolidStyle: React.CSSProperties = {
  cursor: 'pointer',
  fontSize: 12.5,
  fontWeight: 700,
  color: '#fbf2ea',
  padding: '8px 16px',
  borderRadius: 999,
  border: '1.5px solid var(--plum)',
  background: 'var(--plum)',
};

/** Document-level "Lock shows": acts stay in their announced show — order and
 *  sets within each show stay free. For when tickets are already on sale. */
function LockShowsButton() {
  const doc = useStore((s) => s.doc);
  const setShowsLocked = useStore((s) => s.setShowsLocked);
  if (!doc) return null;
  const locked = doc.showsLocked;
  return (
    <button
      data-testid="lock-shows"
      title={
        locked
          ? 'Shows are locked: every act stays in its announced show. Order and sets within each show stay free. Click to unlock.'
          : 'Lock each act into its current show (for when tickets are already on sale). Order and sets within each show stay free.'
      }
      onClick={() => setShowsLocked(!locked)}
      style={{
        cursor: 'pointer',
        fontSize: 12.5,
        fontWeight: 700,
        padding: '8px 14px',
        borderRadius: 999,
        border: locked ? '1.5px solid var(--plum)' : '1.5px solid var(--plum-a25)',
        background: locked ? 'var(--plum)' : 'transparent',
        color: locked ? '#fbf2ea' : 'var(--plum)',
      }}
    >
      {locked ? '🔒 Shows locked' : '🔓 Lock shows'}
    </button>
  );
}

function ExportMenu() {
  const doc = useStore((s) => s.doc);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, open, () => {
    setOpen(false);
  });
  if (!doc) return null;
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <OutlineButton testid="export-menu" label="Export ▾" onClick={() => setOpen((v) => !v)} />
      {open && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            right: 0,
            zIndex: 40,
            marginTop: 6,
            minWidth: 190,
            background: 'var(--panel)',
            borderRadius: 12,
            boxShadow: '0 4px 18px rgba(92,46,79,0.18)',
            border: '1px solid var(--plum-a12)',
            padding: 6,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          <button
            data-testid="export-pdf"
            onClick={() => {
              void import('../io/pdf').then((m) => {
                m.downloadRunSheetPdf(doc);
              });
              setOpen(false);
            }}
            style={menuItemStyle}
          >
            PDF run sheet
          </button>
          <button
            data-testid="export-csv"
            onClick={() => {
              const rows = exportCsvRows(doc);
              const blob = new Blob([toCsvText(rows)], { type: 'text/csv' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `${doc.name.replace(/[^\w-]+/g, '-').toLowerCase()}.csv`;
              a.click();
              URL.revokeObjectURL(url);
              setOpen(false);
            }}
            style={menuItemStyle}
          >
            CSV (re-importable)
          </button>
        </div>
      )}
    </div>
  );
}

const menuItemStyle: React.CSSProperties = {
  textAlign: 'left',
  padding: '8px 12px',
  borderRadius: 8,
  border: 'none',
  cursor: 'pointer',
  fontSize: 12.5,
  fontWeight: 600,
  color: 'var(--plum-deep)',
  background: 'transparent',
  fontFamily: 'var(--font-sans)',
};

function ShuffleButton() {
  const shuffle = useStore((s) => s.shuffle);
  const [busy, setBusy] = useState(false);
  return (
    <button
      data-testid="shuffle"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        // paint the busy state before the synchronous solve blocks the thread
        setTimeout(() => {
          shuffle();
          setBusy(false);
        }, 30);
      }}
      style={{
        border: 'none',
        cursor: busy ? 'wait' : 'pointer',
        background: busy ? 'var(--plum-disabled)' : 'var(--gold)',
        color: '#fff',
        fontFamily: 'var(--font-sans)',
        fontSize: 14,
        fontWeight: 700,
        padding: '10px 24px',
        borderRadius: 999,
        boxShadow: busy ? 'none' : 'var(--shadow-gold)',
      }}
    >
      {busy ? 'Shuffling…' : 'Shuffle'}
    </button>
  );
}

function ModePills() {
  const viewMode = useStore((s) => s.viewMode);
  const setViewMode = useStore((s) => s.setViewMode);
  const single = useStore((s) => s.doc?.showMode === 'single');
  // the multi-show view has nothing to colour with only one show — fall back
  useEffect(() => {
    if (single && viewMode === 'multi') setViewMode('heat');
  }, [single, viewMode, setViewMode]);
  const modes = (
    [
      { key: 'heat', label: 'Heatmap' },
      { key: 'multi', label: 'Multi-show' },
      { key: 'plain', label: 'Plain' },
    ] as const
  ).filter((m) => m.key !== 'multi' || !single);
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        background: 'var(--plum-a06)',
        borderRadius: 999,
        padding: 3,
      }}
    >
      {modes.map((m) => (
        <button
          key={m.key}
          data-testid={`mode-${m.key}`}
          onClick={() => setViewMode(m.key)}
          style={{
            padding: '6px 16px',
            borderRadius: 999,
            border: 'none',
            cursor: 'pointer',
            background: viewMode === m.key ? 'var(--plum)' : 'transparent',
            color: viewMode === m.key ? '#fbf2ea' : 'var(--mode-idle)',
            fontSize: 12.5,
            fontWeight: viewMode === m.key ? 700 : 600,
          }}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}

function OutlineButton({
  testid,
  label,
  onClick,
}: {
  testid: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      data-testid={testid}
      onClick={onClick}
      style={{
        cursor: 'pointer',
        fontSize: 12.5,
        fontWeight: 700,
        color: 'var(--plum)',
        padding: '8px 14px',
        borderRadius: 999,
        border: '1.5px solid var(--plum-a25)',
        background: 'transparent',
      }}
    >
      {label}
    </button>
  );
}

function IconButton({
  testid,
  title,
  onClick,
  disabled,
  glyph,
  gold = false,
}: {
  testid: string;
  title: string;
  onClick: () => void;
  disabled: boolean;
  glyph: string;
  gold?: boolean;
}) {
  return (
    <button
      data-testid={testid}
      title={title}
      onClick={onClick}
      disabled={disabled}
      style={{
        cursor: disabled ? 'default' : 'pointer',
        padding: '5px 10px',
        borderRadius: 8,
        border: 'none',
        background: 'transparent',
        fontSize: 15,
        color: disabled ? 'var(--plum-disabled)' : gold ? 'var(--gold)' : 'var(--plum-muted)',
      }}
    >
      {glyph}
    </button>
  );
}
