import { RBC_AREAS, SIGNALLING } from '../data/signalling';
import type { AlarmManager } from './alarms';
import type { Corridor } from './corridor';
import type { TrainState } from './train';

/**
 * Signalling and telecoms, release 1 model.
 *
 * - Single track; each station has a crossing loop. A line section joins two
 *   adjacent stations and is split into fixed axle-counter blocks.
 * - Interlocking: a train may enter a line section only when the section's
 *   direction lock is free or already set in its direction (no opposing train).
 *   Automatic route setting requests sections up to a horizon ahead.
 * - ETCS Level 2: the RBC grants each train a movement authority (MA) up to the
 *   first block it may not enter. The train's driver model must brake to stop
 *   at the end of authority (EoA); the onboard supervises an EBI curve.
 * - GSM-R: trains need radio coverage to receive MA updates. On loss, the last
 *   MA is kept; after a timeout the train stops at once (ETCS reaction).
 * - Fibre: a redundant ring between stations; one cut degrades redundancy,
 *   two cuts isolate the stations between them from the CTC.
 */

export type BlockState = 'free' | 'occupied' | 'failed' | 'sweep';

export interface Block {
  id: string;
  section: number;
  fromCh: number;
  toCh: number;
  failed: boolean;
  sweep: boolean; // reset after failure: on-sight until a train has passed
  sweepEntered: string | null;
  state: BlockState;
  occupiedBy: string[];
  reservedBy: string | null; // inside a train's MA
}

export interface LineSection {
  index: number;
  id: string;
  fromStation: string;
  toStation: string;
  fromCh: number;
  toCh: number;
  lock: 0 | 1 | -1;
  lockedBy: string | null;
  trains: string[];
}

export interface Bts {
  id: string;
  chainage: number;
  up: boolean;
  connected: string[];
}

export interface FibreLink {
  id: string;
  fromStation: string;
  toStation: string;
  ok: boolean;
}

export interface StationIndication {
  id: string;
  name: string;
  indication: boolean; // CTC receives the station's status
}

export interface SignallingState {
  sections: LineSection[];
  blocks: Block[];
  bts: Bts[];
  fibre: FibreLink[];
  stations: StationIndication[];
  holds: string[]; // trains held at their station by the dispatcher
  interventions: number;
}

export function createSignalling(corridor: Corridor): SignallingState {
  const st = corridor.stations;
  const sections: LineSection[] = [];
  const blocks: Block[] = [];
  for (let i = 0; i < st.length - 1; i++) {
    const a = st[i], b = st[i + 1];
    sections.push({ index: i, id: `L${i + 1}`, fromStation: a.name, toStation: b.name, fromCh: a.chainage, toCh: b.chainage, lock: 0, lockedBy: null, trains: [] });
    const n = Math.max(1, Math.round((b.chainage - a.chainage) / SIGNALLING.blockLengthM.value));
    const len = (b.chainage - a.chainage) / n;
    for (let k = 0; k < n; k++) {
      blocks.push({ id: `L${i + 1}-${k + 1}`, section: i, fromCh: a.chainage + k * len, toCh: a.chainage + (k + 1) * len, failed: false, sweep: false, sweepEntered: null, state: 'free', occupiedBy: [], reservedBy: null });
    }
  }
  const bts: Bts[] = [];
  const sp = SIGNALLING.btsSpacingM.value;
  for (let ch = sp / 2, n = 1; ch < corridor.length + sp / 2; ch += sp, n++) bts.push({ id: `BTS-${String(n).padStart(2, '0')}`, chainage: Math.min(ch, corridor.length), up: true, connected: [] });
  const fibre = sections.map((_s, i) => ({ id: `F${i + 1}`, fromStation: st[i].name, toStation: st[i + 1].name, ok: true }));
  return { sections, blocks, bts, fibre, stations: st.map((s) => ({ id: s.id, name: s.name, indication: true })), holds: [], interventions: 0 };
}

const LOOP_M = 300;

/**
 * Track occupied by a train. A train standing within LOOP_M of a station is
 * in the crossing loop and clears the line sections, and the part of a moving
 * train still inside a station area does not occupy the section behind it
 * (simplification: loops and points are not modelled separately).
 */
