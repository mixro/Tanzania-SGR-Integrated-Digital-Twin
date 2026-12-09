import { EMU8, SUPPLY } from '../data/params';
import type { Corridor } from './corridor';
import type { TrainState } from './train';

/**
 * 2x25 kV autotransformer-fed traction network, release 1 model.
 *
 * Each TPS feeds two radial feeders (A towards Dar es Salaam, B towards
 * Dodoma) up to the neutral sections half way to the neighbouring TPS. The
 * AT system is represented by an equivalent loop impedance per km, which is
 * adequate for voltage profile and transformer loading. A full nodal
 * (catenary / feeder / rail) solve can replace solveFeeder later without
 * changing callers.
 */

export type FeederSide = 'A' | 'B';

export interface Feeder {
  id: string;
  side: FeederSide;
  closed: boolean; // circuit breaker state
  from: number; // chainage range covered
  to: number;
}

export interface Tps {
  id: string;
  name: string;
  chainage: number;
  available: boolean;
  feeders: { A: Feeder; B: Feeder };
  // solved values
  currentA: number;
  powerMW: number;
  apparentMVA: number;
  loading: number;
  importKWh: number;
  exportKWh: number;
}

export interface NeutralSection {
  id: string;
  chainage: number;
  /** Bypass closed = extended feeding across this neutral section. */
  bypassClosed: boolean;
}

export interface AtSite {
  id: string;
  chainage: number;
}

export interface NetworkState {
  gridFactor: number; // 1 = nominal grid voltage
  extendedFeeding: boolean;
  tps: Tps[];
  neutral: NeutralSection[];
  ats: AtSite[];
  lossesKW: number;
  lossesKWh: number;
}

export function createNetwork(corridor: Corridor): NetworkState {
  const L = corridor.length;
  const positions = SUPPLY.tpsPositions.value.map((f) => f * L);
  const nsCh = positions.slice(0, -1).map((c, i) => (c + positions[i + 1]) / 2);
  const tps: Tps[] = positions.map((ch, i) => {
    const from = i === 0 ? 0 : nsCh[i - 1];
    const to = i === positions.length - 1 ? L : nsCh[i];
    const id = `TPS-${i + 1}`;
    return {
      id,
      name: id,
      chainage: ch,
      available: true,
      feeders: {
        A: { id: `${id}A`, side: 'A', closed: true, from, to: ch },
        B: { id: `${id}B`, side: 'B', closed: true, from: ch, to },
      },
      currentA: 0, powerMW: 0, apparentMVA: 0, loading: 0, importKWh: 0, exportKWh: 0,
    };
  });
  const neutral = nsCh.map((ch, i) => ({ id: `NS-${i + 1}`, chainage: ch, bypassClosed: false }));
  const ats: AtSite[] = [];
  const spacing = SUPPLY.atSpacingKm.value * 1000;
  let n = 1;
  for (let ch = spacing; ch < L; ch += spacing) {
    if (positions.some((p) => Math.abs(p - ch) < spacing / 3) || nsCh.some((p) => Math.abs(p - ch) < 1000)) continue;
    ats.push({ id: `AT-${n++}`, chainage: ch });
  }
  return { gridFactor: 1, extendedFeeding: true, tps, neutral, ats, lossesKW: 0, lossesKWh: 0 };
}

export interface FeedPoint {
  tps: Tps;
  feeder: Feeder;
  distance: number; // m from source TPS
}

/** Which TPS and feeder supply a given chainage now, or null if de-energised. */
export function feedAt(net: NetworkState, ch: number): FeedPoint | null {
  const idx = net.tps.findIndex((t) => ch >= t.feeders.A.from && ch <= t.feeders.B.to);
  if (idx < 0) return null;
  const home = net.tps[idx];
  const side: FeederSide = ch < home.chainage ? 'A' : 'B';
  const feeder = home.feeders[side];
  if (home.available) {
    return feeder.closed ? { tps: home, feeder, distance: Math.abs(ch - home.chainage) } : null;
  }
  // Home TPS out: extended feeding from the neighbour across the neutral section.
  if (!net.extendedFeeding) return null;
  const nIdx = side === 'A' ? idx - 1 : idx + 1;
  const nb = net.tps[nIdx];
  if (!nb || !nb.available) return null;
  const nbFeeder = side === 'A' ? nb.feeders.B : nb.feeders.A;
  if (!nbFeeder.closed) return null;
  return { tps: nb, feeder: nbFeeder, distance: Math.abs(ch - nb.chainage) };
}

