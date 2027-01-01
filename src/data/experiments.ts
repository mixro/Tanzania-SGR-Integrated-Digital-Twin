import type { Command, Snapshot } from '../engine/sim';

/**
 * Guided experiments for the Simulation Lab. Each one starts a fresh simulation, and every
 * step is ticked off by checking the simulation itself (see tests/experiments.test.ts).
 */
export interface ExperimentStep { text: string; done: (s: Snapshot) => boolean }
export interface Experiment {
  id: string;
  title: string;
  question: string;
  setup: Command[];
  /** Page where the effect is best seen. */
  watch: { tab: 'railway' | 'electrical' | 'mechanical' | 'signalling' | 'energy'; name: string };
  steps: ExperimentStep[];
  conclusion: string;
}

const running = (s: Snapshot) => s.trains.filter((t) => t.mode !== 'finished' && t.mode !== 'waiting');
const hottest = (s: Snapshot) => s.trains.filter((t) => t.cars.some((c) => c.hotAxle.some(Boolean)))
  .map((t) => ({ t, temp: Math.max(...t.cars.flatMap((c) => c.bearingC.filter((_, b) => c.hotAxle[b]))) }));
const kv = (s: Snapshot) => s.totals.minPantographKV;

export const EXPERIMENTS: Experiment[] = [
  {
    id: 'voltage', title: 'Load and voltage', question: 'What happens to line voltage when a train accelerates?',
    setup: [{ type: 'scenario', id: 'normal' }], watch: { tab: 'railway', name: 'Railway 3D' },
    steps: [
      { text: 'Wait for a train to draw more than 5 MW.', done: (s) => running(s).some((t) => t.powerMW > 5) },
      { text: 'See the lowest pantograph voltage fall below 26.5 kV.', done: (s) => (kv(s) ?? 99) < 26.5 },
      { text: 'See it recover above 27 kV when the load drops.', done: (s) => (kv(s) ?? 0) > 27 },
    ],
    conclusion: 'Current flowing through the transformer and the line causes a voltage drop. More power needs more current, so the drop grows. It also grows with distance from the substation.',
  },
  {
    id: 'outage', title: 'Losing a substation', question: 'Can trains keep running when one substation is out?',
    setup: [{ type: 'scenario', id: 'tps-outage' }], watch: { tab: 'electrical', name: 'Electrical' },
    steps: [
      { text: 'Confirm that TPS-3 is out of service.', done: (s) => s.network.tps.some((t) => !t.available) },
      { text: 'Watch a train run inside the section of TPS-3 with its supply still on.', done: (s) => s.network.tps.some((p) => !p.available && running(s).some((t) => t.energised && t.speed > 10 && t.chainage > p.feeders.A.from && t.chainage < p.feeders.B.to)) },
      { text: 'See the lowest voltage fall below 25.5 kV as the feed gets longer.', done: (s) => (kv(s) ?? 99) < 25.5 },
    ],
    conclusion: 'Neighbouring substations feed across the bypassed neutral sections. Service continues, but current travels further, so voltage is lower and the neighbours carry more load.',
  },
  {
    id: 'feeder', title: 'Restoring a dead section', question: 'What does a train do when the overhead line goes dead?',
    setup: [{ type: 'scenario', id: 'feeder-trip' }], watch: { tab: 'electrical', name: 'Electrical' },
    steps: [
      { text: 'Wait for a train to lose its traction supply.', done: (s) => running(s).some((t) => !t.energised) },
      { text: 'See a train stand still without supply.', done: (s) => running(s).some((t) => !t.energised && t.speed < 0.3) },
      { text: 'Close feeder breaker TPS-2B, in the workbench below or on the Electrical page.', done: (s) => s.network.tps.every((t) => t.feeders.A.closed && t.feeders.B.closed) },
      { text: 'See every train supplied again.', done: (s) => running(s).length > 0 && running(s).every((t) => t.energised) },
    ],
    conclusion: 'A train without supply can only coast. Closing the breaker makes the section live again. In reality staff first confirm that the fault is cleared and nobody is working on the line.',
  },
  {
    id: 'radio', title: 'Losing the radio', question: 'Why does a train stop when it loses GSM-R?',
    setup: [{ type: 'scenario', id: 'gsmr-outage' }], watch: { tab: 'signalling', name: 'Signalling & CTC' },
    steps: [
      { text: 'Wait for a train to enter the radio gap near Kidete.', done: (s) => running(s).some((t) => t.etcs.radio === null) },
      { text: 'See it brake to a stand.', done: (s) => running(s).some((t) => t.etcs.radio === null && t.speed < 0.1) },
      { text: 'See it continue slowly in Staff Responsible (SR) mode.', done: (s) => running(s).some((t) => t.etcs.mode === 'SR' && t.speed > 1) },
    ],
    conclusion: 'Without radio the train cannot be told that the way ahead is still safe, so the system stops it. The dispatcher may then authorise slow running on sight until radio returns.',
  },
  {
    id: 'axle', title: 'A false occupied block', question: 'How does signalling stay safe when a sensor fails?',
    setup: [{ type: 'scenario', id: 'axle-counter' }], watch: { tab: 'signalling', name: 'Signalling & CTC' },
    steps: [
      { text: 'Wait for a train to be held because the failed block shows occupied.', done: (s) => s.signalling.blocks.some((b) => b.failed) && s.trains.some((t) => t.etcs.heldS > 60) },
      { text: 'Reset the failed block, in the workbench below or on the Signalling page.', done: (s) => s.signalling.blocks.every((b) => !b.failed) },
      { text: 'Watch the first train pass on sight and prove the block clear.', done: (s) => s.signalling.blocks.every((b) => !b.failed && !b.sweep) },
    ],
    conclusion: 'Signalling is fail-safe: a fault makes a block look occupied, never free. After a reset the first train goes through slowly, ready to stop, and only then does normal working return.',
  },
  {
    id: 'bearing', title: 'A hot axle box', question: 'How is a failing bearing found before it breaks?',
    setup: [{ type: 'scenario', id: 'normal' }], watch: { tab: 'mechanical', name: 'Mechanical' },
    steps: [
      { text: 'Add a bearing defect to a running train, in the workbench below.', done: (s) => hottest(s).length > 0 },
      { text: 'Watch the axle box pass the 75 °C warning.', done: (s) => hottest(s).some((h) => h.temp >= 75) },
      { text: 'Watch it reach the 90 °C alarm.', done: (s) => hottest(s).some((h) => h.temp >= 90) },
      { text: 'Stop the train from Operations and let the bearing cool below 85 °C.', done: (s) => hottest(s).some((h) => h.t.speed < 0.5 && h.temp < 85) },
    ],
    conclusion: 'Friction in a damaged bearing turns motion into heat. Temperature rises long before failure, so an alarm gives time to stop the train and prevent a derailment.',
  },
  {
    id: 'regen', title: 'Recovering energy', question: 'Where does the energy go when an electric train brakes?',
    setup: [{ type: 'scenario', id: 'normal' }], watch: { tab: 'energy', name: 'Energy' },
    steps: [
      { text: 'Wait for a train to brake and send power back (negative MW).', done: (s) => running(s).some((t) => t.powerMW < -0.3) },
      { text: 'See more than 50 kWh recovered in total.', done: (s) => s.totals.trainRegenKWh > 50 },
      { text: 'See some of it returned to the grid.', done: (s) => s.totals.exportKWh > 10 },
    ],
    conclusion: 'The motors act as generators. Nearby trains use the power first and the rest goes back through the substation. On long flat runs with few stops, the recovered share stays small.',
  },
];
