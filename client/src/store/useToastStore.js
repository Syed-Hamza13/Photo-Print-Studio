import { create } from 'zustand';
import { newId } from '../utils/id.js';

/**
 * Transient notifications: progress for long operations and errors worth showing.
 * Nothing here is persisted or undoable.
 *
 * @module store/useToastStore
 */

const AUTO_DISMISS_MS = 4200;

export const useToastStore = create((set, get) => ({
  toasts: [],

  /**
   * @param {{message:string,kind?:'info'|'success'|'warning'|'error',detail?:string,timeout?:number|null}} toast
   * @returns {string} id
   */
  push(toast) {
    const id = newId('toast');
    const entry = {
      id,
      kind: toast.kind ?? 'info',
      message: toast.message,
      detail: toast.detail ?? '',
      progress: toast.progress ?? null,
    };

    set((state) => ({ toasts: [...state.toasts, entry] }));

    if (toast.timeout !== null) {
      setTimeout(() => get().dismiss(id), toast.timeout ?? AUTO_DISMISS_MS);
    }
    return id;
  },

  update(id, patch) {
    set((state) => ({ toasts: state.toasts.map((toast) => (toast.id === id ? { ...toast, ...patch } : toast)) }));
  },

  dismiss(id) {
    set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) }));
  },

  clear() {
    set({ toasts: [] });
  },
}));
