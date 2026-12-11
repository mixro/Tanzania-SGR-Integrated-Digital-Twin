import { PUBLISHED_ENERGY, SIM, SUPPLY } from '../data/params';
import { MECH } from '../data/consist';
import { SERVICES, hhmmToS, type ServiceDef } from '../data/timetable';
import { AlarmManager, type Alarm, type SimEvent } from './alarms';
import { Corridor } from './corridor';
import { createNetwork, solveNetwork, tpsImpedance, type NetworkState } from './network';
import { makeRng } from './rng';
import { createSignalling, signallingAlarms, updateSignalling, type SignallingState } from './signalling';
import { createTrain, stepTrain, stopsFor, type TrainState } from './train';
import type { LngLat } from './types';

export type ScenarioId = 'normal' | 'tps-outage' | 'feeder-trip' | 'low-grid' | 'axle-counter' | 'gsmr-outage' | 'fibre-cut';

export const SCENARIOS: { id: ScenarioId; name: string; description: string }[] = [
  { id: 'normal', name: 'Normal operation', description: 'All TPS available, nominal grid voltage.' },
  { id: 'tps-outage', name: 'TPS-3 outage, extended feeding', description: 'TPS-3 is out; TPS-2 and TPS-4 feed its section across bypassed neutral sections.' },
  { id: 'feeder-trip', name: 'TPS-2 feeder B trip', description: 'Feeder breaker TPS-2B trips; its section is de-energised and trains there coast.' },
  { id: 'low-grid', name: 'Low grid voltage', description: 'Grid supply at 90%: lower catenary voltage everywhere.' },
  { id: 'axle-counter', name: 'Axle-counter failure', description: 'An axle-counter section between Ruvu and Ngerengere shows occupied. No movement authority into it until it is reset and swept.' },
  { id: 'gsmr-outage', name: 'GSM-R radio gap', description: 'Two adjacent GSM-R base stations near Kidete are down. Trains lose the RBC connection, stop, and proceed in Staff Responsible.' },
  { id: 'fibre-cut', name: 'Double fibre cut', description: 'The fibre ring is cut either side of Kilosa and Kidete: those stations lose their indications at the CTC.' },
];

export const SIGNALLING_SCENARIOS: ScenarioId[] = ['axle-counter', 'gsmr-outage', 'fibre-cut'];

export type Command =
  | { type: 'scenario'; id: ScenarioId }
  | { type: 'ack'; alarmId: string }
  | { type: 'breaker'; feederId: string; closed: boolean }
  | { type: 'tps'; tpsId: string; available: boolean }
  | { type: 'fault'; trainId: string; kind: 'hot-axle'; car: number; bogie: 0 | 1 }
  | { type: 'fault'; trainId: string; kind: 'pantograph'; car: number }
  | { type: 'clear-faults'; trainId: string }
  | { type: 'block'; blockId: string; action: 'fail' | 'reset' }
  | { type: 'bts'; btsId: string; up: boolean }
  | { type: 'fibre'; linkId: string; ok: boolean }
  | { type: 'hold'; trainId: string; held: boolean }
  /** Timetable services switched off by the user: they are not started, and a train already out is withdrawn. */
  | { type: 'services'; disabled: string[] }
  /** Speed limit for one train (null removes it). */
  | { type: 'speed-limit'; trainId: string; kmh: number | null }
  /** Stop a train where it is (or keep it at its platform) / let it continue. */
  | { type: 'stop'; trainId: string; stop: boolean }
  /** Start a timetable service now, outside its timetabled departure. */
  | { type: 'dispatch'; serviceId: string };

export interface TrainView extends TrainState {
  lngLat: LngLat;
  bearing: number; // direction of travel
  nextStation?: string;
  etaS?: number;
  progress: number; // 0..1
}

export interface Snapshot {
  t: number; // sim seconds since midnight (day 0)
  scenario: ScenarioId;
  corridorLengthM: number;
  trains: TrainView[];
  network: NetworkState;
  alarms: Alarm[];
  events: SimEvent[];
  signalling: SignallingState;
  disabledServices: string[];
  totals: {
    tractionImportKWh: number;
    exportKWh: number;
    trainEnergyKWh: number;
    trainRegenKWh: number;
    lossesKWh: number;
    co2Kg: number;
    netLoadMW: number;
    minPantographKV: number | null;
  };
  voltageProfile: { chainage: number; kv: number }[];
}

