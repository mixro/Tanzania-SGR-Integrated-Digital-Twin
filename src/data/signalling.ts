import type { Provenance } from '../engine/types';

/**
 * Signalling and telecom parameters. The system types (ETCS Level 2, CBI,
 * GSM-R, single track) come from public sources; every layout figure here
 * (block lengths, radio site spacing, RBC areas, fibre topology) is ASSUMED.
 */
const p = <T>(value: T, provenance: Provenance, note?: string, sourceId?: string) => ({ value, provenance, note, sourceId });

export const SIGNALLING = {
  trainControl: p('ERTMS/ETCS Level 2', 'PUBLISHED', 'Lot 1 Dar es Salaam - Morogoro', 'fs-engineering-sgr'),
  interlocking: p('Computer-based interlocking (CBI)', 'PUBLISHED', undefined, 'fs-engineering-sgr'),
  trackLayout: p('Single track with crossing loops at stations', 'ASSUMED', 'Single track reported for the SGR; loop layout assumed', 'irj-makutupora-tabora'),
  radio: p('GSM-R', 'DESIGN', 'Radio planning study for Dar - Moro', 'nit-gsmr'),
  blockLengthM: p(4000, 'ASSUMED', 'Axle-counter sections between stations'),
  trainLengthM: p(205, 'ASSUMED', '8 cars plus gangways'),
  routeHorizonM: p(15000, 'ASSUMED', 'Automatic route setting looks this far ahead'),
  sweepSpeedKmh: p(40, 'ASSUMED', 'On-sight speed through a reset axle-counter section'),
  btsSpacingM: p(6000, 'ASSUMED', 'GSM-R base-station spacing'),
  btsRangeM: p(4200, 'ASSUMED', 'Usable radius with overlap'),
  radioTimeoutS: p(30, 'ASSUMED', 'Connection-loss timer before the ETCS reaction'),
  srAuthorisationS: p(120, 'ASSUMED', 'Train stopped without radio: time until the dispatcher authorises Staff Responsible movement'),
  releaseSpeedKmh: p(10, 'ASSUMED', 'Margin above the braking curve close to the EoA'),
  ebiDecelMs2: p(0.9, 'ASSUMED', 'Emergency brake intervention curve'),
  heldAlarmS: p(300, 'ASSUMED', 'Train held at a stop marker for longer than this raises an alarm'),
};

/** RBC areas split at Morogoro (ASSUMED). */
export const RBC_AREAS = [
  { id: 'RBC-1', name: 'RBC Dar es Salaam', fromStation: 'DAR', toStation: 'MOR' },
  { id: 'RBC-2', name: 'RBC Dodoma', fromStation: 'MOR', toStation: 'DOD' },
];

/** Control centre (CTC / OCC) location, ASSUMED. */
export const CTC_STATION = 'DAR';
