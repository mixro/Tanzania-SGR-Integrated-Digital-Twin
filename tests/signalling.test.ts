import { describe, expect, test } from 'vitest';
import { Simulation } from '../src/engine/sim';
import { SIGNALLING } from '../src/data/signalling';
import { SERVICES } from '../src/data/timetable';
import { createTrain } from '../src/engine/train';

const atStart = (startH: number) => new Simulation(2041, startH * 3600);

describe('Phase 4: signalling and telecoms', () => {
  test('a full service day runs without ETCS interventions or deadlock, and opposing trains cross at stations', () => {
    const s = atStart(5.9);
    const maxHeld: Record<string, number> = {};
    let minGap = Infinity;
    for (let i = 0; i < 17 * 3600 * 2; i++) {
      s.step();
      const run = s.trains.filter((t) => t.mode === 'running' && t.speed > 0.3);
      for (const a of run) for (const b of run) if (a.id < b.id && a.direction !== b.direction) {
        // opposing moving trains are never inside the same line section
        const sec = s.signalling.sections.find((x) => x.trains.includes(a.id) && x.trains.includes(b.id));
        expect(sec).toBeUndefined();
      }
      for (const a of run) for (const b of run) if (a.id !== b.id && a.direction === b.direction) minGap = Math.min(minGap, Math.abs(a.chainage - b.chainage));
      for (const t of s.trains) maxHeld[t.id] = Math.max(maxHeld[t.id] ?? 0, t.etcs.heldS);
    }
    expect(s.signalling.interventions).toBe(0);
    expect(s.trains.filter((t) => t.mode !== 'finished')).toHaveLength(0);
    // every train ran, and somebody had to wait for a crossing, but never for more than 40 minutes
    expect(Object.keys(maxHeld)).toHaveLength(10);
    expect(Math.max(...Object.values(maxHeld))).toBeGreaterThan(60);
    expect(Math.max(...Object.values(maxHeld))).toBeLessThan(40 * 60);
    expect(minGap).toBeGreaterThan(SIGNALLING.trainLengthM.value);
  });

  test('a failed axle counter stops trains short of it; after reset the next train sweeps it on sight', () => {
    const s = atStart(5.9);
    s.command({ type: 'scenario', id: 'axle-counter' });
    const failed = s.signalling.blocks.find((b) => b.failed)!;
    expect(failed).toBeDefined();
    s.run(2 * 3600);
    const t = s.trains.find((x) => x.id === 'EMU-01')!;
    expect(t.speed).toBe(0);
    expect(t.chainage).toBeLessThan(failed.fromCh);
    expect(failed.fromCh - t.chainage).toBeLessThan(20);
    expect(s.alarms.alarms.get(`${failed.id}:fail`)?.priority).toBe('HIGH');
    s.command({ type: 'block', blockId: failed.id, action: 'reset' });
    let maxInBlock = 0;
    let sawOs = false;
    for (let i = 0; i < 1800 * 2; i++) {
      s.step();
      if (t.chainage > failed.fromCh && t.chainage < failed.toCh) maxInBlock = Math.max(maxInBlock, t.speed);
      if (t.etcs.mode === 'OS') sawOs = true;
    }
    expect(sawOs).toBe(true);
    expect(maxInBlock * 3.6).toBeLessThanOrEqual(SIGNALLING.sweepSpeedKmh.value + 1);
    const b = s.signalling.blocks.find((x) => x.id === failed.id)!;
    expect(b.sweep).toBe(false);
    expect(t.chainage).toBeGreaterThan(failed.toCh);
  });

  test('a GSM-R gap: the train keeps its last authority, stops after the timeout, then proceeds in Staff Responsible', () => {
    const s = atStart(5.9);
    s.command({ type: 'scenario', id: 'gsmr-outage' });
    const modes = new Set<string>();
    let lostAt = -1;
    let stoppedAt = -1;
    let alarmSeen = false;
    for (let i = 0; i < 5 * 3600 * 2; i++) {
      s.step();
      const t = s.trains.find((x) => x.id === 'EMU-02');
      if (!t || t.mode === 'finished') continue;
      modes.add(t.etcs.mode);
      if (s.alarms.alarms.get('EMU-02:radio')?.state === 'active') alarmSeen = true;
      if (t.etcs.radio === null && lostAt < 0 && t.mode === 'running') lostAt = s.t;
      if (lostAt > 0 && stoppedAt < 0 && t.speed === 0 && t.etcs.radio === null) stoppedAt = s.t;
      if (t.etcs.mode === 'SR') expect(t.speed * 3.6).toBeLessThanOrEqual(SIGNALLING.sweepSpeedKmh.value + 1);
    }
    expect(lostAt).toBeGreaterThan(0);
    expect(stoppedAt - lostAt).toBeGreaterThan(SIGNALLING.radioTimeoutS.value);
    expect(modes.has('SR')).toBe(true);
    expect(alarmSeen).toBe(true);
    expect(s.signalling.interventions).toBe(0);
  });

  test('fibre ring: one cut keeps every station on the CTC, two cuts isolate the stations between them', () => {
    const s = atStart(5.9);
    s.command({ type: 'fibre', linkId: 'F3', ok: false });
    s.step();
    expect(s.signalling.stations.every((x) => x.indication)).toBe(true);
    expect(s.alarms.alarms.get('F3:cut')?.priority).toBe('MEDIUM');
    s.command({ type: 'scenario', id: 'fibre-cut' });
    s.step();
    const lost = s.signalling.stations.filter((x) => !x.indication).map((x) => x.id);
    expect(lost).toEqual(['KIL', 'KID']);
    s.command({ type: 'scenario', id: 'normal' });
    s.step();
    expect(s.signalling.stations.every((x) => x.indication)).toBe(true);
  });

  test('a dispatcher hold keeps a train at its platform until released', () => {
    const s = atStart(5.9);
    s.command({ type: 'hold', trainId: 'EMU-01', held: true });
    s.run(0.5 * 3600);
    const t = s.trains.find((x) => x.id === 'EMU-01')!;
    expect(t.mode).toBe('waiting');
    expect(t.etcs.mode).toBe('SB');
    s.command({ type: 'hold', trainId: 'EMU-01', held: false });
    s.run(300);
    expect(t.mode).toBe('running');
    expect(t.chainage).toBeGreaterThan(100);
  });

  test('isolated runs (no signalling) are unaffected by the ETCS fields', () => {
    const t = createTrain(SERVICES[0], new Simulation().corridor, 0, 0.5);
    expect(t.etcs.eoa).toBeNull();
  });
});
