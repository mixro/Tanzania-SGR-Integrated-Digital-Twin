import type { LngLat } from './types';

const R = 6371008.8; // mean Earth radius, m
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

export function haversine(a: LngLat, b: LngLat): number {
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function bearing(a: LngLat, b: LngLat): number {
  const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1]));
  const x = Math.cos(rad(a[1])) * Math.sin(rad(b[1])) - Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

/** Centripetal-ish uniform Catmull-Rom densification so trains follow curves, not straight chords. */
export function smooth(points: LngLat[], samplesPerSegment = 8): LngLat[] {
  if (points.length < 3) return points.slice();
  const out: LngLat[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    for (let s = 0; s < samplesPerSegment; s++) {
      const t = s / samplesPerSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

/**
 * Linear reference: maps chainage (metres from the Dar es Salaam end) to a
 * position and heading on the alignment geometry.
 */
export class LinearRef {
  readonly coords: LngLat[];
  readonly chain: number[];
  readonly length: number;

  constructor(coords: LngLat[]) {
    if (coords.length < 2) throw new Error('alignment needs at least two points');
    this.coords = coords;
    this.chain = [0];
    for (let i = 1; i < coords.length; i++) this.chain.push(this.chain[i - 1] + haversine(coords[i - 1], coords[i]));
    this.length = this.chain[this.chain.length - 1];
  }

  private segmentAt(ch: number): number {
    let lo = 0;
    let hi = this.chain.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.chain[mid] <= ch) lo = mid;
      else hi = mid;
    }
    return lo;
  }

  /** Position and bearing (degrees, direction of increasing chainage). */
  pointAt(chainage: number): { lngLat: LngLat; bearing: number } {
    const ch = Math.min(Math.max(chainage, 0), this.length);
    const i = this.segmentAt(ch);
    const a = this.coords[i];
    const b = this.coords[Math.min(i + 1, this.coords.length - 1)];
    const segLen = this.chain[Math.min(i + 1, this.chain.length - 1)] - this.chain[i];
    const t = segLen > 0 ? (ch - this.chain[i]) / segLen : 0;
    return { lngLat: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], bearing: bearing(a, b) };
  }

  /** Chainage of the closest point on the line to p (projection onto each segment, planar approx). */
  project(p: LngLat): number {
    let best = Infinity;
    let bestCh = 0;
    const k = Math.cos(rad(p[1]));
    for (let i = 0; i < this.coords.length - 1; i++) {
      const a = this.coords[i];
      const b = this.coords[i + 1];
      const ax = a[0] * k, ay = a[1], bx = b[0] * k, by = b[1], px = p[0] * k, py = p[1];
      const dx = bx - ax, dy = by - ay;
      const L2 = dx * dx + dy * dy;
      const t = L2 > 0 ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / L2)) : 0;
      const qx = ax + t * dx, qy = ay + t * dy;
      const d = (px - qx) ** 2 + (py - qy) ** 2;
      if (d < best) {
        best = d;
        bestCh = this.chain[i] + t * (this.chain[i + 1] - this.chain[i]);
      }
    }
    return bestCh;
  }

  /** Radius of curvature (m) near a chainage, from three points 200 m apart. Infinity on straight track. */
  radiusAt(chainage: number): number {
    const a = this.pointAt(chainage - 200).lngLat;
    const b = this.pointAt(chainage).lngLat;
    const c = this.pointAt(chainage + 200).lngLat;
    const ab = haversine(a, b), bc = haversine(b, c), ca = haversine(c, a);
    const s = (ab + bc + ca) / 2;
    const area = Math.sqrt(Math.max(0, s * (s - ab) * (s - bc) * (s - ca)));
    if (area < 1e-3) return Infinity;
    return (ab * bc * ca) / (4 * area);
  }
}
