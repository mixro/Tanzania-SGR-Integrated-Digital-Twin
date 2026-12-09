import { CORRIDOR_WAYPOINTS, LINE_SPEED_KMH, SPEED_RESTRICTIONS, STATIONS, type StationDef } from '../data/corridor';
import { OSM_ALIGNMENT } from '../data/alignment.generated';
import { LinearRef, smooth } from './linearRef';

export interface Station extends StationDef {
  chainage: number; // m
}

/** The simulated corridor: geometry, stations by chainage, gradient and line speed. */
export class Corridor {
  readonly ref: LinearRef;
  readonly stations: Station[];
  private restrictions: { from: number; to: number; ms: number }[];

  constructor() {
    // Prefer OSM geometry when it has been fetched; otherwise the approximate waypoints, spline-smoothed.
    this.ref = new LinearRef(OSM_ALIGNMENT ? OSM_ALIGNMENT.coords : smooth(CORRIDOR_WAYPOINTS, 8));
    this.stations = STATIONS.map((s) => ({ ...s, chainage: this.ref.project(s.lngLat) }));
    this.stations[0].chainage = 0;
    this.stations[this.stations.length - 1].chainage = this.ref.length;
    const byId = (id: string) => this.stations.find((s) => s.id === id)!.chainage;
    this.restrictions = SPEED_RESTRICTIONS.map((r) => ({ from: byId(r.fromStation), to: byId(r.toStation), ms: r.kmh / 3.6 }));
  }

  get length(): number {
    return this.ref.length;
  }

  /** Elevation (m) by linear interpolation between ASSUMED station elevations. */
  elevationAt(ch: number): number {
    const st = this.stations;
    if (ch <= st[0].chainage) return st[0].elevation;
    for (let i = 0; i < st.length - 1; i++) {
      const a = st[i], b = st[i + 1];
      if (ch <= b.chainage) return a.elevation + ((ch - a.chainage) / (b.chainage - a.chainage)) * (b.elevation - a.elevation);
    }
    return st[st.length - 1].elevation;
  }

  /** Gradient as rise/run (positive = uphill towards Dodoma). */
  gradientAt(ch: number): number {
    return (this.elevationAt(ch + 50) - this.elevationAt(ch - 50)) / 100;
  }

  /** Line speed (m/s) at chainage. */
  lineSpeedAt(ch: number): number {
    let v = LINE_SPEED_KMH.value / 3.6;
    for (const r of this.restrictions) if (ch >= r.from && ch <= r.to) v = Math.min(v, r.ms);
    return v;
  }

  stationById(id: string): Station {
    const s = this.stations.find((x) => x.id === id);
    if (!s) throw new Error(`unknown station ${id}`);
    return s;
  }
}
