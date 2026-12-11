import { EMU8, SUPPLY, SIM } from '../data/params';
import type { ServiceDef } from '../data/timetable';
import type { Corridor, Station } from './corridor';
import { initCars, initPantographs, stepBearings, type CarState, type PantographState } from './mechanical';
import { makeRng } from './rng';
import { MECH } from '../data/consist';

const G = 9.81;

/**
 * Driver pacing against the timetable (ASSUMED): target cruise = required average
 * speed to the next stop x factor + margin, never below minMs. The factor and
 * margin cover acceleration and braking, so the train arrives slightly early.
 */
const PACING = { factor: 1.12, marginMs: 3, minMs: 16 };

export type TrainMode = 'waiting' | 'dwell' | 'running' | 'finished';

/** ETCS onboard modes used here: Full Supervision, On Sight, Staff Responsible, Standby (held). */
export type EtcsMode = 'FS' | 'OS' | 'SR' | 'SB';

/** Onboard ETCS state, written by the signalling model each step (SIMULATED). */
export interface EtcsState {
  radio: string | null; // connected GSM-R base station
  radioLostS: number;
  rbc: string;
  eoa: number | null; // end of authority, chainage; null = no signalling (isolated runs)
  osLimitMs: number | null; // on-sight / staff-responsible speed ceiling
  osFromCh: number | null;
  osToCh: number | null;
  mode: EtcsMode;
  distToEoa: number;
  permittedMs: number;
  heldS: number;
  intervention: boolean;
  srWaitS: number; // time stopped without radio, before staff-responsible movement is authorised
}

export interface TrainState {
  id: string;
  serviceId: string;
  direction: 1 | -1;
  chainage: number; // m
  speed: number; // m/s
  accel: number; // m/s^2
  targetSpeed: number; // m/s
  lineSpeed: number; // m/s
  mode: TrainMode;
  stops: string[]; // station ids, in travel order
  stopIndex: number; // index into stops of the NEXT stop (or the one we are dwelling at)
  dwellUntil: number;
  departureS: number;
  scheduled: number[]; // scheduled arrival seconds per stop ([0] = origin departure)
  scheduledDep: number[]; // scheduled departure seconds per stop (empty for isolated runs)
  publishedStop: boolean[]; // true where the stop's time comes from the published timetable
  kind: ServiceDef['kind'];
  passengers: number;
  massKg: number;
  // electrical
  pantographKV: number;
  energised: boolean;
  inNeutralSection: boolean;
  tractionForceKN: number;
  brakeForceKN: number;
  electricBrakeKN: number;
  powerMW: number; // at pantograph, + draw, - return
  currentA: number;
  energyKWh: number; // drawn
  regenKWh: number; // returned
  distanceM: number;
  // mechanical (simulated, derived from the motion model)
  motorTempC: number;
  doorsOpen: boolean;
  pantographUp: boolean;
  delayS: number;
  // train twin (per car / per bogie), SIMULATED
  cars: CarState[];
  pantographs: PantographState[];
  pantoChangeoverUntil: number;
  // signalling
  etcs: EtcsState;
  held: boolean; // waiting at an end of authority
  // driver / dispatcher commands from the user
  userLimitMs: number | null; // speed limit imposed on this train
  userStop: boolean; // stop on the line now (or stay at the platform) until resumed
}

const kN = 1000;

/** Stops in travel order: origin to destination, every station ('all') or only the timing points ('express'). */
export function stopsFor(service: ServiceDef, corridor: Corridor): string[] {
  const ids = corridor.stations.map((s) => s.id);
  const ordered = service.direction === 1 ? ids : [...ids].reverse();
  const from = ordered.indexOf(service.timing[0].station);
  const to = ordered.indexOf(service.timing[service.timing.length - 1].station);
  const run = ordered.slice(from, to + 1);
  if (service.pattern === 'all') return run;
  const timing = new Set(service.timing.map((p) => p.station));
  return run.filter((id) => timing.has(id));
}

