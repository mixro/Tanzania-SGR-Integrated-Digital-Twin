import { box, cyl, lattice, plate, rod, sphere, type Solid } from './geo';
import { FORMATION, RAIL_Z, TRACK } from './Track';

/** Signalling, telecom and scenery parts. y = 0 is top of rail for track parts and ground for the others. */
const GALV = '#a4adb2', SLEEPER_Y = -TRACK.railH;

/** Eurobalise: transponder between the rails that tells the train exactly where it is. */
export const baliseSolids = (): Solid[] => [box(0.36, 0.05, 0.48, [0, SLEEPER_Y + 0.05, 0], '#e8b30c', { chamfer: 0.015 }), box(0.2, 0.012, 0.3, [0, SLEEPER_Y + 0.08, 0], '#23272a', { chamfer: 0 }), box(0.44, 0.04, 0.12, [0, SLEEPER_Y + 0.01, 0.32], '#3a4044'), box(0.44, 0.04, 0.12, [0, SLEEPER_Y + 0.01, -0.32], '#3a4044')];
/** Axle-counter head: a transmitter and receiver pair clamped on the rail web. */
export const axleCounterSolids = (): Solid[] => [
  ...[-0.1, 0.1].flatMap((x) => [box(0.14, 0.13, 0.05, [x, -0.09, RAIL_Z - 0.075], '#f2c313', { chamfer: 0.012 }), box(0.12, 0.09, 0.06, [x, -0.1, RAIL_Z + 0.085], '#23272a', { chamfer: 0.012 })]),
  box(0.4, 0.03, 0.26, [0, SLEEPER_Y - 0.012, RAIL_Z], '#5a6166', { finish: 'metal' }),
  rod([0.1, -0.13, RAIL_Z + 0.1], [0.3, -0.3, 1.5], 0.014, '#17191a', { finish: 'rubber' }), rod([-0.1, -0.13, RAIL_Z + 0.1], [0.26, -0.3, 1.5], 0.014, '#17191a', { finish: 'rubber' }),
  box(0.35, 0.55, 0.25, [0.32, -0.2, 1.68], '#8b949a'),
];
/** ETCS stop marker: blue board with a yellow arrow pointing at its track (seen from the -x side). */
export const markerSolids = (): Solid[] => [
  cyl(0.05, 3.1, [0, 1.1, 0], 'y', GALV, { finish: 'metal' }), box(0.4, 0.4, 0.4, [0, FORMATION + 0.2, 0], '#bdb9af', { finish: 'matte' }), box(0.05, 0.95, 0.95, [-0.05, 2.25, 0], '#1b56a8', { chamfer: 0.008 }),
  plate([[-0.34, -0.09], [0.02, -0.09], [0.02, -0.28], [0.36, 0], [0.02, 0.28], [0.02, 0.09], [-0.34, 0.09]], 0.02, [-0.085, 2.25, 0], '#f2c313', { rot: [0, Math.PI / 2, 0] }),
];
/** GSM-R base station: lattice tower, sector antennas, microwave dish and equipment cabinets. */
export const BTS_H = 32;
export const btsSolids = (): Solid[] => [
  box(3, 0.4, 3, [0, 0.2, 0], '#bdb9af', { finish: 'matte' }), ...lattice([0, 0.4, 0], BTS_H, 2.1, 0.7, '#c9ced0', 16, 0.05),
  ...[0, 1, 2].flatMap((k) => { const a = (k / 3) * Math.PI * 2, x = Math.cos(a) * 0.75, z = Math.sin(a) * 0.75; return [box(0.14, 2.0, 0.28, [x, BTS_H - 0.6, z], '#eef0f1', { rot: [0, -a, 0] }), rod([x * 0.4, BTS_H - 0.4, z * 0.4], [x, BTS_H - 0.4, z], 0.03, GALV)]; }),
  cyl(0.45, 0.22, [0.6, BTS_H - 5, 0], 'x', '#eef0f1', { seg: 28 }), cyl(0.02, 2.4, [0, BTS_H + 1.6, 0], 'y', GALV, { finish: 'metal' }), sphere(0.1, [0, BTS_H + 0.7, 0], '#ff2a1a', { finish: 'glow' }),
  box(1.6, 1.9, 0.9, [3, 1.1, 0], '#d9dddf'), box(1.0, 1.6, 0.8, [3, 0.95, 1.6], '#c9ced0'), box(4.4, 0.16, 4, [2.4, 0.08, 0.6], '#b5afa3', { finish: 'matte' }),
];
/** Electric point machine with its drive and detection rods. */
export const pointMachineSolids = (): Solid[] => [
  box(1.15, 0.28, 0.5, [0, -0.08, 0], '#5b666d', { chamfer: 0.04 }), box(1.05, 0.05, 0.44, [0, 0.08, 0], '#4a545a'), box(0.2, 0.1, 0.12, [-0.4, 0.12, 0], '#e8b30c'), box(2.0, 0.08, 0.7, [0, -0.25, 0], '#3a4044', { finish: 'metal' }),
];
export const neutralBoardSolids = (): Solid[] => [
  cyl(0.05, 3.6, [0, 1.3, 0], 'y', GALV, { finish: 'metal' }), box(0.04, 0.9, 0.9, [-0.05, 2.6, 0], '#1b56a8', { rot: [Math.PI / 4, 0, 0], chamfer: 0.008 }), box(0.02, 0.14, 0.6, [-0.085, 2.75, 0], '#ffffff', { chamfer: 0 }), box(0.02, 0.34, 0.14, [-0.085, 2.5, -0.23], '#ffffff', { chamfer: 0 }), box(0.02, 0.34, 0.14, [-0.085, 2.5, 0.23], '#ffffff', { chamfer: 0 }),
];

