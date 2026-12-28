import { create } from 'zustand';
import type { Command, Snapshot } from '../engine/sim';
import type { ToWorker } from './worker';

export type Tab = 'overview' | 'railway' | 'train' | 'operations' | 'electrical' | 'mechanical' | 'civil' | 'signalling' | 'energy' | 'lab' | 'sources';

/** One sample of the scenario impact trace kept for the Simulation Lab. */
export interface LabSample { t: number; minKV: number | null; avgDelayMin: number; netMW: number; alarms: number }

/** The current scenario run: what was loaded, when, and the state of the line at that moment. */
export interface LabRun {
  scenario: string;
  startT: number;
  startNetKWh: number;
  startInterventions: number;
  startAvgDelayMin: number;
  lowestKV: number | null;
  maxDelayMin: number;
  samples: LabSample[];
}

interface AppState {
  snap: Snapshot | null;
  speed: number;
  paused: boolean;
  tab: Tab;
  labRun: LabRun | null;
  selectedTrain: string | null;
  follow: boolean;
  /** Which 3D equipment scene each department shows, so lessons can link straight to one. */
  equip: Record<string, string>;
  setEquip: (key: string, value: string) => void;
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
  labRun: null,
  selectedTrain: null,
  follow: false,
  equip: {},
  setEquip: (key, value) => set((s) => ({ equip: { ...s.equip, [key]: value } })),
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
  patch.labRun = trackRun(useApp.getState().labRun, snap);
  useApp.setState(patch);
};

const LAB_SAMPLE_S = 30;
const LAB_MAX_SAMPLES = 720; // 6 h of sim time at one sample every 30 s

function sample(snap: Snapshot): LabSample {
  const live = snap.trains.filter((t) => t.mode !== 'finished' && t.mode !== 'waiting');
  const avgDelayMin = live.length ? live.reduce((s, t) => s + Math.max(0, t.delayS), 0) / live.length / 60 : 0;
  return { t: snap.t, minKV: snap.totals.minPantographKV, avgDelayMin, netMW: snap.totals.netLoadMW, alarms: snap.alarms.filter((a) => a.state !== 'cleared').length };
}

/** A new run starts whenever the scenario changes or the simulation is reset (time goes backwards). */
function trackRun(run: LabRun | null, snap: Snapshot): LabRun {
  const s = sample(snap);
  if (!run || run.scenario !== snap.scenario || snap.t < run.startT || (run.samples.length && snap.t < run.samples[run.samples.length - 1].t)) {
    return {
      scenario: snap.scenario,
      startT: snap.t,
      startNetKWh: snap.totals.tractionImportKWh - snap.totals.exportKWh,
      startInterventions: snap.signalling.interventions,
      startAvgDelayMin: s.avgDelayMin,
      lowestKV: s.minKV,
      maxDelayMin: s.avgDelayMin,
      samples: [s],
    };
  }
  const last = run.samples[run.samples.length - 1];
  const lowestKV = s.minKV === null ? run.lowestKV : run.lowestKV === null ? s.minKV : Math.min(run.lowestKV, s.minKV);
  const maxDelayMin = Math.max(run.maxDelayMin, s.avgDelayMin);
  if (snap.t - last.t < LAB_SAMPLE_S) return lowestKV === run.lowestKV && maxDelayMin === run.maxDelayMin ? run : { ...run, lowestKV, maxDelayMin };
  return { ...run, lowestKV, maxDelayMin, samples: [...run.samples, s].slice(-LAB_MAX_SAMPLES) };
}

export const fmtTime = (s: number) => {
  const d = Math.floor(s / 86400);
  const r = s - d * 86400;
  const hh = String(Math.floor(r / 3600)).padStart(2, '0');
  const mm = String(Math.floor((r % 3600) / 60)).padStart(2, '0');
  const ss = String(Math.floor(r % 60)).padStart(2, '0');
  return `${d > 0 ? `Day ${d + 1} ` : ''}${hh}:${mm}:${ss}`;
};
export const fmtHM = (s: number) => fmtTime(s).slice(-8, -3);
