import { box, cyl, insulator, lathe, lattice, rod, tube, type Solid } from './geo';

/**
 * Traction substation (TPS) and trackside power equipment. The layout is ASSUMED and
 * simplified to one transformer. Local axes: +z faces the railway, x runs along it, y = 0 is ground.
 */
const GALV = '#a4adb2', PORC = '#7a3f28', CU = '#c07a45', TANK = '#8c989f';
export const PHASES = [-3, 0, 3];
/** Heights and positions shared by the equipment and by the energy-flow animation. */
export const TPS = { gridZ: -22, hvY: 6.2, breakerZ: -13, txZ: -4, busZ: 5, busY: 5.2, feedX: { A: -7, B: 7 }, gantryZ: 13 };

export const gridSolids = (): Solid[] => [
  ...[-7, 7].flatMap((x) => lattice([x, 0, TPS.gridZ], 12, 1.3, 0.7, GALV, 9, 0.055)),
  ...lattice([0, 11, TPS.gridZ], 0.8, 0.7, 0.7, GALV, 1, 0.03),
  ...[-0.35, 0.35].flatMap((z) => [rod([-7, 11.9, TPS.gridZ + z], [7, 11.9, TPS.gridZ + z], 0.06, GALV, { finish: 'metal' }), rod([-7, 11.2, TPS.gridZ + z], [7, 11.2, TPS.gridZ + z], 0.06, GALV, { finish: 'metal' })]),
  ...Array.from({ length: 14 }, (_, i) => rod([-7 + i, 11.2 + (i % 2) * 0.7, TPS.gridZ + 0.35], [-6 + i, 11.9 - (i % 2) * 0.7, TPS.gridZ + 0.35], 0.03, GALV, { finish: 'metal', seg: 4 })),
  ...PHASES.flatMap((x) => [
    ...insulator([x, 11.2, TPS.gridZ + 0.4], 1.7, 0.13, PORC, [0, -1, 0.25]),
    rod([x, 9.55, TPS.gridZ + 0.8], [x, TPS.hvY, TPS.breakerZ - 4], 0.022, '#8d959a', { finish: 'metal' }),
  ]),
];
/** Disconnector: two rotating posts per phase, gives a visible gap for safe working. */
export const disconnectorSolids = (): Solid[] => PHASES.flatMap((x) => [
  box(0.5, 0.25, 0.5, [x, 0.12, TPS.breakerZ - 3.4], '#bdb9af', { finish: 'matte' }), box(0.18, 2.6, 0.18, [x, 1.5, TPS.breakerZ - 3.4], GALV, { finish: 'metal' }),
  box(0.24, 0.16, 2.0, [x, 2.85, TPS.breakerZ - 3.4], GALV, { finish: 'metal' }),
  ...[-0.8, 0.8].flatMap((z) => insulator([x, 2.95, TPS.breakerZ - 3.4 + z], 2.6, 0.15, PORC)),
  rod([x, TPS.hvY - 0.55, TPS.breakerZ - 4.2], [x, TPS.hvY - 0.55, TPS.breakerZ - 2.6], 0.045, CU, { finish: 'metal' }),
  rod([x, TPS.hvY, TPS.breakerZ - 4], [x, TPS.hvY - 0.55, TPS.breakerZ - 4.2], 0.022, '#8d959a', { finish: 'metal' }),
]);
/** SF6 circuit breaker: live-tank poles on a common frame with the drive cabinet. */
export const hvBreakerSolids = (): Solid[] => [
  box(7.2, 0.22, 0.5, [0, 1.9, TPS.breakerZ], GALV, { finish: 'metal' }), box(0.9, 1.3, 0.7, [0, 1.15, TPS.breakerZ + 0.55], '#c9ced0'),
  ...[-2.6, 2.6].flatMap((x) => [box(0.22, 1.9, 0.22, [x, 0.95, TPS.breakerZ], GALV, { finish: 'metal' }), box(0.6, 0.25, 0.6, [x, 0.12, TPS.breakerZ], '#bdb9af', { finish: 'matte' })]),
  ...PHASES.flatMap((x) => [
    ...insulator([x, 2.0, TPS.breakerZ], 2.0, 0.17, PORC), cyl(0.2, 0.22, [x, 4.1, TPS.breakerZ], 'y', GALV, { finish: 'metal' }),
    ...insulator([x, 4.2, TPS.breakerZ], 1.8, 0.22, PORC), cyl(0.2, 0.14, [x, 6.05, TPS.breakerZ], 'y', GALV, { finish: 'metal' }),
    rod([x, TPS.hvY - 0.55, TPS.breakerZ - 2.6], [x, 6.1, TPS.breakerZ], 0.022, '#8d959a', { finish: 'metal' }),
  ]),
];
/** Oil-immersed traction transformer: tank, cooling radiators and fans, conservator, HV and MV bushings. */
export const transformerSolids = (): Solid[] => {
  const z = TPS.txZ, out: Solid[] = [
    box(7.6, 0.35, 5.4, [0, 0.17, z], '#bdb9af', { finish: 'matte' }), box(4.6, 2.9, 2.5, [0, 1.95, z], TANK, { chamfer: 0.06 }), box(4.9, 0.14, 2.8, [0, 3.45, z], '#7d8990'),
    cyl(0.42, 3.2, [-0.5, 4.75, z - 0.95], 'x', TANK, { seg: 28 }), rod([-1.6, 3.5, z - 0.95], [-1.6, 4.5, z - 0.95], 0.07, TANK), rod([0.7, 3.5, z - 0.95], [0.7, 4.5, z - 0.95], 0.07, TANK),
    cyl(0.055, 0.7, [0.9, 3.95, z - 0.95], 'x', '#c23b2c'), box(0.8, 1.3, 0.35, [2.0, 1.6, z + 1.42], '#c9ced0'), box(0.5, 0.3, 0.02, [-1.2, 2.3, z + 1.27], '#e8b30c', { chamfer: 0 }),
  ];
  for (let i = -2; i <= 2; i++) out.push(box(0.09, 2.6, 0.14, [i * 0.95, 1.95, z + 1.29], '#7d8990', { chamfer: 0.01 }), box(0.09, 2.6, 0.14, [i * 0.95, 1.95, z - 1.29], '#7d8990', { chamfer: 0.01 }));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 12; i++) out.push(box(1.05, 2.3, 0.05, [s * 3.05, 1.85, z - 1.1 + i * 0.2], '#98a4aa', { chamfer: 0.012 }));
    out.push(cyl(0.09, 2.5, [s * 2.72, 2.95, z], 'z', TANK), cyl(0.09, 2.5, [s * 2.72, 0.78, z], 'z', TANK), cyl(0.42, 0.12, [s * 3.7, 2.3, z - 0.55], 'x', '#2b3135', { seg: 28 }), cyl(0.42, 0.12, [s * 3.7, 2.3, z + 0.55], 'x', '#2b3135', { seg: 28 }));
  }
  for (const x of [-1.5, 1.5]) out.push(...insulator([x, 3.5, z - 0.5], 2.2, 0.17, PORC, [0, 1, -0.18]), cyl(0.03, 0.3, [x, 5.8, z - 0.92], 'y', CU, { finish: 'metal' }));
  for (const x of [-1.4, 0, 1.4]) out.push(...insulator([x, 3.5, z + 0.75], 0.75, 0.11, PORC, [0, 1, 0.2]), cyl(0.03, 0.2, [x, 4.32, z + 0.92], 'y', CU, { finish: 'metal' }));
  for (const x of [-3, 3]) out.push(tube([[x, 6.1, TPS.breakerZ], [x * 0.75, 5.9, (TPS.breakerZ + z) / 2 - 0.5], [x * 0.5, 5.95, z - 0.92]], 0.022, '#8d959a', { finish: 'metal' }));
  return out;
};
/** 25 kV busbars and support frame between the transformer and the feeder breakers. */
export const busbarSolids = (): Solid[] => [
  ...[-9, 0, 9].flatMap((x) => [box(0.2, 4.2, 0.2, [x, 2.1, TPS.busZ - 1], GALV, { finish: 'metal' }), box(0.2, 4.2, 0.2, [x, 2.1, TPS.busZ + 1], GALV, { finish: 'metal' }), box(0.18, 0.18, 2.4, [x, 4.25, TPS.busZ], GALV, { finish: 'metal' }), ...insulator([x, 4.35, TPS.busZ - 0.6], 0.7, 0.1, PORC), ...insulator([x, 4.35, TPS.busZ + 0.6], 0.7, 0.1, PORC)]),
  cyl(0.05, 18.6, [0, TPS.busY - 0.1, TPS.busZ - 0.6], 'x', CU, { finish: 'metal' }), cyl(0.05, 18.6, [0, TPS.busY - 0.1, TPS.busZ + 0.6], 'x', CU, { finish: 'metal' }),
  tube([[-1.4, 4.42, TPS.txZ + 0.92], [-1.4, 5.4, 0], [-1.4, TPS.busY - 0.1, TPS.busZ - 0.6]], 0.03, CU, { finish: 'metal' }),
  tube([[1.4, 4.42, TPS.txZ + 0.92], [1.4, 5.4, 0], [1.4, TPS.busY - 0.1, TPS.busZ + 0.6]], 0.03, '#4c7fa8', { finish: 'metal' }),
];
/** One 25 kV vacuum feeder breaker, two poles (catenary and negative feeder). Position it at x = feedX. */
export const feederSolids = (): Solid[] => [
  box(1.8, 0.2, 1.1, [0, 0.1, TPS.busZ + 3.2], '#bdb9af', { finish: 'matte' }), box(1.3, 1.9, 0.75, [0, 1.15, TPS.busZ + 3.2], '#c9ced0'), box(0.5, 0.35, 0.02, [0, 1.5, TPS.busZ + 3.59], '#e8b30c', { chamfer: 0 }),
  ...[-0.4, 0.4].flatMap((x) => [...insulator([x, 2.1, TPS.busZ + 3.2], 0.8, 0.13, PORC), cyl(0.13, 0.7, [x, 3.3, TPS.busZ + 3.2], 'y', '#c9ced0', { finish: 'ceramic' }), cyl(0.09, 0.1, [x, 3.7, TPS.busZ + 3.2], 'y', CU, { finish: 'metal' })]),
  tube([[-0.4, TPS.busY - 0.1, TPS.busZ - 0.6], [-0.4, 5.3, TPS.busZ + 1.5], [-0.4, 3.7, TPS.busZ + 3.2]], 0.02, CU, { finish: 'metal' }),
  tube([[0.4, TPS.busY - 0.1, TPS.busZ + 0.6], [0.4, 5.1, TPS.busZ + 1.9], [0.4, 3.7, TPS.busZ + 3.2]], 0.02, '#4c7fa8', { finish: 'metal' }),
];
/** Outgoing gantry where the feeders leave for the overhead line. */
export const outgoingSolids = (): Solid[] => [-7, 7].flatMap((x) => [
  box(0.3, 8, 0.3, [x - 1.2, 4, TPS.gantryZ], GALV, { finish: 'metal' }), box(0.3, 8, 0.3, [x + 1.2, 4, TPS.gantryZ], GALV, { finish: 'metal' }), box(3, 0.26, 0.26, [x, 8, TPS.gantryZ], GALV, { finish: 'metal' }),
  ...insulator([x - 0.4, 7.9, TPS.gantryZ], 0.7, 0.1, PORC, [0, -1, 0]), ...insulator([x + 0.4, 7.9, TPS.gantryZ], 0.7, 0.1, PORC, [0, -1, 0]),
  tube([[x - 0.4, 3.15, TPS.busZ + 3.3], [x - 0.4, 5.4, TPS.busZ + 5.4], [x - 0.4, 7.15, TPS.gantryZ]], 0.02, CU, { finish: 'metal' }), tube([[x + 0.4, 3.15, TPS.busZ + 3.3], [x + 0.4, 5.4, TPS.busZ + 5.4], [x + 0.4, 7.15, TPS.gantryZ]], 0.02, '#4c7fa8', { finish: 'metal' }),
]);
export const controlRoomSolids = (): Solid[] => [
  box(6, 3.3, 4, [-13, 1.65, 4], '#e6dfcf', { finish: 'matte', chamfer: 0.03 }), box(6.8, 0.28, 4.8, [-13, 3.42, 4], '#8a4a35', { finish: 'matte' }),
  box(1.0, 2.1, 0.08, [-11.4, 1.05, 6.02], '#3f5a68'), box(1.6, 0.9, 0.08, [-14, 2.0, 6.02], '#2b3f4a', { finish: 'ceramic' }), box(0.9, 0.7, 0.45, [-9.75, 2.4, 3.4], '#d9dddf'), cyl(0.05, 5, [-15.6, 5.5, 2.6], 'y', GALV, { finish: 'metal' }),
];
export const returnSolids = (): Solid[] => [
  tube([[0, 4.42, TPS.txZ + 0.92], [0.1, 4.9, TPS.txZ + 2.2], [0.1, 2.5, TPS.txZ + 3], [0.1, 0.35, TPS.txZ + 3.4]], 0.035, '#3f4d3c', { finish: 'rubber' }),
  box(0.7, 0.18, 14, [0.1, 0.09, TPS.txZ + 10.2], '#a9a59b', { finish: 'matte' }), box(1.2, 1.0, 0.7, [0.1, 0.5, TPS.gantryZ + 0.6], '#c9ced0'),
];
export const fenceSolids = (): Solid[] => {
  const out: Solid[] = [], x = 18, z0 = -25, z1 = 15.5;
  const run = (a: [number, number], b: [number, number]) => {
    const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3);
    for (let i = 0; i < n; i++) out.push(box(0.07, 2.2, 0.07, [a[0] + ((b[0] - a[0]) * i) / n, 1.1, a[1] + ((b[1] - a[1]) * i) / n], GALV, { chamfer: 0 }));
    for (const y of [0.25, 0.7, 1.15, 1.6, 2.1]) out.push(rod([a[0], y, a[1]], [b[0], y, b[1]], 0.018, GALV, { seg: 4 }));
  };
  run([-x, z0], [x, z0]); run([x, z0], [x, z1]); run([x, z1], [-x, z1]); run([-x, z1], [-x, z0]);
  out.push(box(2 * x, 0.1, z1 - z0, [0, 0, (z0 + z1) / 2], '#b5afa3', { finish: 'matte', chamfer: 0 }));
  return out;
};
const shift = (solids: Solid[], x: number) => { solids.forEach((s) => s.geo.translate(x, 0, 0)); return solids; };
/** The whole substation as one low-cost model for the line view. */
export const substationSolids = () => [fenceSolids(), gridSolids(), disconnectorSolids(), hvBreakerSolids(), transformerSolids(), busbarSolids(), shift(feederSolids(), TPS.feedX.A), shift(feederSolids(), TPS.feedX.B), outgoingSolids(), controlRoomSolids(), returnSolids()];