const fmtHMs = (t: number) => `${String(Math.floor((t % 86400) / 3600)).padStart(2, '0')}:${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}`;

export class Simulation {
  readonly corridor = new Corridor();
  network: NetworkState;
  signalling: SignallingState;
  trains: TrainState[] = [];
  alarms = new AlarmManager();
  t: number;
  scenario: ScenarioId = 'normal';
  private rng: () => number;
  private started = new Set<string>();
  /** Service ids the user has taken out of operation. */
  disabled = new Set<string>();
  private plans = new Map<string, number[]>();
  private retiredEnergyKWh = 0;
  private retiredRegenKWh = 0;

  constructor(seed = SIM.seed, startS = SIM.startTimeS) {
    this.rng = makeRng(seed);
    this.t = startS;
    this.network = createNetwork(this.corridor);
    this.signalling = createSignalling(this.corridor);
    this.alarms.log(this.t, 'system', `Simulation started, seed ${seed}. All values are SIMULATED.`);
  }

  /** Planned arrival offsets (s) from departure for a stopping pattern: an isolated reference run, plus 4% recovery time. */
  plannedOffsets(service: ServiceDef): number[] {
    const key = stopsFor(service, this.corridor).join('-');
    const cached = this.plans.get(key);
    if (cached) return cached;
    const t = createTrain(service, this.corridor, 0, 0.75);
    const offsets = [0];
    let now = 0;
    let lastMode = t.mode;
    while (t.mode !== 'finished' && now < 8 * 3600) {
      stepTrain(t, this.corridor, now, SIM.stepS);
      now += SIM.stepS;
      const mode: string = t.mode;
      if (lastMode === 'running' && (mode === 'dwell' || mode === 'finished')) offsets.push(Math.round(now * 1.04));
      lastMode = t.mode;
    }
    this.plans.set(key, offsets);
    return offsets;
  }

  /**
   * Scheduled arrival and departure (absolute s) at every stop of a service. Times at
   * published timing points are used as given; times at the stops in between are
   * spread in proportion to the reference run (DERIVED).
   */
  schedule(service: ServiceDef, dayStart = 0): { arr: number[]; dep: number[]; published: boolean[] } {
    const stops = stopsFor(service, this.corridor);
    const ref = this.plannedOffsets(service);
    const n = stops.length;
    const dwellAt = (i: number) => (this.corridor.stationById(stops[i]).major ? SIM.dwellMajorS : SIM.dwellMinorS);
    const arr: number[] = new Array(n).fill(NaN);
    const dep: number[] = new Array(n).fill(NaN);
    const published = stops.map((id) => service.timing.some((p) => p.station === id && !p.derived));
    const anchors: number[] = [];
    stops.forEach((id, i) => {
      const p = service.timing.find((x) => x.station === id);
      if (!p) return;
      anchors.push(i);
      if (i === 0) {
        arr[0] = dep[0] = dayStart + hhmmToS(p.dep ?? p.arr!);
        return;
      }
      arr[i] = dayStart + hhmmToS(p.arr ?? p.dep!);
      dep[i] = p.dep && p.arr ? dayStart + hhmmToS(p.dep) : arr[i] + dwellAt(i);
    });
    for (let k = 0; k < anchors.length - 1; k++) {
      const a = anchors[k];
      const b = anchors[k + 1];
      const refA = ref[a] + (a > 0 ? dwellAt(a) : 0);
      const span = Math.max(1, ref[b] - refA);
      for (let i = a + 1; i < b; i++) {
        arr[i] = Math.round(dep[a] + ((ref[i] - refA) / span) * (arr[b] - dep[a]));
        dep[i] = arr[i] + dwellAt(i);
      }
    }
    dep[n - 1] = arr[n - 1];
    return { arr, dep, published };
  }

  private spawnTrains() {
    const day = Math.floor(this.t / 86400);
    for (const s of SERVICES) {
      if (this.disabled.has(s.id)) continue;
      const dep = day * 86400 + hhmmToS(s.departure);
      const key = `${s.id}:${day}`;
      if (this.started.has(key) || this.t < dep - 600 || this.t > dep + 60) continue;
      if (this.trains.some((t) => t.id === s.trainSet)) continue;
      this.started.add(key);
      this.launch(s, dep, 0);
    }
  }

