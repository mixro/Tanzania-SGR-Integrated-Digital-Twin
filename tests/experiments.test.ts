import { describe, expect, it } from 'vitest';
import { EXPERIMENTS } from '../src/data/experiments';
import { LESSONS } from '../src/data/lessons';
import { Simulation, type Command, type Snapshot } from '../src/engine/sim';

/** What a student does by hand at a step, if the step asks for an action. */
const ACTIONS: Record<string, Record<number, (s: Snapshot) => Command | null>> = {
  feeder: { 2: () => ({ type: 'breaker', feederId: 'TPS-2B', closed: true }) },
  axle: { 1: (s) => { const b = s.signalling.blocks.find((x) => x.failed); return b ? { type: 'block', blockId: b.id, action: 'reset' } : null; } },
  bearing: {
    0: (s) => { const t = s.trains.find((x) => x.mode === 'running'); return t ? { type: 'fault', trainId: t.id, kind: 'hot-axle', car: 3, bogie: 0 } : null; },
    3: (s) => { const t = s.trains.find((x) => x.cars.some((c) => c.hotAxle.some(Boolean))); return t ? { type: 'stop', trainId: t.id, stop: true } : null; },
  },
};

describe('guided experiments', () => {
  for (const e of EXPERIMENTS) {
    it(`"${e.title}" can be completed within 4 simulated hours`, () => {
      const sim = new Simulation();
      e.setup.forEach((c) => sim.command(c));
      const log: string[] = [];
      let step = 0;
      const t0 = sim.t;
      let acted = -1;
      while (step < e.steps.length && sim.t - t0 < 4 * 3600) {
        sim.run(5);
        const snap = sim.snapshot();
        if (acted !== step) {
          const c = ACTIONS[e.id]?.[step]?.(snap);
          if (c) { sim.command(c); acted = step; continue; }
        }
        if (e.steps[step].done(snap)) { log.push(`${Math.round((sim.t - t0) / 60)} min`); step++; }
      }
      expect(step, `${e.id}: steps done at ${log.join(', ')}`).toBe(e.steps.length);
    }, 60000);
  }
});

describe('lessons', () => {
  it('have one valid answer each and unique ids', () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    for (const l of LESSONS) expect(l.quiz.options[l.quiz.answer]).toBeTruthy();
  });
  it('point to experiments that exist', () => {
    for (const l of LESSONS) if (l.experiment) expect(EXPERIMENTS.some((e) => e.id === l.experiment)).toBe(true);
  });
});
