import type { Provenance } from '../engine/types';

/**
 * TRC SGR passenger timetable, Dar es Salaam - Morogoro - Dodoma, in effect
 * from 3 January 2026 (PUBLISHED, source `trc-timetable-2026`).
 *
 * TRC publishes times only at the main stations (Dar es Salaam, Morogoro,
 * Dodoma). Times at the intermediate stations are DERIVED by the engine:
 * it spreads the published running time over the stops in proportion to a
 * reference run of the train model.
 *
 * Where the press copy of the timetable is ambiguous, the reading used here
 * is stated in `note` on the service.
 */
export const TIMETABLE_PROVENANCE: Provenance = 'PUBLISHED';
export const TIMETABLE_SOURCE_ID = 'trc-timetable-2026';
export const TIMETABLE_EFFECTIVE = '3 January 2026';

export type ServiceKind = 'express' | 'emu' | 'ordinary' | 'unstated';

export const KIND_LABEL: Record<ServiceKind, string> = {
  express: 'Express',
  emu: 'EMU',
  ordinary: 'Ordinary',
  unstated: 'Type not stated',
};

/** A published time at a timing point. A single time at an intermediate stop is read as the arrival. */
export interface TimingPoint {
  station: string;
  arr?: string; // HH:MM
  dep?: string; // HH:MM
  /** DERIVED rather than read from the source (see the service note). */
  derived?: boolean;
}

export interface ServiceDef {
  id: string;
  trainSet: string;
  kind: ServiceKind;
  direction: 1 | -1; // 1 = towards Dodoma, -1 = towards Dar es Salaam
  /** HH:MM departure from the origin (the first timing point). */
  departure: string;
  /** 'express' stops only at its timing points; 'all' stops at every station between origin and destination. */
  pattern: 'express' | 'all';
  timing: TimingPoint[];
  note?: string;
}

/** Kept for older callers: the stops of the Morogoro-only services. */
export const EXPRESS_STOPS = ['DAR', 'MOR', 'DOD'];

const svc = (s: Omit<ServiceDef, 'departure'>): ServiceDef => ({ ...s, departure: s.timing[0].dep! });

/**
 * Order matters for the tests: [0] down express, [1] up express, [2] down all-stops over the whole line.
 * Ordinary and express trains are locomotive-hauled in service; release 1 simulates every
 * service with the EMU dynamics model (ASSUMED).
 */
export const SERVICES: ServiceDef[] = [
  svc({
    id: 'EXP-0600', trainSet: 'EXP-1', kind: 'express', direction: 1, pattern: 'express',
    timing: [{ station: 'DAR', dep: '06:00' }, { station: 'MOR', arr: '07:40' }, { station: 'DOD', arr: '09:42' }],
  }),
  svc({
    id: 'EXP-0515', trainSet: 'EXP-2', kind: 'express', direction: -1, pattern: 'express',
    timing: [{ station: 'DOD', dep: '05:15' }, { station: 'MOR', arr: '07:12' }, { station: 'DAR', arr: '08:53' }],
  }),
  svc({
    id: 'ORD-0930', trainSet: 'ORD-1', kind: 'ordinary', direction: 1, pattern: 'all',
    timing: [{ station: 'DAR', dep: '09:30' }, { station: 'MOR', arr: '11:15' }, { station: 'DOD', arr: '13:25' }],
  }),
  svc({
    id: 'EMU-0800', trainSet: 'EMU-1', kind: 'emu', direction: 1, pattern: 'express',
    timing: [{ station: 'DAR', dep: '08:00' }, { station: 'MOR', arr: '09:25', dep: '09:30' }, { station: 'DOD', arr: '11:15' }],
  }),
  svc({
    id: 'ORD-1415', trainSet: 'ORD-2', kind: 'ordinary', direction: -1, pattern: 'all',
    timing: [{ station: 'DOD', dep: '14:15' }, { station: 'MOR', arr: '16:15', dep: '16:20' }, { station: 'DAR', arr: '18:10' }],
  }),
  svc({
    id: 'ORD-1715', trainSet: 'ORD-3', kind: 'ordinary', direction: -1, pattern: 'all',
    timing: [{ station: 'DOD', dep: '17:15' }, { station: 'MOR', arr: '19:20' }, { station: 'DAR', arr: '21:10' }],
    note: 'Listed with the ordinary trains; type not stated explicitly.',
  }),
  svc({
    id: 'EMU-1840', trainSet: 'EMU-2', kind: 'emu', direction: -1, pattern: 'express',
    timing: [{ station: 'DOD', dep: '18:40' }, { station: 'MOR', arr: '20:25' }, { station: 'DAR', arr: '21:55' }],
    note: 'Source says it "reaches Dodoma at 09:55 pm" after leaving Dodoma; read as arrival in Dar es Salaam.',
  }),
  svc({
    id: 'SVC-1855', trainSet: 'TRN-1', kind: 'unstated', direction: 1, pattern: 'express',
    timing: [{ station: 'DAR', dep: '18:55' }, { station: 'MOR', arr: '20:25' }, { station: 'DOD', arr: '23:01' }],
    note: 'Source gives Morogoro "08:25 am" and Dodoma "11:01"; read as 20:25 and 23:01. The 90-minute run to Morogoro only fits a Morogoro-only stopping pattern.',
  }),
  svc({
    id: 'ORD-0950', trainSet: 'ORD-4', kind: 'ordinary', direction: -1, pattern: 'all',
    timing: [{ station: 'MOR', dep: '09:50' }, { station: 'DAR', arr: '11:40' }],
    note: 'Morogoro - Dar es Salaam short working.',
  }),
  svc({
    id: 'ORD-1600', trainSet: 'ORD-5', kind: 'ordinary', direction: 1, pattern: 'all',
    timing: [{ station: 'DAR', dep: '16:00' }, { station: 'MOR', arr: '17:50', derived: true }],
    note: 'Dar es Salaam - Morogoro short working. Source repeats 11:40 as the Morogoro arrival; 17:50 is DERIVED from the 1 h 50 min run of the opposite working.',
  }),
];

export const hhmmToS = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 3600 + m * 60;
};

/** Published time at a station for a service, if any: arrival, else departure. */
export function publishedTime(s: ServiceDef, station: string): { arr?: string; dep?: string; derived?: boolean } | undefined {
  return s.timing.find((p) => p.station === station);
}
