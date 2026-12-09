import { describe, expect, test } from 'vitest';
import { Corridor } from '../src/engine/corridor';
import { createNetwork, solveNetwork } from '../src/engine/network';
import { Simulation } from '../src/engine/sim';
import { createTrain, stepTrain } from '../src/engine/train';
import { SERVICES } from '../src/data/timetable';
import { EMU8, SUPPLY } from '../src/data/params';
import { STATIONS } from '../src/data/corridor';
import { SOURCES } from '../src/data/sources';
import { SIGNALLING } from '../src/data/signalling';

const corridor = new Corridor();

describe('Phase 1: corridor and linear reference', () => {
  test('station chainages increase from Dar es Salaam to Dodoma', () => {
    const ch = corridor.stations.map((s) => s.chainage);
    for (let i = 1; i < ch.length; i++) expect(ch[i]).toBeGreaterThan(ch[i - 1]);
    expect(corridor.stations).toHaveLength(12);
  });
  test('approximate alignment length is plausible against the published ~444 km', () => {
    expect(corridor.length / 1000).toBeGreaterThan(380);
    expect(corridor.length / 1000).toBeLessThan(470);
  });
  test('points along the line sit on the geometry and heading is continuous', () => {
    for (let ch = 0; ch < corridor.length; ch += 5000) {
      const a = corridor.ref.pointAt(ch);
      expect(Math.abs(corridor.ref.project(a.lngLat) - ch)).toBeLessThan(50);
    }
  });
  test('every station is close to the alignment', () => {
    for (const s of STATIONS) {
      const p = corridor.ref.pointAt(corridor.ref.project(s.lngLat)).lngLat;
      expect(Math.hypot(p[0] - s.lngLat[0], p[1] - s.lngLat[1])).toBeLessThan(0.01);
    }
  });
  test('every PUBLISHED parameter points at a known source', () => {
    const ids = new Set(SOURCES.map((s) => s.id));
    for (const group of [EMU8, SUPPLY, SIGNALLING]) for (const v of Object.values(group)) {
      if (v.provenance === 'PUBLISHED' || v.provenance === 'DESIGN') expect(ids.has(v.sourceId!)).toBe(true);
    }
  });
});

describe('Phase 2: train dynamics', () => {
  const runAlone = (idx: number) => {
    const t = createTrain(SERVICES[idx], corridor, 0, 0.8);
    let now = 0;
    let maxOver = 0;
    const stopsAt: number[] = [];
    let prev = t.mode;
    while (t.mode !== 'finished' && now < 6 * 3600) {
      stepTrain(t, corridor, now, 0.5);
      now += 0.5;
      maxOver = Math.max(maxOver, t.speed - corridor.lineSpeedAt(t.chainage));
      const mode: string = t.mode;
      if (prev === 'running' && (mode === 'dwell' || mode === 'finished')) stopsAt.push(t.chainage);
      prev = t.mode;
    }
    return { t, now, maxOver, stopsAt };
  };
  test('an all-stops EMU reaches Dodoma, stopping at every station within 2 m', () => {
    const { t, now, stopsAt } = runAlone(2);
    expect(t.mode).toBe('finished');
    expect(stopsAt).toHaveLength(11);
    stopsAt.forEach((ch, i) => expect(Math.abs(ch - corridor.stations[i + 1].chainage)).toBeLessThan(2));
    expect(now / 3600).toBeGreaterThan(2.5);
    expect(now / 3600).toBeLessThan(4.5);
  });
  test('speed never exceeds line speed by more than 1 km/h', () => {
    const { maxOver } = runAlone(1);
    expect(maxOver * 3.6).toBeLessThan(1);
  });
  test('same seed gives an identical trace', () => {
    const a = new Simulation(7);
    const b = new Simulation(7);
    a.run(3 * 3600);
    b.run(3 * 3600);
    expect(JSON.stringify(a.snapshot().trains)).toEqual(JSON.stringify(b.snapshot().trains));
  });
});

