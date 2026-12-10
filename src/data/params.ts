import type { Provenance } from '../engine/types';

/**
 * Every engineering coefficient used by the simulator, with its provenance.
 * ASSUMED values are starting points for calibration, NOT facts about the
 * TRC fleet or network. Change them here only.
 */
const p = <T>(value: T, provenance: Provenance, note?: string, sourceId?: string) => ({ value, provenance, note, sourceId });

export const EMU8 = {
  name: p('Hyundai Rotem 8-car EMU', 'PUBLISHED', undefined, 'irj-hyundai-rotem'),
  cars: p(8, 'PUBLISHED', undefined, 'irj-hyundai-rotem'),
  seats: p(589, 'PUBLISHED', 'Also reported as 590', 'irj-hyundai-rotem'),
  maxSpeedKmh: p(160, 'PUBLISHED', 'Design speed', 'wikipedia-tz-sgr'),
  emptyMassT: p(400, 'ASSUMED', 'About 50 t per car'),
  passengerMassKg: p(75, 'ASSUMED'),
  rotatingMassFactor: p(0.08, 'ASSUMED'),
  maxTractiveEffortKN: p(300, 'ASSUMED'),
  maxTractionPowerMW: p(6.4, 'ASSUMED', 'At wheel'),
  maxElectricBrakePowerMW: p(6.4, 'ASSUMED'),
  davisA_kN: p(4.0, 'ASSUMED'),
  davisB_kN_per_ms: p(0.12, 'ASSUMED'),
  davisC_kN_per_ms2: p(0.0085, 'ASSUMED'),
  serviceBrakeMs2: p(0.7, 'ASSUMED'),
  maxAccelMs2: p(0.8, 'ASSUMED'),
  tractionEfficiency: p(0.85, 'ASSUMED', 'Pantograph to wheel'),
  regenEfficiency: p(0.8, 'ASSUMED', 'Wheel to pantograph'),
  auxiliaryMW: p(0.4, 'ASSUMED', 'HVAC, lighting, compressors'),
  powerFactor: p(0.98, 'ASSUMED'),
};

export const SUPPLY = {
  system: p('2x25 kV AC 50 Hz autotransformer feeding', 'DESIGN', '25 kV traction supply with AT substations', 'trc-esia'),
  gridKV: p(220, 'DESIGN', 'TANESCO transmission supply', 'trc-esia'),
  tpsCountDesign: p(7, 'DESIGN', 'Dar es Salaam - Makutupora', 'trc-esia'),
  atsCountDesign: p(28, 'DESIGN', 'Dar es Salaam - Makutupora', 'trc-esia'),
  tpsCountCorridor: p(5, 'ASSUMED', 'TPS modelled on Dar es Salaam - Dodoma'),
  /** TPS positions as fractions of corridor length. Not real locations. */
  tpsPositions: p([0.04, 0.27, 0.5, 0.73, 0.95], 'ASSUMED', 'Evenly spread; real sites are not public'),
  atSpacingKm: p(12, 'ASSUMED'),
  neutralSectionM: p(400, 'ASSUMED'),
  noLoadKV: p(27.5, 'ASSUMED', 'EN 50163 Umax1', 'en-50163'),
  nominalKV: p(25, 'PUBLISHED', undefined, 'wikipedia-tz-sgr'),
  minKV: p(19, 'PUBLISHED', 'EN 50163 Umin1', 'en-50163'),
  tripKV: p(17.5, 'ASSUMED', 'Train undervoltage relay'),
  deratingStartKV: p(22.5, 'ASSUMED'),
  transformerMVA: p(40, 'ASSUMED'),
  transformerImpedancePct: p(10, 'ASSUMED'),
  loopImpedanceOhmPerKm: p(0.08, 'ASSUMED', '2x25 kV equivalent, AT system'),
  undervoltageAlarmKV: p(22, 'ASSUMED'),
  loadingWarn: p(0.8, 'ASSUMED'),
  loadingHigh: p(1.0, 'ASSUMED'),
};

export const PUBLISHED_ENERGY = {
  period: 'July 2024 - June 2025',
  tractionGWh: p(36.77, 'PUBLISHED', undefined, 'trc-ghg-2025'),
  stationsGWh: p(5.33, 'PUBLISHED', undefined, 'trc-ghg-2025'),
  totalGWh: p(42.11, 'PUBLISHED', undefined, 'trc-ghg-2025'),
  emissionsT: p(16716, 'PUBLISHED', 'tCO2e', 'trc-ghg-2025'),
  gridFactorKgPerKWh: p(0.3974, 'PUBLISHED', 'TANESCO grid emissions factor', 'trc-ghg-2025'),
};

export const PUBLISHED_TRAFFIC = {
  period: 'July 2025 - March 2026',
  passengers: p(2_510_000, 'PUBLISHED', 'About 2.51 million', 'mot-budget-2026'),
  freightT: p(102_452, 'PUBLISHED', undefined, 'mot-budget-2026'),
  fleetEmu: p(10, 'PUBLISHED', '8-car sets', 'irj-hyundai-rotem'),
  fleetLocos: p(17, 'PUBLISHED', 'E6800 electric locomotives ordered (not simulated in release 1)', 'irj-hyundai-rotem'),
};

export const SIM = {
  stepS: 0.5,
  startTimeS: 5 * 3600 + 5 * 60, // just before the first published departure (05:15 from Dodoma)
  seed: 2041,
  dwellMinorS: 120,
  dwellMajorS: 300,
};