export const trainSpan = (t: TrainState, corridor: Corridor): [number, number] | null => {
  if (t.speed < 0.3 && corridor.stations.some((s) => Math.abs(s.chainage - t.chainage) <= LOOP_M)) return null;
  let rear = t.chainage - t.direction * SIGNALLING.trainLengthM.value;
  // The part of the train still inside a station area does not occupy the line behind it
  for (const s of corridor.stations) if ((s.chainage - rear) * t.direction > 0 && (t.chainage - s.chainage) * t.direction > 0) rear = s.chainage;
  return [Math.min(rear, t.chainage), Math.max(rear, t.chainage)];
};

const overlaps = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 - 0.5 && b0 < a1 - 0.5;

export const rbcFor = (corridor: Corridor, ch: number) => {
  const mor = corridor.stationById('MOR').chainage;
  return ch < mor ? RBC_AREAS[0].id : RBC_AREAS[1].id;
};

/** Index of the line section a chainage lies in (stations belong to no section). */
function sectionAt(sig: SignallingState, ch: number): number {
  return sig.sections.findIndex((s) => ch > s.fromCh + 0.5 && ch < s.toCh - 0.5);
}

/**
 * One signalling cycle: occupancy, route setting, movement authorities and
 * radio. Writes t.etcs and t.eoa on every train.
 */
