import type { Corridor } from './corridor';
import { feedAt } from './network';
import type { Snapshot } from './sim';
import type { LngLat } from './types';

/** Live state of the railway as map geometry: signalling blocks, dead overhead line and substations. */
type MapInput = Pick<Snapshot, 'network' | 'signalling'>;
export interface SystemLine { kind: 'occupied' | 'failed' | 'reserved' | 'dead'; fromCh: number; toCh: number; coords: LngLat[] }

const STEP_M = 500;

/** Alignment geometry between two chainages. */
export function lineBetween(c: Corridor, fromCh: number, toCh: number): LngLat[] {
  const inner = c.ref.coords.filter((_, i) => c.ref.chain[i] > fromCh && c.ref.chain[i] < toCh);
  return [c.ref.pointAt(fromCh).lngLat, ...inner, c.ref.pointAt(toCh).lngLat];
}

export function systemLines(c: Corridor, s: MapInput): SystemLine[] {
  const out: SystemLine[] = [];
  const add = (kind: SystemLine['kind'], fromCh: number, toCh: number) => out.push({ kind, fromCh, toCh, coords: lineBetween(c, fromCh, toCh) });
  // Dead line: stretches where no closed feeder of an available substation reaches
  let start: number | null = null;
  for (let ch = 0; ch < c.length; ch += STEP_M) {
    const dead = feedAt(s.network, ch) === null;
    if (dead && start === null) start = ch;
    if (!dead && start !== null) { add('dead', start, ch); start = null; }
  }
  if (start !== null) add('dead', start, c.length);
  for (const b of s.signalling.blocks) {
    if (b.failed) add('failed', b.fromCh, b.toCh);
    else if (b.occupiedBy.length > 0) add('occupied', b.fromCh, b.toCh);
    else if (b.reservedBy) add('reserved', b.fromCh, b.toCh);
  }
  return out;
}

export function systemPoints(c: Corridor, s: MapInput): { label: string; on: boolean; lngLat: LngLat }[] {
  return s.network.tps.map((t) => ({ label: t.available ? t.id : `${t.id} out`, on: t.available, lngLat: c.ref.pointAt(t.chainage).lngLat }));
}

/** Changes only when the drawn lines or points change. */
export const systemKey = (s: MapInput): string =>
  s.network.tps.map((t) => `${+t.available}${+t.feeders.A.closed}${+t.feeders.B.closed}`).join('') + '|' +
  s.signalling.blocks.map((b) => (b.failed ? 'f' : b.occupiedBy.length > 0 ? 'o' : b.reservedBy ? 'r' : '.')).join('');
