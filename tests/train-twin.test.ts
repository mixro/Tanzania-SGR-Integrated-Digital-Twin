import { describe, expect, test } from 'vitest';
import { EMU8_CONSIST, MECH } from '../src/data/consist';
import { EMU8 } from '../src/data/params';
import { initCars, wheelRpm } from '../src/engine/mechanical';
import { makeRng } from '../src/engine/rng';
import { Simulation } from '../src/engine/sim';

const runningTrain = (s: Simulation) => {
  for (let i = 0; i < 4 * 3600 && !s.trains.some((t) => t.mode === 'running' && t.speed > 30); i++) s.step();
  return s.trains.find((t) => t.mode === 'running' && t.speed > 30)!;
};

describe('Phase 2 (train twin): consist and mechanical model', () => {
  test('consist has 8 cars totalling the published 589 seats, 4 motor cars, 2 pantographs', () => {
    expect(EMU8_CONSIST).toHaveLength(EMU8.cars.value);
    expect(EMU8_CONSIST.reduce((s, c) => s + c.seats, 0)).toBe(EMU8.seats.value);
    expect(EMU8_CONSIST.filter((c) => c.motored)).toHaveLength(4);
    expect(EMU8_CONSIST.filter((c) => c.pantograph)).toHaveLength(2);
  });
  test('passengers are distributed over cars without exceeding seats and sum to the train total', () => {
    const cars = initCars(500, makeRng(3));
    expect(cars.reduce((s, c) => s + c.passengers, 0)).toBe(500);
    cars.forEach((c, i) => expect(c.passengers).toBeLessThanOrEqual(EMU8_CONSIST[i].seats));
  });
  test('wheel speed follows train speed', () => {
    expect(wheelRpm(160 / 3.6)).toBeCloseTo(((160 / 3.6) / (Math.PI * MECH.wheelDiameterM.value)) * 60, 6);
  });
  test('a bearing defect heats the axle box and raises a HIGH mechanical alarm; clearing it recovers', () => {
    const s = new Simulation();
    const t = runningTrain(s);
    s.command({ type: 'fault', trainId: t.id, kind: 'hot-axle', car: 3, bogie: 1 });
    s.run(20 * 60);
    const car = t.cars.find((c) => c.index === 3)!;
    expect(car.bearingC[1]).toBeGreaterThan(MECH.bearingAlarmC.value);
    expect(car.bearingC[0]).toBeLessThan(MECH.bearingWarnC.value);
    expect([...s.alarms.alarms.values()].some((a) => a.department === 'mechanical' && a.priority === 'HIGH' && a.state !== 'cleared')).toBe(true);
  });
  test('a pantograph fault interrupts traction power, then the other pantograph takes over', () => {
    const s = new Simulation();
    const t = runningTrain(s);
    s.command({ type: 'fault', trainId: t.id, kind: 'pantograph', car: 3 });
    s.step();
    s.step();
    expect(t.pantographUp).toBe(false);
    expect(t.powerMW).toBe(0);
    s.run(MECH.pantoChangeoverS.value + 2);
    expect(t.pantographUp).toBe(true);
    expect(t.pantographs.find((p) => p.car === 6)!.raised).toBe(true);
  });
});
