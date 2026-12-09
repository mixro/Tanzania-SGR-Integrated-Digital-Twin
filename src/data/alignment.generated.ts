import type { LngLat } from '../engine/types';

/**
 * Written by `npm run fetch-alignment` (tools/fetch-osm-alignment.mjs).
 * null = no OSM geometry fetched yet; the approximate hand-traced waypoints in
 * corridor.ts are used instead.
 */
export const OSM_ALIGNMENT: { fetchedAt: string; coords: LngLat[] } | null = null;
