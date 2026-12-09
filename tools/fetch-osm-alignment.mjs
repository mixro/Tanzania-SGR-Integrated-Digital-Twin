#!/usr/bin/env node
/**
 * Fetch the SGR centreline Dar es Salaam - Dodoma from OpenStreetMap (Overpass API),
 * stitch the ways into one chain, simplify it, and write src/data/alignment.generated.ts.
 *
 *   npm run fetch-alignment
 *
 * Needs network access to an Overpass endpoint (set OVERPASS_URL to use a mirror).
 * The result is DERIVED data: OSM is community-mapped and not a surveyed TRC alignment.
 * OSM data (c) OpenStreetMap contributors, ODbL 1.0.
 */
import { writeFileSync } from 'node:fs';

const OVERPASS = process.env.OVERPASS_URL ?? 'https://overpass-api.de/api/interpreter';
const BBOX = '-7.2,35.6,-5.9,39.35'; // south,west,north,east around Dar es Salaam - Dodoma
const DAR = [39.2745, -6.8235];
const DODOMA = [35.77, -6.18];

const query = `[out:json][timeout:120];
(
  way["railway"="rail"]["gauge"="1435"](${BBOX});
  way["railway"="rail"]["name"~"SGR|Standard Gauge",i](${BBOX});
);
out geom;`;

const res = await fetch(OVERPASS, { method: 'POST', body: new URLSearchParams({ data: query }) });
if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
const json = await res.json();
const ways = json.elements.filter((e) => e.type === 'way' && e.geometry?.length > 1).map((w) => w.geometry.map((g) => [g.lon, g.lat]));
console.log(`fetched ${ways.length} ways`);

const R = 6371008.8, rad = (d) => (d * Math.PI) / 180;
const dist = (a, b) => {
  const h = Math.sin(rad(b[1] - a[1]) / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(rad(b[0] - a[0]) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

// Greedy stitch from the way nearest Dar es Salaam towards Dodoma, joining endpoints within 300 m.
const pool = ways.slice();
const nearest = (p) => {
  let best = { i: -1, rev: false, d: Infinity };
  pool.forEach((w, i) => {
    const d0 = dist(p, w[0]), d1 = dist(p, w[w.length - 1]);
    if (d0 < best.d) best = { i, rev: false, d: d0 };
    if (d1 < best.d) best = { i, rev: true, d: d1 };
  });
  return best;
};
let first = nearest(DAR);
let chain = [];
let start = pool.splice(first.i, 1)[0];
chain = first.rev ? start.slice().reverse() : start.slice();
for (;;) {
  const tail = chain[chain.length - 1];
  if (dist(tail, DODOMA) < 1500) break;
  const n = nearest(tail);
  if (n.i < 0 || n.d > 300) {
    console.warn(`gap of ${Math.round(n.d)} m at ${tail}; stopping. Check the result.`);
    break;
  }
  const w = pool.splice(n.i, 1)[0];
  chain.push(...(n.rev ? w.slice().reverse() : w).slice(1));
}

// Drop points closer than 20 m to the previous one
const simplified = chain.filter((p, i) => i === 0 || dist(p, chain[i - 1]) > 20);
const length = simplified.reduce((s, p, i) => (i ? s + dist(simplified[i - 1], p) : 0), 0);
console.log(`chain: ${simplified.length} points, ${(length / 1000).toFixed(1)} km`);
if (length < 350_000) console.warn('Chain looks too short: the corridor is about 444 km. Review before committing.');

const out = `import type { LngLat } from '../engine/types';

/**
 * Written by \`npm run fetch-alignment\` (tools/fetch-osm-alignment.mjs).
 * OpenStreetMap geometry (c) OpenStreetMap contributors, ODbL 1.0. DERIVED, not surveyed.
 */
export const OSM_ALIGNMENT: { fetchedAt: string; coords: LngLat[] } | null = {
  fetchedAt: '${new Date().toISOString().slice(0, 10)}',
  coords: ${JSON.stringify(simplified.map((p) => [+p[0].toFixed(6), +p[1].toFixed(6)]))},
};
`;
writeFileSync(new URL('../src/data/alignment.generated.ts', import.meta.url), out);
console.log('wrote src/data/alignment.generated.ts');
