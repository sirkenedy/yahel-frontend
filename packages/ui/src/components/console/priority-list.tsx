import { useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { FlowIcon } from '../flow/flow-icon';
import { ConsoleIcon } from './console-icon';

export interface PriorityListItem {
  id: string;
  name: string;
  /** A second line: "Set", "Not set yet". */
  detail?: string;
}

export interface PriorityListProps {
  /** Names the list: "Groups, highest priority first". */
  label: string;
  /** Highest priority first. */
  items: readonly PriorityListItem[];
  /** The item whose details are shown beside the list. */
  currentId?: string | null;
  onPick: (id: string) => void;
  /** Moves the item at `from` to `to`; the caller saves the new order. */
  onMove: (from: number, to: number) => void;
  onRemove: (id: string) => void;
  /** Names a handle: "Reorder Finance, priority 1. Drag, or use the up and down arrow keys." */
  handleLabel: (name: string, priority: number) => string;
  /** Names a row's remove button: "Remove Finance". */
  removeLabel: (name: string) => string;
}

interface Drag {
  from: number;
  to: number;
  dy: number;
}

/**
 * An ordered list where the first wins: each row has a handle to drag it (mouse or touch) or move it with the up and
 * down arrow keys, its place, its name, and a remove button. A keyboard move keeps focus on the moved row's handle.
 */
export function PriorityList({ label, items, currentId, onPick, onMove, onRemove, handleLabel, removeLabel }: PriorityListProps) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const handles = useRef(new Map<string, HTMLButtonElement>());
  const refocus = useRef<string | null>(null);

  useLayoutEffect(() => {
    if (!refocus.current) return;
    handles.current.get(refocus.current)?.focus();
    refocus.current = null;
  });

  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    onMove(from, to);
  };

  const onKey = (event: KeyboardEvent, index: number) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    refocus.current = items[index]?.id ?? null;
    move(index, event.key === 'ArrowUp' ? index - 1 : index + 1);
  };

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>, index: number) => {
    if (event.button !== 0) return;
    event.preventDefault();
    // A pointer drag focuses the handle without its keyboard ring.
    event.currentTarget.focus({ focusVisible: false } as FocusOptions);
    const row = event.currentTarget.closest('li');
    const height = (row?.getBoundingClientRect().height ?? 48) + 2;
    const y0 = event.clientY;
    const handle = event.currentTarget;
    handle.setPointerCapture?.(event.pointerId);
    let current: Drag = { from: index, to: index, dy: 0 };
    setDrag(current);
    const onMoveEvent = (moveEvent: globalThis.PointerEvent) => {
      const dy = moveEvent.clientY - y0;
      current = { from: index, to: Math.max(0, Math.min(items.length - 1, index + Math.round(dy / height))), dy };
      setDrag(current);
    };
    const onUp = () => {
      handle.removeEventListener('pointermove', onMoveEvent);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
      setDrag(null);
      move(current.from, current.to);
    };
    handle.addEventListener('pointermove', onMoveEvent);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  };

  return (
    <ol className="ws-console-priority" aria-label={label}>
      {items.map((item, index) => {
        const dragging = drag?.from === index;
        const over = drag && !dragging && drag.to === index ? (drag.to < drag.from ? 'before' : 'after') : undefined;
        return (
          <li
            key={item.id}
            className="ws-console-priority__row"
            aria-current={item.id === currentId || undefined}
            data-dragging={dragging || undefined}
            data-over={over}
            style={dragging ? { transform: `translateY(${drag.dy}px)` } : undefined}
          >
            <button
              type="button"
              ref={(node) => {
                if (node) handles.current.set(item.id, node);
                else handles.current.delete(item.id);
              }}
              className="ws-console-priority__handle"
              aria-label={handleLabel(item.name, index + 1)}
              onKeyDown={(event) => onKey(event, index)}
              onPointerDown={(event) => onPointerDown(event, index)}
            >
              <ConsoleIcon name="grip" />
            </button>
            <span className="ws-console-priority__num" aria-hidden="true">
              {index + 1}
            </span>
            <button type="button" className="ws-console-priority__pick" aria-current={item.id === currentId || undefined} onClick={() => onPick(item.id)}>
              <span className="ws-console-priority__name">{item.name}</span>
              {item.detail ? <> <span className="ws-console-priority__detail">{item.detail}</span></> : null}
            </button>
            <button type="button" className="ws-console-priority__remove" aria-label={removeLabel(item.name)} onClick={() => onRemove(item.id)}>
              <FlowIcon name="close" />
            </button>
          </li>
        );
      })}
    </ol>
  );
}