export function updateSignalling(sig: SignallingState, corridor: Corridor, trains: TrainState[], now: number, dt: number, alarms: AlarmManager): void {
  const active = trains.filter((t) => t.mode !== 'finished');

  // 1. Occupancy (axle counters) and section membership
  const spans = new Map(active.map((t) => [t.id, trainSpan(t, corridor)]));
  for (const b of sig.blocks) {
    b.occupiedBy = active.filter((t) => { const sp = spans.get(t.id); return !!sp && overlaps(sp[0], sp[1], b.fromCh, b.toCh); }).map((t) => t.id);
    b.reservedBy = null;
    if (b.sweep) {
      if (!b.sweepEntered && b.occupiedBy.length) b.sweepEntered = b.occupiedBy[0];
      else if (b.sweepEntered && !b.occupiedBy.includes(b.sweepEntered)) {
        b.sweep = false;
        b.sweepEntered = null;
        alarms.log(now, 'signalling', `Block ${b.id} proved clear by sweeping train, back in normal use`);
      }
    }
    b.state = b.failed ? 'failed' : b.occupiedBy.length ? 'occupied' : b.sweep ? 'sweep' : 'free';
  }
  for (const s of sig.sections) {
    s.trains = active.filter((t) => { const sp = spans.get(t.id); return !!sp && overlaps(sp[0], sp[1], s.fromCh, s.toCh); }).map((t) => t.id);
    // Release the direction lock once the section is empty and its holder has not still to enter it
    if (s.trains.length === 0 && s.lock !== 0) {
      const holder = active.find((t) => t.id === s.lockedBy);
      const entry = s.lock === 1 ? s.fromCh : s.toCh;
      const stillNeeded = !!holder && holder.direction === s.lock && (entry - holder.chainage) * holder.direction > -1;
      if (!stillNeeded) {
        s.lock = 0;
        s.lockedBy = null;
      }
    }
  }

  // 2. Radio: connection to the nearest working base station
  for (const b of sig.bts) b.connected = [];
  for (const t of active) {
    const site = sig.bts.filter((b) => b.up && Math.abs(b.chainage - t.chainage) <= SIGNALLING.btsRangeM.value).sort((a, b) => Math.abs(a.chainage - t.chainage) - Math.abs(b.chainage - t.chainage))[0];
    if (site) site.connected.push(t.id);
    t.etcs.radio = site ? site.id : null;
    t.etcs.radioLostS = site ? 0 : t.etcs.radioLostS + dt;
    if (site) t.etcs.srWaitS = 0;
    else if (t.speed < 0.1 && t.etcs.radioLostS > SIGNALLING.radioTimeoutS.value) t.etcs.srWaitS += dt;
    t.etcs.rbc = rbcFor(corridor, t.chainage);
  }

  // 3. Automatic route setting (sections ahead, within the horizon, in order)
  const ordered = [...active].sort((a, b) => a.departureS - b.departureS || a.id.localeCompare(b.id));
  for (const t of ordered) {
    if (sig.holds.includes(t.id) && (t.mode === 'dwell' || t.mode === 'waiting')) continue;
    if ((t.mode === 'waiting' || t.mode === 'dwell') && now < t.dwellUntil - 60) continue; // request a minute before departure
    const d = t.direction;
    const horizon = t.chainage + d * SIGNALLING.routeHorizonM.value;
    let idx = sectionAt(sig, t.chainage);
    if (idx < 0) {
      // at a station: the next section in the direction of travel
      const si = corridor.stations.findIndex((s) => Math.abs(s.chainage - t.chainage) < 1);
      idx = d === 1 ? si : si - 1;
    }
    for (let i = idx; i >= 0 && i < sig.sections.length; i += d) {
      const s = sig.sections[i];
      const entry = d === 1 ? s.fromCh : s.toCh;
      if ((entry - horizon) * d > 0) break;
      if (s.lock === d) continue;
      const opposing = s.trains.some((id) => active.find((x) => x.id === id)?.direction !== d);
      if (s.lock === 0 && !opposing) {
        s.lock = d;
        s.lockedBy = t.id;
        alarms.log(now, 'signalling', `Route set: ${t.id} ${d === 1 ? s.fromStation + ' → ' + s.toStation : s.toStation + ' → ' + s.fromStation} (${s.id})`);
        continue;
      }
      break; // first section not available: stop requesting beyond it
    }
  }

  // 4. Movement authorities
  for (const t of active) {
    const d = t.direction;
    const e = t.etcs;
    let eoa = t.chainage;
    let os: { from: number; to: number } | null = null;
    const held = sig.holds.includes(t.id) && (t.mode === 'dwell' || t.mode === 'waiting');
    if (!held) {
      // Walk blocks ahead in the direction of travel
      const ahead = sig.blocks
        .filter((b) => (d === 1 ? b.toCh > t.chainage + 0.5 : b.fromCh < t.chainage - 0.5))
        .sort((a, b) => (d === 1 ? a.fromCh - b.fromCh : b.toCh - a.toCh));
      eoa = d === 1 ? (ahead[0]?.fromCh ?? t.chainage) : (ahead[0]?.toCh ?? t.chainage);
      if ((eoa - t.chainage) * d < 0) eoa = t.chainage;
      for (const b of ahead) {
        const sec = sig.sections[b.section];
        if (sec.lock !== d) break;
        const others = b.occupiedBy.filter((id) => id !== t.id);
        if (others.length || b.failed) break;
        if (b.sweep && !os) os = d === 1 ? { from: b.fromCh, to: b.toCh } : { from: b.toCh, to: b.fromCh };
        b.reservedBy = b.reservedBy ?? t.id;
        eoa = d === 1 ? b.toCh : b.fromCh;
      }
    }
    // Radio supervision: keep the last MA while out of coverage; after the timeout,
    // brake to a stop, then move on in Staff Responsible once the driver is authorised.
    const radioLost = e.radio === null && e.eoa !== null;
    const sr = radioLost && e.srWaitS > SIGNALLING.srAuthorisationS.value;
    if (radioLost && !sr) {
      eoa = d === 1 ? Math.min(eoa, e.eoa!) : Math.max(eoa, e.eoa!);
      if (e.radioLostS > SIGNALLING.radioTimeoutS.value) {
        const stopAt = t.chainage + d * ((t.speed * t.speed) / (2 * 0.7) + 5);
        eoa = d === 1 ? Math.min(eoa, stopAt) : Math.max(eoa, stopAt);
      }
    }
    e.eoa = eoa;
    const osMs = SIGNALLING.sweepSpeedKmh.value / 3.6;
    e.osLimitMs = sr ? osMs : os ? osMs : null;
    e.osFromCh = sr ? null : os?.from ?? null;
    e.osToCh = sr ? null : os?.to ?? null;
    e.mode = held ? 'SB' : sr ? 'SR' : os ? 'OS' : 'FS';
    const dist = Math.max(0, (eoa - t.chainage) * d);
    e.distToEoa = dist;
    const inOs = sr || (os && (os.from - t.chainage) * d <= 0);
    e.permittedMs = Math.min(inOs ? osMs : corridor.lineSpeedAt(t.chainage), Math.sqrt(2 * SIGNALLING.ebiDecelMs2.value * dist) + SIGNALLING.releaseSpeedKmh.value / 3.6);
    const atMarker = dist < 50 && t.speed < 0.1 && ((t.mode === 'running' && !isScheduledStop(t, corridor)) || ((t.mode === 'dwell' || t.mode === 'waiting') && now >= t.dwellUntil));
    t.held = held || atMarker;
    if (t.held) e.heldS += dt;
    else e.heldS = 0;
    // EBI supervision
    if (t.speed > e.permittedMs + 2 / 3.6 && t.mode === 'running') {
      if (!e.intervention) {
        sig.interventions += 1;
        alarms.log(now, 'signalling', `ETCS brake intervention on ${t.id}: ${(t.speed * 3.6).toFixed(0)} km/h > permitted ${(e.permittedMs * 3.6).toFixed(0)} km/h`);
      }
      e.intervention = true;
    } else if (t.speed < e.permittedMs) e.intervention = false;
  }

  // 5. Fibre ring and CTC indications
  const cuts = sig.fibre.map((f, i) => (f.ok ? -1 : i)).filter((i) => i >= 0);
  sig.stations.forEach((s) => (s.indication = true));
  if (cuts.length >= 2) {
    // stations strictly between the first and last cut are isolated from the CTC at Dar es Salaam
    const lo = Math.min(...cuts), hi = Math.max(...cuts);
    sig.stations.forEach((s, i) => { if (i > lo && i <= hi) s.indication = false; });
  }
}

