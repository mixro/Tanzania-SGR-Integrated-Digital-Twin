import { OSM_ALIGNMENT } from './alignment.generated';
import type { LngLat, Provenance, SectionStatus } from '../engine/types';

/**
 * Release 1 corridor data.
 *
 * IMPORTANT: the alignment below is an APPROXIMATE hand-traced centreline
 * (provenance DERIVED, low confidence). It was not surveyed and is not a TRC
 * engineering drawing. Run `npm run fetch-alignment` on a machine with access
 * to the OpenStreetMap Overpass API to replace it with OSM geometry, and
 * validate against authoritative TRC data before any engineering use.
 */
export const ALIGNMENT_PROVENANCE: Provenance = 'DERIVED';
export const ALIGNMENT_NOTE = OSM_ALIGNMENT
  ? `OpenStreetMap geometry fetched ${OSM_ALIGNMENT.fetchedAt}; not surveyed, validate against TRC data.`
  : 'Approximate centreline traced from public maps; not surveyed. Run npm run fetch-alignment to use OpenStreetMap geometry.';

/** Station names: PUBLISHED (TRC). Coordinates: DERIVED, approximate. */
export interface StationDef {
  id: string;
  name: string;
  aliases?: string[];
  lngLat: LngLat;
  /** ASSUMED approximate elevation (m) used to build the gradient profile. */
  elevation: number;
  major: boolean;
}

export const STATIONS: StationDef[] = [
  { id: 'DAR', name: 'Dar es Salaam', aliases: ['Tanzanite station'], lngLat: [39.2745, -6.8235], elevation: 15, major: true },
  { id: 'PUG', name: 'Pugu', lngLat: [39.095, -6.888], elevation: 120, major: false },
  { id: 'SOG', name: 'Soga', lngLat: [38.892, -6.8475], elevation: 110, major: false },
  { id: 'RUV', name: 'Ruvu', lngLat: [38.664, -6.793], elevation: 60, major: false },
  { id: 'NGE', name: 'Ngerengere', lngLat: [38.129, -6.718], elevation: 320, major: false },
  { id: 'MOR', name: 'Morogoro', aliases: ['Jakaya Kikwete station'], lngLat: [37.703, -6.807], elevation: 520, major: true },
  { id: 'MKA', name: 'Mkata', lngLat: [37.385, -6.766], elevation: 400, major: false },
  { id: 'KIL', name: 'Kilosa', lngLat: [36.99, -6.832], elevation: 490, major: false },
  { id: 'KID', name: 'Kidete', lngLat: [36.727, -6.628], elevation: 620, major: false },
  { id: 'GUL', name: 'Gulwe', lngLat: [36.405, -6.444], elevation: 750, major: false },
  { id: 'IGA', name: 'Igandu', aliases: ['Igunda'], lngLat: [35.95, -6.2], elevation: 1050, major: false },
  { id: 'DOD', name: 'Dodoma', aliases: ['Samia Suluhu Hassan station'], lngLat: [35.77, -6.18], elevation: 1120, major: true },
];

/** Waypoints between stations (west of each station id listed). Smoothed with a spline at load time. */
const WAYPOINTS: LngLat[] = [
  [39.2745, -6.8235], [39.24, -6.845], [39.2, -6.87], [39.14, -6.885],
  [39.095, -6.888], [39.04, -6.88], [38.96, -6.865],
  [38.892, -6.8475], [38.81, -6.825], [38.73, -6.805],
  [38.664, -6.793], [38.58, -6.76], [38.45, -6.73], [38.32, -6.715], [38.22, -6.71],
  [38.129, -6.718], [38.02, -6.75], [37.9, -6.79], [37.8, -6.81],
  [37.703, -6.807], [37.62, -6.79], [37.52, -6.77], [37.44, -6.765],
  [37.385, -6.766], [37.28, -6.79], [37.15, -6.81], [37.05, -6.825],
  [36.99, -6.832], [36.93, -6.78], [36.86, -6.72], [36.79, -6.67],
  [36.727, -6.628], [36.66, -6.58], [36.58, -6.53], [36.49, -6.48],
  [36.405, -6.444], [36.3, -6.4], [36.18, -6.33], [36.06, -6.26],
  [35.95, -6.2], [35.88, -6.185],
  [35.77, -6.18],
];

export const CORRIDOR_WAYPOINTS = WAYPOINTS;

/** Published travel distance Dar es Salaam - Dodoma, as reported in the press (about 444 km). */
export const PUBLISHED_DAR_DODOMA_KM = { value: 444, provenance: 'PUBLISHED' as Provenance, sourceId: 'wikipedia-tz-sgr' };

/** Network sections drawn on the map but not simulated in release 1. Geometry is schematic. */
export interface DisplaySection {
  id: string;
  name: string;
  status: SectionStatus;
  publishedLength?: string;
  sourceId?: string;
  coords: LngLat[];
}

export const DISPLAY_SECTIONS: DisplaySection[] = [
  {
    id: 'dod-mak', name: 'Dodoma - Makutupora (part of Morogoro - Makutupora)', status: 'operational',
    publishedLength: '422 km Morogoro - Makutupora (TRC listing, includes sidings)', sourceId: 'trc-about-sgr',
    coords: [[35.77, -6.18], [35.765, -6.1], [35.76, -6.04], [35.78, -5.98]],
  },
  {
    id: 'mak-tab', name: 'Makutupora - Tabora', status: 'construction',
    publishedLength: '294 km mainline / 368 km incl. loops', sourceId: 'wikipedia-tz-sgr',
    coords: [[35.78, -5.98], [35.2, -5.8], [34.84, -5.75], [34.48, -5.7], [33.8, -5.4], [32.8, -5.02]],
  },
  {
    id: 'tab-isa', name: 'Tabora - Isaka', status: 'construction',
    publishedLength: '130 km', sourceId: 'wikipedia-tz-sgr',
    coords: [[32.8, -5.02], [32.95, -4.4], [32.93, -3.9]],
  },
  {
    id: 'isa-mwz', name: 'Isaka - Mwanza', status: 'construction',
    publishedLength: '341 km (Ministry of Transport, 2026); other sources differ', sourceId: 'mot-budget-2026',
    coords: [[32.93, -3.9], [33.0, -3.3], [32.95, -2.9], [32.9, -2.52]],
  },
  {
    id: 'tab-kig', name: 'Tabora - Kigoma', status: 'planned',
    publishedLength: 'about 506 km', sourceId: 'wikipedia-tz-sgr',
    coords: [[32.8, -5.02], [31.5, -5.05], [30.4, -5.0], [29.63, -4.88]],
  },
];

/** Line speed restrictions (ASSUMED). Default line speed is the PUBLISHED 160 km/h design speed. */
export const LINE_SPEED_KMH = { value: 160, provenance: 'PUBLISHED' as Provenance, sourceId: 'wikipedia-tz-sgr' };
export const SPEED_RESTRICTIONS: { fromStation: string; toStation: string; kmh: number; reason: string }[] = [
  { fromStation: 'KIL', toStation: 'GUL', kmh: 120, reason: 'ASSUMED: curves in the Mkondoa valley' },
];
