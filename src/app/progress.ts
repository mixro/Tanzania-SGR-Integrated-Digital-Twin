import { create } from 'zustand';

/** Lessons answered correctly and experiments completed, kept in this browser only. */
const KEY = 'sgr-twin:learning';
const load = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch { return []; }
};
interface Progress { done: string[]; mark: (id: string) => void; clear: () => void }
const save = (done: string[]) => { try { localStorage.setItem(KEY, JSON.stringify(done)); } catch { /* storage unavailable */ } };
export const useProgress = create<Progress>((set, get) => ({
  done: load(),
  mark: (id) => { if (get().done.includes(id)) return; const done = [...get().done, id]; save(done); set({ done }); },
  clear: () => { save([]); set({ done: [] }); },
}));
