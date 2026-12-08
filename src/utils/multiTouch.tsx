import React, { useRef } from 'react';
import { haptics } from './haptics';

export interface MultiHoldTracker {
  onPointerDown: (e: React.PointerEvent<HTMLElement>) => void;
  onPointerUp: (e: React.PointerEvent<HTMLElement>) => void;
  onPointerCancel: (e: React.PointerEvent<HTMLElement>) => void;
  onLostPointerCapture: (e: React.PointerEvent<HTMLElement>) => void;
  onContextMenu: (e: React.MouseEvent<HTMLElement>) => void;
}

/**
 * Creates per-button multi-touch hold handlers backed by a Set<number> of active pointerIds
 * and pointer capture, so pressing 2+ buttons simultaneously on mobile or desktop
 * never cancels or interferes with another held button.
 */
export function createMultiHoldHandlers(onHoldChange: (active: boolean) => void): MultiHoldTracker {
  const pointers = new Set<number>();

  const release = (pointerId: number) => {
    if (pointers.delete(pointerId) || pointers.size === 0) {
      onHoldChange(pointers.size > 0);
    }
  };

  return {
    onPointerDown: (e) => {
      e.preventDefault();
      const wasEmpty = pointers.size === 0;
      pointers.add(e.pointerId);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }
      if (wasEmpty) {
        haptics.move();
      }
      onHoldChange(true);
    },
    onPointerUp: (e) => {
      release(e.pointerId);
    },
    onPointerCancel: (e) => {
      release(e.pointerId);
    },
    onLostPointerCapture: (e) => {
      release(e.pointerId);
    },
    onContextMenu: (e) => {
      e.preventDefault();
    },
  };
}

interface HoldButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> {
  onHoldChange?: (active: boolean) => void;
  onHoldStart?: () => void;
  onHoldEnd?: () => void;
  onPressStart?: () => void;
  haptic?: 'move' | 'tap' | 'impact' | 'none';
  children: React.ReactNode;
}

/**
 * Multi-touch safe hold button: tracks its own Set<number> of pointerIds via ref
 * and captures pointers so 2+ buttons can be held/tapped concurrently without interference.
 */
export function HoldButton({
  onHoldChange,
  onHoldStart,
  onHoldEnd,
  onPressStart,
  haptic = 'move',
  className = '',
  children,
  ...rest
}: HoldButtonProps) {
  const pointersRef = useRef<Set<number>>(new Set());

  const releasePointer = (pointerId: number) => {
    if (pointersRef.current.has(pointerId)) {
      pointersRef.current.delete(pointerId);
      if (pointersRef.current.size === 0) {
        onHoldChange?.(false);
        onHoldEnd?.();
      }
    }
  };

  return (
    <button
      type="button"
      {...rest}
      className={`${className} touch-none select-none`}
      onPointerDown={(e) => {
        e.preventDefault();
        const wasEmpty = pointersRef.current.size === 0;
        pointersRef.current.add(e.pointerId);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if unsupported
        }
        if (wasEmpty) {
          if (haptic === 'tap') haptics.tap();
          else if (haptic === 'impact') haptics.impact();
          else if (haptic === 'move') haptics.move();
          onHoldChange?.(true);
          onHoldStart?.();
          onPressStart?.();
        }
      }}
      onPointerUp={(e) => releasePointer(e.pointerId)}
      onPointerCancel={(e) => releasePointer(e.pointerId)}
      onLostPointerCapture={(e) => releasePointer(e.pointerId)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}
