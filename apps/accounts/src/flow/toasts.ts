import type { FlowTone } from '@yahel/ui';
import { useSyncExternalStore } from 'react';

/** A passing confirmation. `id` tells two toasts with the same words apart, so the second restarts the clock. */
export interface Toast {
  id: number;
  text: string;
  tone: FlowTone;
  /** A way to take back what was just done: the toast then stays until whoever showed it removes it. */
  action?: ToastAction;
}

export interface ToastAction {
  label: string;
  onPress: () => void;
  /** The toast was closed without the action: what was done stands from now. */
  onDismiss?: () => void;
}

let current: Toast | null = null;
let issued = 0;
const listeners = new Set<() => void>();
const set = (next: Toast | null) => {
  current = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Says that something worked. One toast shows at a time; a new one takes the last one's place. Never the only place an error is told. */
export const say = (text: string, tone: FlowTone = 'success', action?: ToastAction) => {
  const id = ++issued;
  set({ id, text, tone, ...(action ? { action } : {}) });
  return id;
};
/** Takes the toast away; with `id`, only if that toast is still the one shown. */
export const dismissToast = (id?: number) => {
  if (id === undefined || current?.id === id) set(null);
};
export const useToast = () => useSyncExternalStore(subscribe, () => current);