// ---------- Vegetation ----------
const blob = (r: number, x: number, y: number, z: number, c: string, sy: number) => { const s = sphere(r, [0, 0, 0], c, { finish: 'matte' }); s.geo.scale(1, sy, 1); s.geo.translate(x, y, z); return s; };
export const acacia = (): Solid[] => [
  rod([0, 0, 0], [0.25, 2.6, 0.1], 0.17, '#5d4632', { finish: 'matte' }), rod([0.2, 2.2, 0.1], [-1.5, 4.4, 0.4], 0.09, '#5d4632', { finish: 'matte' }), rod([0.25, 2.5, 0.1], [1.7, 4.5, -0.5], 0.09, '#5d4632', { finish: 'matte' }), rod([0.25, 2.5, 0.1], [0.3, 4.6, 1.4], 0.07, '#5d4632', { finish: 'matte' }),
  blob(2.1, -1.5, 4.8, 0.4, '#5f7233', 0.24), blob(2.3, 1.6, 4.9, -0.5, '#6b7d3a', 0.22), blob(1.9, 0.3, 5.1, 1.3, '#667836', 0.24), blob(1.7, 0.1, 5.2, -1.2, '#5a6d30', 0.24),
];
export const baobab = (): Solid[] => [
  cyl(1.15, 5.2, [0, 2.6, 0], 'y', '#8f7d6b', { r2: 0.8, seg: 14, finish: 'matte' }),
  ...[0, 1, 2, 3, 4, 5].flatMap((k) => { const a = k * 1.05, x = Math.cos(a), z = Math.sin(a); return [rod([x * 0.4, 4.9, z * 0.4], [x * 2.6, 7.2, z * 2.6], 0.22, '#8f7d6b', { finish: 'matte' }), blob(1.1, x * 2.8, 7.5, z * 2.8, '#66773a', 0.6)]; }),
];
export const bush = (): Solid[] => [blob(0.8, 0, 0.45, 0, '#76803f', 0.75), blob(0.6, 0.7, 0.35, 0.3, '#69743a', 0.75), blob(0.55, -0.5, 0.35, 0.5, '#838a4a', 0.75)];
