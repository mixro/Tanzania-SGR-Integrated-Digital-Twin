import { create } from 'zustand';
import type { Command, Snapshot } from '../engine/sim';
import type { ToWorker } from './worker';

export type Tab = 'overview' | 'train' | 'operations' | 'electrical' | 'mechanical' | 'signalling' | 'energy' | 'sources';

interface AppState {
  snap: Snapshot | null;
  speed: number;
  paused: boolean;
  tab: Tab;
  selectedTrain: string | null;
  follow: boolean;
  setTab: (t: Tab) => void;
  select: (id: string | null) => void;
  setFollow: (f: boolean) => void;
  setSpeed: (v: number) => void;
  togglePause: () => void;
  command: (c: Command) => void;
  reset: () => void;
}

const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
const send = (m: ToWorker) => worker.postMessage(m);

/** Services switched off by the user are remembered between visits. */
const DISABLED_KEY = 'sgr-twin:disabled-services';
const loadDisabled = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(DISABLED_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
};
const initialDisabled = loadDisabled();
if (initialDisabled.length) send({ type: 'command', command: { type: 'services', disabled: initialDisabled } });

/** One store: every department view is a selector over the same simulation snapshot. */
export const useApp = create<AppState>((set, get) => ({
  snap: null,
  speed: 10,
  paused: false,
  tab: 'overview',
  selectedTrain: null,
  follow: false,
  setTab: (tab) => set({ tab }),
  select: (selectedTrain) => set({ selectedTrain }),
  setFollow: (follow) => set({ follow }),
  setSpeed: (speed) => {
    send({ type: 'speed', value: speed });
    set({ speed });
  },
  togglePause: () => {
    const paused = !get().paused;
    send({ type: 'pause', value: paused });
    set({ paused });
  },
  command: (command) => {
    if (command.type === 'services') {
      try { localStorage.setItem(DISABLED_KEY, JSON.stringify(command.disabled)); } catch { /* storage unavailable */ }
    }
    send({ type: 'command', command });
  },
  reset: () => send({ type: 'reset' }),
}));

worker.onmessage = (e: MessageEvent<Snapshot>) => {
  const snap = e.data;
  const sel = useApp.getState().selectedTrain;
  const patch: Partial<AppState> = { snap };
  if (!sel || !snap.trains.some((t) => t.id === sel)) {
    const first = snap.trains.find((t) => t.mode === 'running') ?? snap.trains[0];
    patch.selectedTrain = first ? first.id : null;
  }
  useApp.setState(patch);
};

export const fmtTime = (s: number) => {
  const d = Math.floor(s / 86400);
  const r = s - d * 86400;
  const hh = String(Math.floor(r / 3600)).padStart(2, '0');
  const mm = String(Math.floor((r % 3600) / 60)).padStart(2, '0');
  const ss = String(Math.floor(r % 60)).padStart(2, '0');
  return `${d > 0 ? `Day ${d + 1} ` : ''}${hh}:${mm}:${ss}`;
};
export const fmtHM = (s: number) => fmtTime(s).slice(-8, -3);
