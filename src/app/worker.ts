/// <reference lib="webworker" />
import { SIM } from '../data/params';
import { Simulation, type Command } from '../engine/sim';

export type ToWorker =
  | { type: 'speed'; value: number }
  | { type: 'pause'; value: boolean }
  | { type: 'command'; command: Command }
  | { type: 'reset' };

let sim = new Simulation();
let speed = 10;
let paused = false;
const TICK_MS = 100;

const post = () => (self as DedicatedWorkerGlobalScope).postMessage(sim.snapshot());

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  if (m.type === 'speed') speed = m.value;
  if (m.type === 'pause') paused = m.value;
  if (m.type === 'command') sim.command(m.command);
  if (m.type === 'reset') {
    const disabled = [...sim.disabled];
    sim = new Simulation();
    sim.command({ type: 'services', disabled });
  }
  post();
};

// Fixed physics step; time compression only changes how many steps run per tick.
let carry = 0;
setInterval(() => {
  if (paused) return;
  carry += (speed * TICK_MS) / 1000;
  const steps = Math.floor(carry / SIM.stepS);
  carry -= steps * SIM.stepS;
  for (let i = 0; i < steps; i++) sim.step();
  post();
}, TICK_MS);

post();
