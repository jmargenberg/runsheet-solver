import { useEffect } from 'react';
import { useStore } from './store/store';
import { TopBar } from './ui/TopBar';
import { StatsBar } from './ui/StatsBar';
import { Board } from './ui/board/Board';
import { BoardDataProvider } from './ui/board/BoardData';
import { Rail } from './ui/rail/Rail';
import { HeatKey } from './ui/HeatKey';
import { Tour } from './ui/Tour';
import { TrackingBanner } from './ui/TrackingBanner';

export function App() {
  const init = useStore((s) => s.init);
  const doc = useStore((s) => s.doc);
  const storageError = useStore((s) => s.storageError);
  const clearStorageError = useStore((s) => s.clearStorageError);
  const createDocument = useStore((s) => s.createDocument);

  useEffect(() => {
    init();
  }, [init]);

  return (
    <div style={{ minHeight: '100vh', background: 'var(--paper-warm)' }}>
      <TopBar />
      <StatsBar />
      {storageError && (
        <div
          data-testid="storage-error"
          style={{
            padding: '10px 32px',
            background: 'var(--heat-0-bg)',
            color: 'var(--heat-0)',
            fontSize: 13,
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: 12,
          }}
        >
          {storageError === 'quota'
            ? 'Browser storage is full — recent changes may not be saved. Delete old documents or starred snapshots to free space.'
            : 'Browser storage is unavailable — changes will not survive a reload.'}
          <button
            onClick={clearStorageError}
            style={{
              border: 'none',
              background: 'transparent',
              color: 'inherit',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            ✕
          </button>
        </div>
      )}
      {doc ? (
        <main style={{ display: 'flex', flexDirection: 'column' }}>
          {Object.keys(doc.acts).length > 0 ? (
            <BoardDataProvider doc={doc}>
              <div style={{ display: 'flex', alignItems: 'stretch' }}>
                <Board />
                <Rail />
              </div>
              <HeatKey />
              <TrackingBanner />
              <Tour />
            </BoardDataProvider>
          ) : (
            <div
              style={{
                flex: 1,
                padding: '60px 28px',
                textAlign: 'center',
                color: 'var(--plum-ghost)',
                fontSize: 13,
                fontStyle: 'italic',
              }}
            >
              No classes yet — import a CSV of class lists to begin.
            </div>
          )}
        </main>
      ) : (
        <main
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '60vh',
          }}
        >
          <div
            style={{
              background: 'var(--panel)',
              borderRadius: 14,
              boxShadow: 'var(--shadow-card)',
              padding: '36px 44px',
              textAlign: 'center',
              maxWidth: 460,
            }}
          >
            <div
              style={{
                fontFamily: 'var(--font-serif)',
                fontWeight: 700,
                fontSize: 30,
                color: 'var(--plum)',
                marginBottom: 8,
              }}
            >
              Welcome to RunSheet Solver
            </div>
            <div
              style={{
                fontSize: 13,
                color: 'var(--plum-soft)',
                lineHeight: 1.6,
                marginBottom: 22,
              }}
            >
              Plan the running order of your showcase so every performer has time to change. Start a
              new running order, then import your class lists.
            </div>
            <button
              data-testid="empty-new-doc"
              onClick={() => createDocument('Untitled running order')}
              style={{
                border: 'none',
                cursor: 'pointer',
                background: 'var(--gold)',
                color: '#fff',
                fontSize: 14,
                fontWeight: 700,
                padding: '10px 24px',
                borderRadius: 999,
                boxShadow: 'var(--shadow-gold)',
              }}
            >
              New running order
            </button>
          </div>
        </main>
      )}
    </div>
  );
}
