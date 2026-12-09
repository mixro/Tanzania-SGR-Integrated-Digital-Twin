import type { Provenance } from '../engine/types';

/**
 * EMU-8 consist used by the train twin. The total of 589 seats is PUBLISHED;
 * the split by car, car roles, class layout and pantograph positions are
 * ASSUMED (typical 4 motor + 4 trailer 25 kV EMU) until TRC or Hyundai Rotem
 * documentation is obtained.
 */
export const CONSIST_PROVENANCE: Provenance = 'ASSUMED';

export type CarRole = 'Tc' | 'M' | 'Mp' | 'T';

export interface CarDef {
  index: number; // 1..8
  role: CarRole;
  label: string;
  seats: number;
  travelClass: 'Business' | 'Economy';
  motored: boolean;
  pantograph: boolean;
  cab: boolean;
  lengthM: number;
}

const car = (index: number, role: CarRole, seats: number, travelClass: CarDef['travelClass']): CarDef => ({
  index,
  role,
  label: { Tc: 'Driving trailer', M: 'Motor car', Mp: 'Motor car with pantograph', T: 'Trailer' }[role],
  seats,
  travelClass,
  motored: role === 'M' || role === 'Mp',
  pantograph: role === 'Mp',
  cab: role === 'Tc',
  lengthM: role === 'Tc' ? 26.5 : 25,
});

export const EMU8_CONSIST: CarDef[] = [
  car(1, 'Tc', 56, 'Economy'),
  car(2, 'M', 80, 'Economy'),
  car(3, 'Mp', 80, 'Economy'),
  car(4, 'T', 64, 'Business'),
  car(5, 'T', 80, 'Economy'),
  car(6, 'Mp', 80, 'Economy'),
  car(7, 'M', 80, 'Economy'),
  car(8, 'Tc', 69, 'Economy'),
];

export const MECH = {
  wheelDiameterM: { value: 0.86, provenance: 'ASSUMED' as Provenance, note: 'New wheel' },
  ambientC: { value: 30, provenance: 'ASSUMED' as Provenance },
  bearingRisePerMs: { value: 0.35, provenance: 'ASSUMED' as Provenance, note: 'Steady-state rise per m/s' },
  bearingTimeConstS: { value: 900, provenance: 'ASSUMED' as Provenance },
  hotAxleExtraC: { value: 75, provenance: 'ASSUMED' as Provenance, note: 'Fault scenario' },
  bearingWarnC: { value: 75, provenance: 'ASSUMED' as Provenance },
  bearingAlarmC: { value: 90, provenance: 'ASSUMED' as Provenance },
  pantoChangeoverS: { value: 20, provenance: 'ASSUMED' as Provenance, note: 'Automatic changeover to the other pantograph' },
};
