import { PointerSensor } from '@dnd-kit/core';

/** PointerSensor that refuses to start a drag from interactive elements, so a
 *  whole card can be a drag source while its buttons/inputs stay clickable.
 *  Combined with a small activation distance, plain clicks anywhere still
 *  behave as clicks. */
export class SmartPointerSensor extends PointerSensor {
  static activators = [
    {
      eventName: 'onPointerDown' as const,
      handler: ({ nativeEvent }: { nativeEvent: PointerEvent }): boolean => {
        if (!nativeEvent.isPrimary || nativeEvent.button !== 0) return false;
        const target = nativeEvent.target as HTMLElement | null;
        if (target?.closest('button, input, select, textarea, a, [data-no-dnd]')) return false;
        return true;
      },
    },
  ];
}
