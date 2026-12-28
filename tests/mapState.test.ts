import { describe, expect, it } from 'vitest';
import { haversine } from '../src/engine/linearRef';
import { systemKey, systemLines, systemPoints } from '../src/engine/mapState';
import { Simulation } from '../src/engine/sim';

const run = (sim: Simulation, minutes: number) => { for (let i = 0; i < minutes * 120; i++) sim.step(0.5); };

describe('live map state', () => {
  it('draws every running train inside a block shown as occupied', () => {
    const sim = new Simulation();
    run(sim, 60);
    const s = sim.snapshot();
    const moving = s.trains.filter((t) => t.speed > 10);
    expect(moving.length).toBeGreaterThan(0);
    const occupied = systemLines(sim.corridor, s).filter((l) => l.kind === 'occupied');
    for (const t of moving) {
      expect(haversine(sim.corridor.ref.pointAt(t.chainage).lngLat, t.lngLat)).toBeLessThan(1);
      expect(occupied.some((l) => t.chainage >= l.fromCh && t.chainage <= l.toCh)).toBe(true);
    }
  });
  it('shows dead line only where a feeder is open', () => {
    const sim = new Simulation();
    const dead = () => systemLines(sim.corridor, sim.snapshot()).filter((l) => l.kind === 'dead');
    expect(dead()).toHaveLength(0);
    const before = systemKey(sim.snapshot());
    sim.command({ type: 'scenario', id: 'feeder-trip' });
    run(sim, 1);
    expect(dead()).toHaveLength(1);
    expect(systemKey(sim.snapshot())).not.toBe(before);
    expect(systemPoints(sim.corridor, sim.snapshot()).length).toBe(sim.network.tps.length);
  });
});
