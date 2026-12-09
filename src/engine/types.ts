/**
 * Provenance of every value in the twin. The UI refuses to render a number
 * that does not carry one of these tags.
 *
 * PUBLISHED  figure from an official or reputable publication (has a source id)
 * DESIGN     design-stage provision, not confirmed as built
 * DERIVED    computed by this project from public data
 * ASSUMED    engineering assumption used to fill a gap
 * SIMULATED  output of the simulation engine
 * LIVE       authorised real-time feed (none connected in release 1)
 */
export type Provenance = 'PUBLISHED' | 'DESIGN' | 'DERIVED' | 'ASSUMED' | 'SIMULATED' | 'LIVE';

export interface Sourced<T> {
  value: T;
  provenance: Provenance;
  sourceId?: string;
}

export type LngLat = [number, number];

export type SectionStatus = 'operational' | 'construction' | 'planned';
