import { useEffect, type RefObject } from 'react';

/** Close popovers/dropdowns on any pointer press outside the ref, or Escape. */
export const useClickOutside = (
  ref: RefObject<HTMLElement | null>,
  active: boolean,
  onClose: () => void,
): void => {
  useEffect(() => {
    if (!active) return;
    const onPointerDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [ref, active, onClose]);
};