export function inNeutralSection(net: NetworkState, ch: number): boolean {
  const half = SUPPLY.neutralSectionM.value / 2;
  return net.neutral.some((ns) => Math.abs(ch - ns.chainage) <= half && !ns.bypassClosed);
}

/** TPS transformer source impedance, ohm (referred to 27.5 kV). */
export const tpsImpedance = () =>
  ((SUPPLY.transformerImpedancePct.value / 100) * (SUPPLY.noLoadKV.value * 1000) ** 2) / (SUPPLY.transformerMVA.value * 1e6);

/** Solve voltages at every train and loading at every TPS for the current train powers. */
export function solveNetwork(net: NetworkState, trains: TrainState[], dt: number): void {
  const pf = EMU8.powerFactor.value;
  const u0 = SUPPLY.noLoadKV.value * 1000 * net.gridFactor;
  const zTps = tpsImpedance();
  const zKm = SUPPLY.loopImpedanceOhmPerKm.value;

  // Mark neutral sections in use as bypassed when extended feeding is active across them
  for (const ns of net.neutral) ns.bypassClosed = false;
  if (net.extendedFeeding) {
    net.tps.forEach((t, i) => {
      if (!t.available) {
        if (net.neutral[i - 1]) net.neutral[i - 1].bypassClosed = true;
        if (net.neutral[i]) net.neutral[i].bypassClosed = true;
      }
    });
  }

  type Load = { t: TrainState; x: number; p: number; i: number; u: number };
  const byTps = new Map<string, { A: Load[]; B: Load[]; tps: Tps }>();
  for (const tps of net.tps) byTps.set(tps.id, { A: [], B: [], tps });

  for (const t of trains) {
    t.inNeutralSection = inNeutralSection(net, t.chainage);
    const feed = t.mode === 'finished' ? null : feedAt(net, t.chainage);
    t.energised = !!feed;
    if (!feed || t.inNeutralSection) {
      t.pantographKV = feed ? u0 / 1000 : 0;
      t.currentA = 0;
      continue;
    }
    const group = byTps.get(feed.tps.id)!;
    group[feed.feeder.side].push({ t, x: feed.distance, p: t.powerMW * 1e6, i: 0, u: u0 });
  }

  let lossesW = 0;
  for (const { A, B, tps } of byTps.values()) {
    const loads = [...A, ...B];
    for (const l of loads) l.u = u0;
    for (let iter = 0; iter < 5; iter++) {
      for (const l of loads) l.i = l.p / (Math.max(l.u, 1000) * pf);
      const iTot = loads.reduce((s, l) => s + l.i, 0);
      for (const side of [A, B]) {
        for (const l of side) {
          let drop = zTps * iTot;
          for (const o of side) drop += zKm * (Math.min(l.x, o.x) / 1000) * o.i;
          l.u = Math.min(u0 * 1.05, Math.max(0, u0 - drop));
        }
      }
    }
    const iTot = loads.reduce((s, l) => s + l.i, 0);
    const pTps = (u0 * iTot * pf) / 1e6;
    const pTrains = loads.reduce((s, l) => s + l.p, 0) / 1e6;
    tps.currentA = iTot;
    tps.powerMW = tps.available ? pTps : 0;
    tps.apparentMVA = Math.abs(u0 * iTot) / 1e6;
    tps.loading = tps.apparentMVA / SUPPLY.transformerMVA.value;
    const kwh = (pTps * 1000 * dt) / 3600;
    if (kwh >= 0) tps.importKWh += kwh;
    else tps.exportKWh += -kwh;
    lossesW += (pTps - pTrains) * 1e6;
    for (const l of loads) {
      l.t.pantographKV = l.u / 1000;
      l.t.currentA = l.i;
    }
  }
  for (const t of net.tps) if (!t.available) Object.assign(t, { currentA: 0, powerMW: 0, apparentMVA: 0, loading: 0 });
  net.lossesKW = lossesW / 1000;
  net.lossesKWh += (net.lossesKW * dt) / 3600;
}