function isScheduledStop(t: TrainState, corridor: Corridor): boolean {
  const id = t.stops[t.stopIndex];
  return !!id && Math.abs(corridor.stationById(id).chainage - t.chainage) < 50;
}

export function signallingAlarms(sig: SignallingState, trains: TrainState[], now: number, alarms: AlarmManager): void {
  for (const b of sig.blocks) {
    if (b.failed) alarms.assert(now, { id: `${b.id}:fail`, asset: `Block ${b.id}`, department: 'signalling', priority: 'HIGH', text: `Axle-counter disturbance in block ${b.id}: shown occupied, no movement authority` });
    else if (b.sweep) alarms.assert(now, { id: `${b.id}:sweep`, asset: `Block ${b.id}`, department: 'signalling', priority: 'MEDIUM', text: `Block ${b.id} reset, awaiting sweep train at ${SIGNALLING.sweepSpeedKmh.value} km/h on sight` });
  }
  for (const b of sig.bts) if (!b.up) alarms.assert(now, { id: `${b.id}:down`, asset: b.id, department: 'signalling', priority: 'HIGH', text: `GSM-R base station ${b.id} out of service` });
  const cuts = sig.fibre.filter((f) => !f.ok);
  for (const f of cuts) alarms.assert(now, { id: `${f.id}:cut`, asset: f.id, department: 'signalling', priority: cuts.length >= 2 ? 'HIGH' : 'MEDIUM', text: `Fibre ${f.fromStation} - ${f.toStation} cut${cuts.length >= 2 ? '; stations isolated from CTC' : ', ring redundancy lost'}` });
  for (const t of trains) {
    if (t.mode === 'finished') continue;
    if (t.etcs.radio === null) alarms.assert(now, { id: `${t.id}:radio`, asset: t.id, department: 'signalling', priority: 'HIGH', text: `${t.id} lost GSM-R connection to ${t.etcs.rbc}${t.etcs.radioLostS > SIGNALLING.radioTimeoutS.value ? ', ETCS reaction: braking to stop' : ''}` });
    if (t.etcs.heldS > SIGNALLING.heldAlarmS.value) alarms.assert(now, { id: `${t.id}:held`, asset: t.id, department: 'operations', priority: 'MEDIUM', text: `${t.id} held at stop marker ${Math.round(t.etcs.heldS / 60)} min, waiting for a route` });
    if (t.etcs.intervention) alarms.assert(now, { id: `${t.id}:ebi`, asset: t.id, department: 'signalling', priority: 'HIGH', text: `${t.id} ETCS brake intervention` });
  }
}