export function createTrain(service: ServiceDef, corridor: Corridor, departureS: number, loadFactor: number, rng: () => number = makeRng(departureS + service.direction)): TrainState {
  const stops = stopsFor(service, corridor);
  const first = corridor.stationById(stops[0]);
  const passengers = Math.round(EMU8.seats.value * loadFactor);
  return {
    id: service.trainSet,
    serviceId: service.id,
    direction: service.direction,
    chainage: first.chainage,
    speed: 0,
    accel: 0,
    targetSpeed: 0,
    lineSpeed: corridor.lineSpeedAt(first.chainage),
    mode: 'waiting',
    stops,
    stopIndex: 0,
    dwellUntil: departureS,
    departureS,
    scheduled: [],
    scheduledDep: [],
    publishedStop: [],
    kind: service.kind,
    passengers,
    massKg: EMU8.emptyMassT.value * 1000 + passengers * EMU8.passengerMassKg.value,
    pantographKV: SUPPLY.noLoadKV.value,
    energised: true,
    inNeutralSection: false,
    tractionForceKN: 0,
    brakeForceKN: 0,
    electricBrakeKN: 0,
    powerMW: EMU8.auxiliaryMW.value,
    currentA: 0,
    energyKWh: 0,
    regenKWh: 0,
    distanceM: 0,
    motorTempC: 35,
    doorsOpen: true,
    pantographUp: true,
    delayS: 0,
    cars: initCars(passengers, rng),
    pantographs: initPantographs(),
    pantoChangeoverUntil: 0,
    etcs: { radio: null, radioLostS: 0, rbc: 'RBC-1', eoa: null, osLimitMs: null, osFromCh: null, osToCh: null, mode: 'FS', distToEoa: 0, permittedMs: 0, heldS: 0, intervention: false, srWaitS: 0 },
    held: false,
    userLimitMs: null,
    userStop: false,
  };
}

/** Davis running resistance, N. */
export function runningResistance(v: number): number {
  return (EMU8.davisA_kN.value + EMU8.davisB_kN_per_ms.value * v + EMU8.davisC_kN_per_ms2.value * v * v) * kN;
}

/** Available tractive effort (N) at speed v and pantograph voltage. */
export function availableTraction(v: number, kv: number, energised: boolean): number {
  if (!energised || kv < SUPPLY.tripKV.value) return 0;
  const fMax = EMU8.maxTractiveEffortKN.value * kN;
  const pMax = EMU8.maxTractionPowerMW.value * 1e6;
  const base = Math.min(fMax, pMax / Math.max(v, 0.1));
  const start = SUPPLY.deratingStartKV.value;
  const min = SUPPLY.minKV.value;
  const derate = kv >= start ? 1 : Math.max(0, (kv - min) / (start - min));
  return base * derate;
}

export function maxElectricBrake(v: number, energised: boolean): number {
  if (!energised) return 0;
  return Math.min(EMU8.maxTractiveEffortKN.value * kN, (EMU8.maxElectricBrakePowerMW.value * 1e6) / Math.max(v, 0.1));
}

function nextStop(t: TrainState, corridor: Corridor): Station | undefined {
  const id = t.stops[t.stopIndex];
  return id ? corridor.stationById(id) : undefined;
}

/** Speed (m/s) from which the train can still brake to `vEnd` within `dist` at the planning rate. */
const brakingCurve = (vEnd: number, dist: number, b: number) => Math.sqrt(Math.max(0, vEnd * vEnd + 2 * b * Math.max(0, dist)));

/**
 * Advance one train by dt. Electrical inputs (pantographKV, energised,
 * inNeutralSection) come from the previous network solve.
 */
