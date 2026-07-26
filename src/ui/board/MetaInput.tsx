import { useEffect, useState } from 'react';
import { useStore } from '../../store/store';
import type { ShowMeta } from '../../domain/model';

/** Dashed-underline inline metadata input (design 3a). Commits one history
 *  entry on blur/Enter rather than per keystroke. */
export function MetaInput({
  field,
  width,
  center = false,
  testid,
}: {
  field: keyof ShowMeta;
  width: number;
  center?: boolean;
  testid?: string;
}) {
  const value = useStore((s) => s.doc?.meta[field] ?? '');
  const applyEdit = useStore((s) => s.applyEdit);
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const commit = () => {
    if (draft === value) return;
    applyEdit((d) => {
      d.meta = { ...d.meta, [field]: draft };
    });
  };

  return (
    <input
      data-testid={testid}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
      style={{
        width,
        background: 'transparent',
        border: 'none',
        borderBottom: '1px dashed var(--gold-underline)',
        fontFamily: 'var(--font-sans)',
        fontSize: 13,
        fontWeight: 700,
        color: 'var(--plum)',
        padding: 2,
        outline: 'none',
        textAlign: center ? 'center' : 'left',
      }}
    />
  );
}