/** Autotransformer station: one AT, its breaker and the three connections (catenary, rail, feeder). */
export const atTankSolids = (): Solid[] => [
  box(3.4, 0.25, 2.8, [0, 0.12, 0], '#bdb9af', { finish: 'matte' }), box(2.1, 2.0, 1.4, [0, 1.3, 0], TANK, { chamfer: 0.05 }), box(2.3, 0.1, 1.6, [0, 2.35, 0], '#7d8990'), cyl(0.24, 1.5, [0, 3.1, -0.55], 'x', TANK), rod([-0.4, 2.4, -0.55], [-0.4, 2.95, -0.55], 0.05, TANK),
  ...[-1, 1].flatMap((s) => Array.from({ length: 7 }, (_, i) => box(0.55, 1.5, 0.045, [s * 1.36, 1.3, -0.55 + i * 0.18], '#98a4aa', { chamfer: 0.01 }))),
  ...[-0.65, 0, 0.65].flatMap((x) => [...insulator([x, 2.4, 0.35], 0.75, 0.1, PORC), cyl(0.03, 0.15, [x, 3.2, 0.35], 'y', CU, { finish: 'metal' })]),
];
export const atSiteSolids = () => [atTankSolids(), box(2.2, 2.4, 1.8, [4, 1.2, 0], '#d9d2c1', { finish: 'matte' }), box(2.5, 0.18, 2.1, [4, 2.48, 0], '#8a4a35', { finish: 'matte' }), lathe([[0, 0], [5.4, 0], [5.4, 0.06], [0, 0.06]], [1.5, 0, 0], '#b5afa3', { finish: 'matte', seg: 4 })];
