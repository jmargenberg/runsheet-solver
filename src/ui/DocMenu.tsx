import { useRef, useState } from 'react';
import { useStore } from '../store/store';
import { useClickOutside } from './useClickOutside';

/** Document switcher dropdown in the top bar: open, create, rename, duplicate, delete. */
export function DocMenu() {
  const doc = useStore((s) => s.doc);
  const docIndex = useStore((s) => s.docIndex);
  const createDocument = useStore((s) => s.createDocument);
  const openDocument = useStore((s) => s.openDocument);
  const renameDocument = useStore((s) => s.renameDocument);
  const duplicateDocument = useStore((s) => s.duplicateDocument);
  const deleteDocument = useStore((s) => s.deleteDocument);

  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const close = () => {
    setOpen(false);
    setRenaming(false);
    setConfirmingDelete(false);
  };

  useClickOutside(rootRef, open, close);

  const submitCreate = () => {
    const name = newName.trim();
    if (!name) return;
    createDocument(name);
    setNewName('');
    close();
  };

  const submitRename = () => {
    if (!doc) return;
    const name = renameValue.trim();
    if (name) renameDocument(doc.id, name);
    setRenaming(false);
  };

  return (
    <div ref={rootRef} style={{ position: 'relative' }}>
      <button
        data-testid="doc-menu-button"
        onClick={() => (open ? close() : setOpen(true))}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          fontSize: 14,
          fontWeight: 600,
          color: 'var(--plum-mid)',
          cursor: 'pointer',
          background: 'none',
          border: 'none',
          padding: '4px 6px',
        }}
      >
        {doc ? doc.name : 'No document'}
        <span style={{ fontSize: 10, color: 'var(--plum-faint)' }}>▾</span>
      </button>

      {open && (
        <div
          data-testid="doc-menu"
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            zIndex: 40,
            minWidth: 280,
            background: 'var(--panel)',
            borderRadius: 12,
            boxShadow: '0 4px 18px rgba(92,46,79,0.18)',
            border: '1px solid var(--plum-a12)',
            padding: 10,
          }}
        >
          {docIndex.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginBottom: 8 }}>
              {docIndex.map((e) => (
                <button
                  key={e.id}
                  data-testid={`doc-item-${e.name}`}
                  onClick={() => {
                    openDocument(e.id);
                    close();
                  }}
                  style={{
                    textAlign: 'left',
                    padding: '7px 10px',
                    borderRadius: 8,
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: 13,
                    fontWeight: e.id === doc?.id ? 700 : 500,
                    color: 'var(--plum-deep)',
                    background: e.id === doc?.id ? 'var(--plum-a06)' : 'transparent',
                  }}
                >
                  {e.name}
                </button>
              ))}
            </div>
          )}

          {doc && (
            <div
              style={{
                display: 'flex',
                gap: 6,
                paddingBottom: 8,
                marginBottom: 8,
                borderBottom: '1px solid var(--plum-a12)',
              }}
            >
              {renaming ? (
                <>
                  <input
                    data-testid="rename-input"
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && submitRename()}
                    autoFocus
                    style={{
                      flex: 1,
                      fontSize: 12.5,
                      padding: '5px 8px',
                      borderRadius: 8,
                      border: '1px solid var(--plum-a25)',
                      outline: 'none',
                    }}
                  />
                  <MenuButton testid="rename-confirm" onClick={submitRename} label="Save" />
                </>
              ) : (
                <>
                  <MenuButton
                    testid="rename-doc"
                    onClick={() => {
                      setRenaming(true);
                      setRenameValue(doc.name);
                    }}
                    label="Rename"
                  />
                  <MenuButton
                    testid="duplicate-doc"
                    onClick={() => {
                      duplicateDocument(doc.id);
                      close();
                    }}
                    label="Duplicate"
                  />
                  {confirmingDelete ? (
                    <MenuButton
                      testid="delete-doc-confirm"
                      onClick={() => {
                        deleteDocument(doc.id);
                        close();
                      }}
                      label="Really delete?"
                      danger
                    />
                  ) : (
                    <MenuButton
                      testid="delete-doc"
                      onClick={() => setConfirmingDelete(true)}
                      label="Delete"
                      danger
                    />
                  )}
                </>
              )}
            </div>
          )}

          <div style={{ display: 'flex', gap: 6 }}>
            <input
              data-testid="new-doc-name"
              placeholder="New running order…"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitCreate()}
              style={{
                flex: 1,
                fontSize: 12.5,
                padding: '5px 8px',
                borderRadius: 8,
                border: '1px solid var(--plum-a25)',
                outline: 'none',
              }}
            />
            <MenuButton testid="new-doc-create" onClick={submitCreate} label="Create" />
          </div>
        </div>
      )}
    </div>
  );
}

function MenuButton({
  testid,
  onClick,
  label,
  danger = false,
}: {
  testid: string;
  onClick: () => void;
  label: string;
  danger?: boolean;
}) {
  return (
    <button
      data-testid={testid}
      onClick={onClick}
      style={{
        fontSize: 11.5,
        fontWeight: 700,
        padding: '5px 10px',
        borderRadius: 999,
        border: '1.5px solid var(--plum-a25)',
        background: 'transparent',
        color: danger ? 'var(--heat-0)' : 'var(--plum)',
        cursor: 'pointer',
        whiteSpace: 'nowrap',
      }}
    >
      {label}
    </button>
  );
}