  /** Put a service's train on the line, departing at `dep`, with its whole timetable shifted by `shift` seconds. */
  private launch(s: ServiceDef, dep: number, shift: number) {
    const day = Math.floor((dep - shift) / 86400);
    const train = createTrain(s, this.corridor, dep, 0.55 + 0.4 * this.rng(), this.rng);
    const plan = this.schedule(s, day * 86400);
    train.scheduled = plan.arr.map((x) => x + shift);
    train.scheduledDep = plan.dep.map((x) => x + shift);
    train.publishedStop = shift === 0 ? plan.published : plan.published.map(() => false);
    this.trains.push(train);
    this.alarms.log(this.t, 'operations', `${train.id} (${s.id}) ready at ${this.corridor.stationById(train.stops[0]).name}, ${train.passengers} passengers${shift !== 0 ? `, special run departing ${fmtHMs(dep)}` : ''}`);
    return train;
  }

  /**
   * Start a service now, outside its timetable: the train departs in `inS` seconds and keeps the
   * published running times, shifted to the new departure. Not possible while its train set is out.
   */
  dispatch(serviceId: string, inS = 60): boolean {
    const s = SERVICES.find((x) => x.id === serviceId);
    if (!s) return false;
    const out = this.trains.find((t) => t.id === s.trainSet);
    if (out && out.mode !== 'finished') return false;
    if (out) {
      this.retiredEnergyKWh += out.energyKWh;
      this.retiredRegenKWh += out.regenKWh;
      this.trains = this.trains.filter((t) => t !== out);
    }
    const dep = Math.ceil((this.t + inS) / 60) * 60;
    const nominal = Math.floor(this.t / 86400) * 86400 + hhmmToS(s.departure);
    this.launch(s, dep, dep - nominal);
    return true;
  }

  step(dt = SIM.stepS) {
    this.spawnTrains();
    updateSignalling(this.signalling, this.corridor, this.trains, this.t, dt, this.alarms);
    for (const t of this.trains) {
      const before = t.mode;
      const beforeStop = t.stopIndex;
      stepTrain(t, this.corridor, this.t, dt);
      if (before !== 'running' && t.mode === 'running') {
        const st = this.corridor.stationById(t.stops[beforeStop]);
        this.alarms.log(this.t, 'operations', `${t.id} departed ${st.name}`);
      }
      if (before === 'running' && (t.mode === 'dwell' || t.mode === 'finished')) {
        const st = this.corridor.stationById(t.stops[t.stopIndex]);
        const late = t.delayS > 60 ? `, ${Math.round(t.delayS / 60)} min late` : '';
        this.alarms.log(this.t, 'operations', `${t.id} arrived ${st.name}${late}`);
      }
    }
    solveNetwork(this.network, this.trains, dt);
    this.evaluateAlarms();
    this.trains = this.trains.filter((t) => {
      const retire = t.mode === 'finished' && this.t - (t.scheduled[t.scheduled.length - 1] ?? this.t) > 900;
      if (retire) {
        this.retiredEnergyKWh += t.energyKWh;
        this.retiredRegenKWh += t.regenKWh;
      }
      return !retire;
    });
    this.t += dt;
  }

  run(seconds: number) {
    const n = Math.round(seconds / SIM.stepS);
    for (let i = 0; i < n; i++) this.step();
  }

