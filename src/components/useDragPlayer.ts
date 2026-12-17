import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { PlayerId } from '../types';

/** A player being dragged: where the pointer is and which drop target is under it. */
export interface PlayerDrag {
  id: PlayerId;
  x: number;
  y: number;
  /** The `data-drop` value of the drop target under the pointer that would take them, if any. */
  over: string | null;
}

/** How far the pointer must move before a press becomes a drag, so taps still work. */
const DRAG_THRESHOLD = 6;
/** Dragging this close to the top or bottom of the window scrolls the page. */
const SCROLL_EDGE = 70;
const SCROLL_STEP = 10;

/**
 * The `data-drop` value of the drop target at a point on the screen: the
 * innermost one that accepts the drop, since targets can sit inside each other.
 */
function dropTargetAt(x: number, y: number, accepts: (target: string) => boolean): string | null {
  let el = document.elementFromPoint(x, y)?.closest('[data-drop]');
  while (el) {
    const target = el.getAttribute('data-drop');
    if (target && accepts(target)) return target;
    el = el.parentElement?.closest('[data-drop]');
  }
  return null;
}

/**
 * Dragging a player by mouse or touch onto an element marked `data-drop`.
 * Spread `dragProps(id)` on whatever shows the player; `onDrop` is called with
 * the target's `data-drop` value when they are let go over one that `canDrop`
 * accepts. A mouse drags from anywhere on it; a finger only from a part marked
 * `data-drag-handle`.
 *
 * Built on pointer events, because the browser's own drag and drop doesn't
 * work with touch on every phone.
 */
export function useDragPlayer(
  onDrop: (id: PlayerId, target: string) => void,
  canDrop: (id: PlayerId, target: string) => boolean
) {
  const [drag, setDrag] = useState<PlayerDrag | null>(null);
  // The press that may become a drag, and the latest pointer position.
  const pressed = useRef<{ id: PlayerId; x: number; y: number } | null>(null);
  const dragging = useRef(false);
  const pointerY = useRef(0);

  // Keep scrolling while the pointer rests near the top or bottom edge, so a
  // name can be carried further than one screen.
  const isDragging = drag !== null;
  useEffect(() => {
    if (!isDragging) return;
    let frame = requestAnimationFrame(function scroll() {
      if (pointerY.current < SCROLL_EDGE) window.scrollBy(0, -SCROLL_STEP);
      else if (pointerY.current > window.innerHeight - SCROLL_EDGE) window.scrollBy(0, SCROLL_STEP);
      frame = requestAnimationFrame(scroll);
    });
    return () => cancelAnimationFrame(frame);
  }, [isDragging]);

  const stop = () => {
    pressed.current = null;
    dragging.current = false;
    setDrag(null);
  };

  const dragProps = (id: PlayerId) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      // Buttons and menus inside the item keep working as usual.
      if (!(e.target instanceof Element) || e.target.closest('button, select')) return;
      // A finger drags only by a handle (marked `data-drag-handle`, which the
      // styles stop from scrolling); anywhere else it scrolls the page as usual.
      if (e.pointerType !== 'mouse' && !e.target.closest('[data-drag-handle]')) return;
      pressed.current = { id, x: e.clientX, y: e.clientY };
      // Keep getting the pointer's moves after it leaves the item.
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // No active pointer to capture (it was released already): nothing to follow.
      }
    },
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      const press = pressed.current;
      if (!press || press.id !== id) return;
      const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y);
      if (!dragging.current && moved < DRAG_THRESHOLD) return;
      dragging.current = true;
      pointerY.current = e.clientY;
      const over = dropTargetAt(e.clientX, e.clientY, (target) => canDrop(id, target));
      setDrag({ id, x: e.clientX, y: e.clientY, over });
    },
    onPointerUp: (e: ReactPointerEvent<HTMLElement>) => {
      const wasDragging = dragging.current && pressed.current?.id === id;
      const target = wasDragging
        ? dropTargetAt(e.clientX, e.clientY, (candidate) => canDrop(id, candidate))
        : null;
      stop();
      if (target) onDrop(id, target);
    },
    // The browser took the touch over (to scroll, say): nothing is dropped.
    onPointerCancel: stop,
  });

  return { drag, dragProps };
}
