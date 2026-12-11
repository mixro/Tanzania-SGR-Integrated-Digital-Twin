import { describe, expect, test } from 'vitest';
import { SOURCES } from '../src/data/sources';
import { SERVICES, TIMETABLE_SOURCE_ID, hhmmToS } from '../src/data/timetable';
import { Simulation } from '../src/engine/sim';
import { stopsFor } from '../src/engine/train';

describe('Published TRC timetable', () => {
  const sim = new Simulation(2041, 5 * 3600);
  test('the timetable points at a recorded source', () => {
    expect(SOURCES.some((s) => s.id === TIMETABLE_SOURCE_ID)).toBe(true);
  });
  test('schedules keep the published times and run forward in time', () => {
    for (const s of SERVICES) {
      const plan = sim.schedule(s);
      const stops = stopsFor(s, sim.corridor);
      expect(stops[0]).toBe(s.timing[0].station);
      expect(stops[stops.length - 1]).toBe(s.timing[s.timing.length - 1].station);
      expect(plan.dep[0]).toBe(hhmmToS(s.departure));
      for (const p of s.timing.slice(1)) {
        const i = stops.indexOf(p.station);
        expect(plan.arr[i]).toBe(hhmmToS(p.arr ?? p.dep!));
      }
      for (let i = 1; i < stops.length; i++) {
        expect(plan.arr[i]).toBeGreaterThan(plan.dep[i - 1]);
        expect(plan.dep[i]).toBeGreaterThanOrEqual(plan.arr[i]);
      }
    }
  });
  test('every service departs on time and reaches each published timing point within 10 minutes (crossings on the assumed loop layout cost a few minutes)', () => {
    const s = new Simulation(2041, 5 * 3600);
    const arrivals = new Map<string, number>();
    const departures = new Map<string, number>();
    const seen = new Set<string>();
    for (let i = 0; i < 18.5 * 3600 * 2; i++) {
      const before = new Map(s.trains.map((t) => [t.id, t.mode]));
      s.step();
      for (const t of s.trains) {
        seen.add(t.id);
        const was = before.get(t.id);
        const st = t.stops[t.stopIndex];
        if (was === 'running' && (t.mode === 'dwell' || t.mode === 'finished')) arrivals.set(`${t.serviceId}:${st}`, s.t);
        if (was === 'waiting' && t.mode === 'running') departures.set(t.serviceId, s.t);
      }
    }
    expect(seen.size).toBe(SERVICES.length);
    for (const svc of SERVICES) {
      expect(Math.abs(departures.get(svc.id)! - hhmmToS(svc.departure))).toBeLessThan(120);
      for (const p of svc.timing.slice(1)) {
        if (p.derived) continue;
        const got = arrivals.get(`${svc.id}:${p.station}`)!;
        expect(got, `${svc.id} at ${p.station}: ${[...arrivals.keys()].join(' ')}`).toBeDefined();
        expect((got - hhmmToS(p.arr ?? p.dep!)) / 60, `${svc.id} at ${p.station}`).toBeLessThan(10);
      }
    }
  }, 60_000);
});

describe('Selecting trains in operation', () => {
  test('a disabled service never starts and a running one is withdrawn', () => {
    const s = new Simulation(2041, 5 * 3600);
    s.command({ type: 'services', disabled: ['EXP-0600'] });
    s.run(2 * 3600);
    expect(s.trains.some((t) => t.serviceId === 'EXP-0600')).toBe(false);
    expect(s.trains.some((t) => t.serviceId === 'EXP-0515')).toBe(true);
    s.command({ type: 'services', disabled: ['EXP-0515'] });
    expect(s.trains.some((t) => t.serviceId === 'EXP-0515')).toBe(false);
    expect(s.snapshot().disabledServices).toEqual(['EXP-0515']);
    s.run(60);
    expect(s.trains.some((t) => t.serviceId === 'EXP-0515')).toBe(false);
  });
  test('with every service off, nothing runs and no traction energy is drawn', () => {
    const s = new Simulation(2041, 5 * 3600);
    s.command({ type: 'services', disabled: SERVICES.map((x) => x.id) });
    s.run(6 * 3600);
    expect(s.trains).toHaveLength(0);
    expect(s.snapshot().totals.trainEnergyKWh).toBe(0);
  });
});

describe('Train movement commands', () => {
  const running = () => {
    const s = new Simulation(2041, 5 * 3600);
    s.run(30 * 60); // EXP-2 has left Dodoma
    const t = s.trains.find((x) => x.id === 'EXP-2')!;
    expect(t.mode).toBe('running');
    return { s, t };
  };
  test('a speed limit caps the train and can be removed', () => {
    const { s, t } = running();
    s.command({ type: 'speed-limit', trainId: t.id, kmh: 60 });
    s.run(5 * 60);
    let max = 0;
    for (let i = 0; i < 1200; i++) { s.step(); max = Math.max(max, t.speed * 3.6); }
    expect(max).toBeLessThanOrEqual(61);
    s.command({ type: 'speed-limit', trainId: t.id, kmh: null });
    s.run(10 * 60);
    expect(t.speed * 3.6).toBeGreaterThan(80);
  });
  test('stop now brings the train to a stand on the line; continue lets it go', () => {
    const { s, t } = running();
    s.command({ type: 'stop', trainId: t.id, stop: true });
    s.run(5 * 60);
    expect(t.speed).toBe(0);
    expect(t.mode).toBe('running');
    const ch = t.chainage;
    s.run(5 * 60);
    expect(t.chainage).toBe(ch);
    s.command({ type: 'stop', trainId: t.id, stop: false });
    s.run(5 * 60);
    expect(Math.abs(t.chainage - ch)).toBeGreaterThan(1000);
  });
});

describe('Starting a train at any time', () => {
  test('a service can be started outside its timetable and runs to its destination', () => {
    const s = new Simulation(2041, 12 * 3600); // EXP-0600 normally leaves at 06:00
    s.command({ type: 'dispatch', serviceId: 'EXP-0600' });
    const t = s.trains.find((x) => x.serviceId === 'EXP-0600')!;
    expect(t).toBeDefined();
    expect(t.departureS).toBe(12 * 3600 + 60);
    // published running time kept: 06:00 -> 09:42 becomes 12:01 -> 15:43
    expect(t.scheduled[t.scheduled.length - 1]).toBe(12 * 3600 + 60 + (9 * 3600 + 42 * 60 - 6 * 3600));
    s.command({ type: 'dispatch', serviceId: 'EXP-0600' }); // already out: refused
    expect(s.trains.filter((x) => x.serviceId === 'EXP-0600')).toHaveLength(1);
    s.run(4.5 * 3600);
    expect(t.mode).toBe('finished');
    expect(Math.abs(t.delayS)).toBeLessThan(10 * 60);
  }, 60_000);
});