  private evaluateAlarms() {
    const a = this.alarms;
    const now = this.t;
    a.begin();
    for (const tps of this.network.tps) {
      if (!tps.available) a.assert(now, { id: `${tps.id}:out`, asset: tps.id, department: 'electrical', priority: 'HIGH', text: `${tps.id} out of service${this.network.extendedFeeding ? ', extended feeding from neighbours' : ''}` });
      if (tps.loading >= SUPPLY.loadingHigh.value) a.assert(now, { id: `${tps.id}:load-high`, asset: tps.id, department: 'electrical', priority: 'HIGH', text: `${tps.id} transformer overload ${(tps.loading * 100).toFixed(0)}%` });
      else if (tps.loading >= SUPPLY.loadingWarn.value) a.assert(now, { id: `${tps.id}:load-warn`, asset: tps.id, department: 'electrical', priority: 'MEDIUM', text: `${tps.id} transformer loading ${(tps.loading * 100).toFixed(0)}%` });
      for (const f of [tps.feeders.A, tps.feeders.B]) if (!f.closed) a.assert(now, { id: `${f.id}:open`, asset: f.id, department: 'electrical', priority: 'HIGH', text: `Feeder breaker ${f.id} open, section de-energised` });
    }
    if (this.network.gridFactor < 0.95) a.assert(now, { id: 'GRID:undervoltage', asset: 'TANESCO 220 kV', department: 'electrical', priority: 'MEDIUM', text: `Grid supply voltage ${(this.network.gridFactor * 100).toFixed(0)}% of nominal` });
    for (const t of this.trains) {
      if (t.mode === 'finished') continue;
      if (!t.energised) a.assert(now, { id: `${t.id}:no-supply`, asset: t.id, department: 'operations', priority: 'HIGH', text: `${t.id} has no traction supply` });
      else if (!t.inNeutralSection && t.pantographKV < SUPPLY.undervoltageAlarmKV.value && t.powerMW > 0.5) a.assert(now, { id: `${t.id}:uv`, asset: t.id, department: 'electrical', priority: 'MEDIUM', text: `${t.id} pantograph voltage ${t.pantographKV.toFixed(1)} kV` });
      for (const car of t.cars) for (const b of [0, 1] as const) {
        const temp = car.bearingC[b];
        if (temp >= MECH.bearingAlarmC.value) a.assert(now, { id: `${t.id}:c${car.index}b${b}:hot`, asset: `${t.id} car ${car.index} bogie ${b + 1}`, department: 'mechanical', priority: 'HIGH', text: `${t.id} hot axle box, car ${car.index} bogie ${b + 1}: ${temp.toFixed(0)} °C` });
        else if (temp >= MECH.bearingWarnC.value) a.assert(now, { id: `${t.id}:c${car.index}b${b}:warm`, asset: `${t.id} car ${car.index} bogie ${b + 1}`, department: 'mechanical', priority: 'MEDIUM', text: `${t.id} axle-box temperature rising, car ${car.index} bogie ${b + 1}: ${temp.toFixed(0)} °C` });
      }
      for (const p of t.pantographs) if (p.faulty) a.assert(now, { id: `${t.id}:panto${p.car}`, asset: `${t.id} car ${p.car} pantograph`, department: 'mechanical', priority: 'MEDIUM', text: `${t.id} pantograph fault on car ${p.car}${t.pantographUp ? ', changed over' : ', changeover in progress'}` });
      if (t.motorTempC > 110) a.assert(now, { id: `${t.id}:motor-temp`, asset: t.id, department: 'mechanical', priority: 'MEDIUM', text: `${t.id} traction motor temperature ${t.motorTempC.toFixed(0)} °C` });
    }
    signallingAlarms(this.signalling, this.trains, now, a);
    a.end(now);
  }

