import { EMU8_CONSIST, MECH } from '../data/consist';

export interface CarState {
  index: number;
  passengers: number;
  /** Axle-box bearing temperature per bogie (°C), SIMULATED. */
  bearingC: [number, number];
  hotAxle: [boolean, boolean];
}

export interface PantographState {
  car: number;
  raised: boolean;
  faulty: boolean;
}

/** Spread passengers over cars in proportion to seats, with seeded noise. */
export function initCars(passengers: number, rng: () => number): CarState[] {
  const seats = EMU8_CONSIST.map((c) => c.seats);
  const total = seats.reduce((a, b) => a + b, 0);
  const weights = seats.map((s) => s * (0.8 + 0.4 * rng()));
  const wsum = weights.reduce((a, b) => a + b, 0);
  const loads = weights.map((w, i) => Math.min(seats[i], Math.floor((passengers * w) / wsum)));
  let rest = Math.min(passengers, total) - loads.reduce((a, b) => a + b, 0);
  for (let i = 0; rest > 0 && i < 64; i++) {
    const k = i % loads.length;
    if (loads[k] < seats[k]) {
      loads[k]++;
      rest--;
    }
  }
  return EMU8_CONSIST.map((c, i) => ({ index: c.index, passengers: loads[i], bearingC: [MECH.ambientC.value, MECH.ambientC.value], hotAxle: [false, false] }));
}

export function initPantographs(): PantographState[] {
  // One pantograph raised in service (ASSUMED), the other available for changeover.
  return EMU8_CONSIST.filter((c) => c.pantograph).map((c, i) => ({ car: c.index, raised: i === 0, faulty: false }));
}

export const wheelRpm = (speedMs: number) => (speedMs / (Math.PI * MECH.wheelDiameterM.value)) * 60;

/** First-order bearing temperature model; a hot-axle fault adds a fixed steady-state rise. */
export function stepBearings(cars: CarState[], speedMs: number, dt: number) {
  const amb = MECH.ambientC.value;
  const tau = MECH.bearingTimeConstS.value;
  for (const c of cars) {
    for (const b of [0, 1] as const) {
      const target = amb + MECH.bearingRisePerMs.value * speedMs + (c.hotAxle[b] ? MECH.hotAxleExtraC.value * Math.min(1, speedMs / 20 + 0.2) : 0);
      c.bearingC[b] += ((target - c.bearingC[b]) / tau) * dt * (c.hotAxle[b] ? 3 : 1);
    }
  }
}