describe('Phase 3: 2x25 kV network', () => {
  const mk = (ch: number, mw: number) => {
    const t = createTrain(SERVICES[0], corridor, 0, 0.5);
    t.chainage = ch;
    t.mode = 'running';
    t.powerMW = mw;
    return t;
  };
  test('voltage stays within EN 50163 limits with a heavy normal load', () => {
    const net = createNetwork(corridor);
    const far = net.tps[1].feeders.B.to - 1000;
    const trains = [mk(far, 8), mk(far - 5000, 8)];
    solveNetwork(net, trains, 0.5);
    for (const t of trains) {
      expect(t.pantographKV).toBeGreaterThan(SUPPLY.minKV.value);
      expect(t.pantographKV).toBeLessThanOrEqual(SUPPLY.noLoadKV.value * 1.05);
    }
  });
  test('a second train in the same section lowers the voltage; regeneration raises it', () => {
    const net = createNetwork(corridor);
    const ch = net.tps[1].chainage + 30000;
    const one = [mk(ch, 6)];
    solveNetwork(net, one, 0.5);
    const two = [mk(ch, 6), mk(ch + 2000, 6)];
    solveNetwork(net, two, 0.5);
    expect(two[0].pantographKV).toBeLessThan(one[0].pantographKV);
    const regen = [mk(ch, 6), mk(ch + 2000, -3)];
    solveNetwork(net, regen, 0.5);
    expect(regen[0].pantographKV).toBeGreaterThan(two[0].pantographKV);
  });
  test('a train in a neutral section draws no current', () => {
    const net = createNetwork(corridor);
    const t = mk(net.neutral[0].chainage, 5);
    solveNetwork(net, [t], 0.5);
    expect(t.inNeutralSection).toBe(true);
    expect(t.currentA).toBe(0);
  });
  test('energy balance closes: TPS energy = train energy + losses', () => {
    const s = new Simulation();
    s.run(4 * 3600);
    const k = s.snapshot().totals;
    const tps = k.tractionImportKWh - k.exportKWh;
    const trains = k.trainEnergyKWh - k.trainRegenKWh + k.lossesKWh;
    expect(Math.abs(tps - trains) / tps).toBeLessThan(0.005);
  });
});

describe('Phase 4: faults and alarms', () => {
  test('a feeder trip de-energises its section and raises a HIGH alarm in one step', () => {
    const s = new Simulation();
    s.run(60);
    s.command({ type: 'scenario', id: 'feeder-trip' });
    s.step();
    const snap = s.snapshot();
    expect(snap.alarms.some((a) => a.id === 'TPS-2B:open' && a.priority === 'HIGH')).toBe(true);
    const f = snap.network.tps[1].feeders.B;
    const t = createTrain(SERVICES[0], s.corridor, 0, 0.5);
    t.chainage = (f.from + f.to) / 2;
    t.mode = 'running';
    solveNetwork(s.network, [t], 0.5);
    expect(t.energised).toBe(false);
  });
  test('a TPS outage moves its load to the neighbours (extended feeding)', () => {
    const s = new Simulation();
    s.command({ type: 'scenario', id: 'tps-outage' });
    const t = createTrain(SERVICES[0], s.corridor, 0, 0.5);
    t.chainage = s.network.tps[2].chainage + 5000;
    t.mode = 'running';
    t.powerMW = 6;
    solveNetwork(s.network, [t], 0.5);
    expect(t.energised).toBe(true);
    expect(s.network.tps[3].loading).toBeGreaterThan(0);
    expect(s.network.tps[2].loading).toBe(0);
  });
  test('alarms can be acknowledged and clear when the cause goes', () => {
    const s = new Simulation();
    s.command({ type: 'scenario', id: 'low-grid' });
    s.step();
    s.command({ type: 'ack', alarmId: 'GRID:undervoltage' });
    expect(s.alarms.alarms.get('GRID:undervoltage')?.state).toBe('acknowledged');
    s.command({ type: 'scenario', id: 'normal' });
    s.step();
    expect(s.alarms.alarms.get('GRID:undervoltage')?.state).toBe('cleared');
  });
});