  command(c: Command) {
    if (c.type === 'services') this.setDisabled(c.disabled);
    if (c.type === 'dispatch' && !this.dispatch(c.serviceId)) this.alarms.log(this.t, 'operations', `Cannot start ${c.serviceId} now: its train is already out`);
    if (c.type === 'speed-limit' || c.type === 'stop') {
      const t = this.trains.find((x) => x.id === c.trainId);
      if (!t || t.mode === 'finished') return;
      if (c.type === 'speed-limit') {
        t.userLimitMs = c.kmh === null ? null : Math.max(5, c.kmh) / 3.6;
        this.alarms.log(this.t, 'operations', c.kmh === null ? `Speed limit on ${t.id} removed by user` : `${t.id} limited to ${c.kmh} km/h by user`);
      } else {
        t.userStop = c.stop;
        this.alarms.log(this.t, 'operations', c.stop ? `${t.id} ordered to stop by user` : `${t.id} allowed to continue by user`);
      }
    }
    if (c.type === 'scenario') this.applyScenario(c.id);
    if (c.type === 'ack') this.alarms.acknowledge(c.alarmId, this.t);
    if (c.type === 'breaker') {
      for (const tps of this.network.tps) for (const f of [tps.feeders.A, tps.feeders.B]) if (f.id === c.feederId) f.closed = c.closed;
      this.alarms.log(this.t, 'electrical', `Breaker ${c.feederId} ${c.closed ? 'closed' : 'opened'} by user`);
    }
    if (c.type === 'fault') {
      const t = this.trains.find((x) => x.id === c.trainId);
      if (!t) return;
      if (c.kind === 'hot-axle') {
        const car = t.cars.find((x) => x.index === c.car);
        if (car) car.hotAxle[c.bogie] = true;
        this.alarms.log(this.t, 'mechanical', `Fault injected: ${t.id} car ${c.car} bogie ${c.bogie + 1} axle-box bearing defect`);
      } else {
        const p = t.pantographs.find((x) => x.car === c.car);
        if (p) p.faulty = true;
        this.alarms.log(this.t, 'mechanical', `Fault injected: ${t.id} pantograph on car ${c.car}`);
      }
    }
    if (c.type === 'clear-faults') {
      const t = this.trains.find((x) => x.id === c.trainId);
      if (!t) return;
      for (const car of t.cars) car.hotAxle = [false, false];
      for (const p of t.pantographs) p.faulty = false;
      this.alarms.log(this.t, 'mechanical', `Faults cleared on ${t.id}`);
    }
    const sig = this.signalling;
    if (c.type === 'block') {
      const b = sig.blocks.find((x) => x.id === c.blockId);
      if (!b) return;
      if (c.action === 'fail') {
        b.failed = true;
        b.sweep = false;
        this.alarms.log(this.t, 'signalling', `Axle-counter disturbance in block ${b.id}`);
      } else if (b.failed) {
        b.failed = false;
        b.sweep = true;
        b.sweepEntered = null;
        this.alarms.log(this.t, 'signalling', `Block ${b.id} reset by the dispatcher; next train sweeps it on sight`);
      }
    }
    if (c.type === 'bts') {
      const b = sig.bts.find((x) => x.id === c.btsId);
      if (b) b.up = c.up;
      this.alarms.log(this.t, 'signalling', `${c.btsId} ${c.up ? 'restored' : 'out of service'}`);
    }
    if (c.type === 'fibre') {
      const f = sig.fibre.find((x) => x.id === c.linkId);
      if (f) f.ok = c.ok;
      this.alarms.log(this.t, 'signalling', `Fibre ${c.linkId} ${c.ok ? 'repaired' : 'cut'}`);
    }
    if (c.type === 'hold') {
      sig.holds = sig.holds.filter((id) => id !== c.trainId);
      if (c.held) sig.holds.push(c.trainId);
      this.alarms.log(this.t, 'operations', `${c.trainId} ${c.held ? 'held' : 'released'} by the dispatcher`);
    }
    if (c.type === 'tps') {
      const tps = this.network.tps.find((x) => x.id === c.tpsId);
      if (tps) tps.available = c.available;
      this.alarms.log(this.t, 'electrical', `${c.tpsId} set ${c.available ? 'available' : 'out of service'} by user`);
    }
  }

  private setDisabled(ids: string[]) {
    const known = new Set(SERVICES.map((s) => s.id));
    const next = new Set(ids.filter((id) => known.has(id)));
    for (const id of next) if (!this.disabled.has(id)) this.alarms.log(this.t, 'operations', `Service ${id} taken out of operation by user`);
    for (const id of this.disabled) if (!next.has(id)) this.alarms.log(this.t, 'operations', `Service ${id} returned to operation by user`);
    this.disabled = next;
    this.trains = this.trains.filter((t) => {
      if (!next.has(t.serviceId)) return true;
      this.retiredEnergyKWh += t.energyKWh;
      this.retiredRegenKWh += t.regenKWh;
      this.signalling.holds = this.signalling.holds.filter((id) => id !== t.id);
      if (t.mode !== 'finished') this.alarms.log(this.t, 'operations', `${t.id} (${t.serviceId}) withdrawn at ${(t.chainage / 1000).toFixed(1)} km`);
      return false;
    });
  }