export function stepTrain(t: TrainState, corridor: Corridor, now: number, dt: number): void {
  const aux = EMU8.auxiliaryMW.value;
  stepPantographs(t, now);
  stepBearings(t.cars, t.speed, dt);
  if (t.mode === 'finished') {
    t.powerMW = 0;
    t.currentA = 0;
    t.speed = 0;
    t.doorsOpen = true;
    return;
  }
  if (t.mode === 'waiting' || t.mode === 'dwell') {
    t.speed = 0;
    t.accel = 0;
    t.tractionForceKN = 0;
    t.brakeForceKN = 0;
    t.electricBrakeKN = 0;
    t.doorsOpen = true;
    t.powerMW = t.energised && !t.inNeutralSection && t.pantographUp ? aux : 0;
    coolMotor(t, dt);
    // Departure needs a movement authority when signalling is active
    const noAuthority = t.etcs.eoa !== null && (t.etcs.eoa - t.chainage) * t.direction < 50;
    if (now >= t.dwellUntil && !noAuthority && !t.userStop) {
      if (t.mode === 'dwell') t.stopIndex += 1;
      else t.stopIndex = 1;
      t.mode = 'running';
      t.doorsOpen = false;
    }
    accumulate(t, dt);
    return;
  }

  // running
  const stop = nextStop(t, corridor);
  if (!stop) {
    t.mode = 'finished';
    return;
  }
  const dir = t.direction;
  const distToStop = (stop.chainage - t.chainage) * dir;
  const bPlan = EMU8.serviceBrakeMs2.value * 0.85;

  // Target speed: line speed here, restrictions ahead, and the stopping curve.
  t.lineSpeed = corridor.lineSpeedAt(t.chainage);
  let vTarget = Math.min(t.lineSpeed, EMU8.maxSpeedKmh.value / 3.6);
  let aReq = 0; // deceleration needed to meet the most restrictive limit ahead
  for (let d = 100; d <= 4000; d += 100) {
    const ch = t.chainage + dir * d;
    if (ch < 0 || ch > corridor.length) break;
    const vL = corridor.lineSpeedAt(ch);
    vTarget = Math.min(vTarget, brakingCurve(vL, d - 200, bPlan));
    if (t.speed > vL) aReq = Math.max(aReq, (t.speed * t.speed - vL * vL) / (2 * Math.max(1, d - 200)));
  }
  // Timetable pacing: when ahead of time, cruise only as fast as needed to arrive on schedule
  const schedArr = t.scheduled[t.stopIndex];
  if (schedArr !== undefined && distToStop > 2000) {
    const left = schedArr - now;
    const vNeed = left > 60 ? distToStop / left : Infinity;
    vTarget = Math.min(vTarget, Math.max(PACING.minMs, vNeed * PACING.factor + PACING.marginMs));
  }
  vTarget = Math.min(vTarget, brakingCurve(0, distToStop - 0.5, bPlan));
  // User commands: a train speed limit, and stop now (service brake to a stand)
  if (t.userLimitMs !== null) vTarget = Math.min(vTarget, t.userLimitMs);
  if (t.userStop) vTarget = 0;
  // ETCS: end of authority (5 m short) and on-sight areas
  const e = t.etcs;
  // Aim 5 m short of an EoA on open line; exactly at it when it is the next platform stop
  const eoaMargin = e.eoa !== null && Math.abs(e.eoa - stop.chainage) < 1 ? 0 : 5;
  const distToEoa = e.eoa === null ? Infinity : (e.eoa - t.chainage) * dir - eoaMargin;
  if (e.eoa !== null) vTarget = Math.min(vTarget, brakingCurve(0, distToEoa, bPlan));
  if (e.osLimitMs !== null) {
    const inOs = e.osFromCh === null || e.osToCh === null || (t.chainage >= Math.min(e.osFromCh, e.osToCh) - 1 && t.chainage <= Math.max(e.osFromCh, e.osToCh) + 1);
    const dOs = e.osFromCh === null ? 0 : (e.osFromCh - t.chainage) * dir;
    if (inOs || dOs <= 0) vTarget = Math.min(vTarget, e.osLimitMs);
    else {
      vTarget = Math.min(vTarget, brakingCurve(e.osLimitMs, dOs - 100, bPlan));
      if (t.speed > e.osLimitMs) aReq = Math.max(aReq, (t.speed * t.speed - e.osLimitMs ** 2) / (2 * Math.max(1, dOs - 100)));
    }
  }
  t.targetSpeed = vTarget;

  const m = t.massKg;
  const mEff = m * (1 + EMU8.rotatingMassFactor.value);
  const grade = corridor.gradientAt(t.chainage) * dir; // + uphill in direction of travel
  const fGrade = m * G * grade;
  const fRes = runningResistance(t.speed);

  // Proportional speed controller -> desired acceleration
  let aDes = Math.max(-EMU8.serviceBrakeMs2.value, Math.min(EMU8.maxAccelMs2.value, 0.6 * (vTarget - t.speed)));
  // Feed-forward on the stopping curve so the train does not lag it and overshoot
  const stopDist = Math.max(0.05, distToStop - 0.25);
  const aStop = (t.speed * t.speed) / (2 * stopDist);
  const aEoa = (t.speed * t.speed) / (2 * Math.max(0.05, distToEoa - 0.25));
  if (aStop >= bPlan * 0.95 || aEoa >= bPlan * 0.95) aDes = -Math.min(Math.max(aStop, aEoa), EMU8.serviceBrakeMs2.value * 1.2);
  else if (aReq >= bPlan * 0.95) aDes = Math.min(aDes, -Math.min(aReq, EMU8.serviceBrakeMs2.value * 1.2));
  if (t.speed > t.lineSpeed) aDes = Math.min(aDes, -0.3);
  if (t.userStop) aDes = -EMU8.serviceBrakeMs2.value;
  else if (t.userLimitMs !== null && t.speed > t.userLimitMs + 0.3) aDes = Math.min(aDes, -0.4);
  const fReq = mEff * aDes + fRes + fGrade;

  let fTrac = 0;
  let fBrake = 0;
  let fEd = 0;
  const powered = t.energised && !t.inNeutralSection && t.pantographUp;
  if (fReq > 0) {
    fTrac = Math.min(fReq, availableTraction(t.speed, t.pantographKV, powered));
  } else {
    fBrake = -fReq;
    fEd = Math.min(fBrake, maxElectricBrake(t.speed, powered && t.speed > 1.5));
  }

  let a = (fTrac - fBrake - fRes - fGrade) / mEff;
  let v = t.speed + a * dt;
  if (v < 0) {
    v = 0;
    a = -t.speed / dt;
  }
  let ds = ((t.speed + v) / 2) * dt;

  // Platform stop: snap when within reach at very low speed
  if (distToStop - ds <= 1 && v < 0.8) {
    ds = Math.max(0, distToStop);
    v = 0;
  }
  // End of authority: stop at it, and never run past the EoA itself (EBI backstop)
  if (distToEoa - ds <= 0.5 && v < 0.8) {
    ds = Math.min(ds, Math.max(0, distToEoa));
    v = 0;
  } else if (ds > distToEoa + 5) {
    ds = Math.max(0, distToEoa + 5);
    v = 0;
  }
  t.chainage += dir * ds;
  t.distanceM += ds;
  t.speed = v;
  t.accel = a;
  t.tractionForceKN = fTrac / kN;
  t.brakeForceKN = fBrake / kN;
  t.electricBrakeKN = fEd / kN;

  // Electrical power at pantograph
  const pWheel = fTrac * t.speed;
  const pRegen = fEd * t.speed * EMU8.regenEfficiency.value;
  t.powerMW = powered ? (pWheel / EMU8.tractionEfficiency.value - pRegen) / 1e6 + aux : 0;

  // Motor temperature (first-order, SIMULATED indicator only)
  const load = fTrac / (EMU8.maxTractiveEffortKN.value * kN);
  t.motorTempC += ((35 + 85 * load - t.motorTempC) / 600) * dt;

  accumulate(t, dt);

  // Arrival
  if ((stop.chainage - t.chainage) * dir <= 1 && t.speed === 0) {
    t.chainage = stop.chainage;
    const sched = t.scheduled[t.stopIndex];
    if (sched !== undefined) t.delayS = Math.round(now - sched);
    if (t.stopIndex >= t.stops.length - 1) {
      t.mode = 'finished';
      t.doorsOpen = true;
    } else {
      t.mode = 'dwell';
      const dwell = stop.major ? SIM.dwellMajorS : SIM.dwellMinorS;
      // Never depart before the timetable; a late train takes the minimum dwell
      const schedDep = t.scheduledDep[t.stopIndex] ?? (sched ?? now) + dwell;
      t.dwellUntil = Math.max(now + Math.min(dwell, SIM.dwellMinorS), schedDep);
    }
  }
}

/** Pantograph management: a faulty raised pantograph drops; after a changeover delay the other one rises. */
function stepPantographs(t: TrainState, now: number) {
  if (t.mode === 'finished') {
    for (const p of t.pantographs) p.raised = false;
  } else {
    const faultyUp = t.pantographs.find((p) => p.raised && p.faulty);
    if (faultyUp) {
      faultyUp.raised = false;
      t.pantoChangeoverUntil = now + MECH.pantoChangeoverS.value;
    }
    if (!t.pantographs.some((p) => p.raised) && now >= t.pantoChangeoverUntil) {
      const ok = t.pantographs.find((p) => !p.faulty);
      if (ok) ok.raised = true;
    }
  }
  t.pantographUp = t.pantographs.some((p) => p.raised);
}

function coolMotor(t: TrainState, dt: number) {
  t.motorTempC += ((35 - t.motorTempC) / 900) * dt;
}

function accumulate(t: TrainState, dt: number) {
  const kwh = (t.powerMW * 1000 * dt) / 3600;
  if (kwh >= 0) t.energyKWh += kwh;
  else t.regenKWh += -kwh;
}