  applyScenario(id: ScenarioId) {
    this.scenario = id;
    const n = this.network;
    n.gridFactor = 1;
    n.extendedFeeding = true;
    for (const t of n.tps) {
      t.available = true;
      t.feeders.A.closed = true;
      t.feeders.B.closed = true;
    }
    if (id === 'tps-outage') n.tps[2].available = false;
    if (id === 'feeder-trip') n.tps[1].feeders.B.closed = false;
    if (id === 'low-grid') n.gridFactor = 0.9;
    const sig = this.signalling;
    for (const b of sig.blocks) {
      b.failed = false;
      b.sweep = false;
      b.sweepEntered = null;
    }
    for (const b of sig.bts) b.up = true;
    for (const f of sig.fibre) f.ok = true;
    const st = (sid: string) => this.corridor.stationById(sid).chainage;
    if (id === 'axle-counter') {
      const mid = (st('RUV') + st('NGE')) / 2;
      const b = sig.blocks.find((x) => x.fromCh <= mid && x.toCh > mid);
      if (b) b.failed = true;
    }
    if (id === 'gsmr-outage') {
      const near = sig.bts.map((b, i) => ({ i, d: Math.abs(b.chainage - (st('KID') + 6000)) })).sort((a, b) => a.d - b.d)[0].i;
      sig.bts[near].up = false;
      sig.bts[near + 1].up = false;
    }
    if (id === 'fibre-cut') {
      const k = this.corridor.stations.findIndex((x) => x.id === 'KIL');
      sig.fibre[k - 1].ok = false;
      sig.fibre[k + 1].ok = false;
    }
    this.alarms.log(this.t, 'system', `Scenario loaded: ${SCENARIOS.find((s) => s.id === id)?.name}`);
  }

  snapshot(): Snapshot {
    const c = this.corridor;
    const trains: TrainView[] = this.trains.map((t) => {
      const p = c.ref.pointAt(t.chainage);
      const next = t.stops[t.mode === 'running' ? t.stopIndex : Math.min(t.stopIndex + (t.mode === 'dwell' ? 1 : t.mode === 'waiting' ? 1 : 0), t.stops.length - 1)];
      const nextIdx = t.stops.indexOf(next);
      const first = c.stationById(t.stops[0]).chainage;
      const last = c.stationById(t.stops[t.stops.length - 1]).chainage;
      return {
        ...t,
        scheduled: [...t.scheduled],
        scheduledDep: [...t.scheduledDep],
        publishedStop: [...t.publishedStop],
        stops: [...t.stops],
        lngLat: p.lngLat,
        bearing: t.direction === 1 ? p.bearing : (p.bearing + 180) % 360,
        nextStation: t.mode === 'finished' ? undefined : c.stationById(next).name,
        etaS: t.mode === 'finished' ? undefined : (t.scheduled[nextIdx] ?? undefined) !== undefined ? t.scheduled[nextIdx] + Math.max(0, t.delayS) : undefined,
        progress: Math.min(1, Math.max(0, Math.abs(t.chainage - first) / Math.abs(last - first))),
      };
    });

    const imp = n(this.network.tps.reduce((s, t) => s + t.importKWh, 0));
    const exp = n(this.network.tps.reduce((s, t) => s + t.exportKWh, 0));
    const active = this.trains.filter((t) => t.mode !== 'finished' && t.energised && !t.inNeutralSection);
    const voltageProfile: Snapshot['voltageProfile'] = [];
    const net = this.network;
    // Profile: sample at TPS, neutral sections, and trains (positions where voltage is solved)
    for (const tps of net.tps) voltageProfile.push({ chainage: tps.chainage, kv: tps.available ? (SUPPLY.noLoadKV.value * 1000 * net.gridFactor - tpsImpedance() * tps.currentA) / 1000 : 0 });
    for (const t of active) voltageProfile.push({ chainage: t.chainage, kv: t.pantographKV });
    voltageProfile.sort((a, b) => a.chainage - b.chainage);

    return {
      t: this.t,
      scenario: this.scenario,
      corridorLengthM: c.length,
      trains,
      network: structuredClone(this.network),
      alarms: [...this.alarms.alarms.values()].map((a) => ({ ...a })),
      events: this.alarms.events.slice(-80),
      signalling: structuredClone(this.signalling),
      disabledServices: [...this.disabled],
      totals: {
        tractionImportKWh: imp,
        exportKWh: exp,
        trainEnergyKWh: this.retiredEnergyKWh + this.trains.reduce((s, t) => s + t.energyKWh, 0),
        trainRegenKWh: this.retiredRegenKWh + this.trains.reduce((s, t) => s + t.regenKWh, 0),
        lossesKWh: this.network.lossesKWh,
        co2Kg: (imp - exp) * PUBLISHED_ENERGY.gridFactorKgPerKWh.value,
        netLoadMW: this.network.tps.reduce((s, t) => s + t.powerMW, 0),
        minPantographKV: active.length ? Math.min(...active.map((t) => t.pantographKV)) : null,
      },
      voltageProfile,
    };
  }
}

const n = (x: number) => (Number.isFinite(x) ? x : 0);
