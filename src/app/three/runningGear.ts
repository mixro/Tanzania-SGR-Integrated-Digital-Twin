import { MECH } from '../../data/consist';
import { box, cyl, lathe, plate, rod, spring, tube, wheel, type Solid } from './geo';

/**
 * Bogie and pantograph parts. Generic bolsterless bogie with inside frame members, air
 * suspension and frame-mounted motors: proportions are ASSUMED, not a manufacturer drawing.
 * Origin: bogie centre at top of rail. x is along the track.
 */
export const WB = 2.5; // wheelbase, m
export const R = MECH.wheelDiameterM.value / 2;
const FRAME = '#4b555c', DARK = '#2a3034', STEEL = '#8b9298';

export const wheelsetSolids = (): Solid[] => [
  cyl(0.085, 2.1, [0, 0, 0], 'z', STEEL, { finish: 'metal' }),
  wheel(R, 0.76), wheel(R, -0.76),
];
/** Brake discs on the axle (trailer bogies carry them between the wheels). */
export const discSolids = (): Solid[] => [-0.34, 0.34].flatMap((z) => [
  cyl(0.32, 0.03, [0, 0, z - 0.035], 'z', '#a5abaf', { finish: 'metal', seg: 36 }),
  cyl(0.32, 0.03, [0, 0, z + 0.035], 'z', '#a5abaf', { finish: 'metal', seg: 36 }),
  cyl(0.16, 0.12, [0, 0, z], 'z', DARK, { finish: 'metal' }),
]);
export const gearSolids = (): Solid[] => [cyl(0.27, 0.1, [0, 0, 0.28], 'z', '#b0853a', { finish: 'metal', seg: 36 })];

/** Fabricated H frame: two dropped side beams joined by cross tubes. */
export const frameSolids = (): Solid[] => [
  ...[-1, 1].map((s) => plate([[-1.62, 0.72], [-1.55, 0.88], [-0.75, 0.9], [-0.55, 0.66], [0.55, 0.66], [0.75, 0.9], [1.55, 0.88], [1.62, 0.72], [0.8, 0.68], [0.5, 0.42], [-0.5, 0.42], [-0.8, 0.68]], 0.2, [0, 0, s * 1.02], FRAME)),
  cyl(0.1, 2.0, [-0.24, 0.6, 0], 'z', FRAME, { finish: 'paint' }),
  cyl(0.1, 2.0, [0.24, 0.6, 0], 'z', FRAME, { finish: 'paint' }),
  box(0.5, 0.12, 0.5, [0, 0.72, 0], FRAME),
];
export const axleBoxSolids = (): Solid[] => [-1, 1].flatMap((sx) => [-1, 1].flatMap((s) => [
  cyl(0.17, 0.24, [sx * WB / 2, R, s * 1.02], 'z', '#39434a', { finish: 'paint', seg: 28 }),
  cyl(0.12, 0.03, [sx * WB / 2, R, s * 1.155], 'z', '#aab1b5', { finish: 'metal', seg: 28 }),
  ...[0, 1, 2, 3].map((k) => cyl(0.014, 0.02, [sx * WB / 2 + Math.cos(k * 1.571 + 0.78) * 0.09, R + Math.sin(k * 1.571 + 0.78) * 0.09, s * 1.178], 'z', '#4d5358', { finish: 'metal', seg: 6 })),
  // trailing arm to the frame
  plate([[0, -0.09], [0.55, -0.02], [0.62, 0.08], [0, 0.12]].map(([x, y]) => [x * -sx, y] as [number, number]).reverse(), 0.1, [sx * WB / 2, R + 0.03, s * 1.02], '#39434a'),
]));
export const primarySolids = (): Solid[] => [-1, 1].flatMap((sx) => [-1, 1].flatMap((s) => [
  spring([sx * WB / 2, R + 0.18, s * 1.02], 0.1, 0.26, 4, 0.021, '#d8a01c'),
  cyl(0.12, 0.03, [sx * WB / 2, R + 0.17, s * 1.02], 'y', DARK),
  rod([sx * (WB / 2 + 0.24), R + 0.05, s * 1.12], [sx * (WB / 2 + 0.24), R + 0.45, s * 1.12], 0.035, '#1d2225', { finish: 'metal' }),
]));
/** Air springs that carry the car body, with yaw dampers. */
export const airSpringSolids = (): Solid[] => [-1, 1].flatMap((s) => [
  lathe([[0, 0], [0.24, 0], [0.29, 0.05], [0.3, 0.11], [0.27, 0.16], [0.29, 0.2], [0.26, 0.25], [0, 0.26]], [0, 0.68, s * 1.02], '#1a1d1f', { finish: 'rubber', seg: 32 }),
  cyl(0.25, 0.03, [0, 0.955, s * 1.02], 'y', STEEL, { finish: 'metal', seg: 32 }),
  cyl(0.055, 0.75, [0.55, 0.8, s * 1.28], 'x', '#c23b2c', { finish: 'metal' }),
  cyl(0.03, 0.5, [1.1, 0.8, s * 1.28], 'x', '#cfd5d8', { finish: 'metal' }),
]);
export const motorSolids = (): Solid[] => [-1, 1].flatMap((sx) => [
  cyl(0.29, 0.72, [sx * 0.66, R + 0.05, sx * -0.2], 'z', '#2f6f8f', { seg: 32 }),
  ...[-3, -2, -1, 0, 1, 2, 3].map((k) => cyl(0.305, 0.02, [sx * 0.66, R + 0.05, sx * -0.2 + k * 0.09], 'z', '#24566f', { seg: 32 })),
  cyl(0.18, 0.06, [sx * 0.66, R + 0.05, sx * -0.59], 'z', STEEL, { finish: 'metal' }),
  box(0.26, 0.16, 0.24, [sx * 0.66, R + 0.36, sx * -0.2], '#24566f'),
  tube([[sx * 0.66, R + 0.43, sx * -0.2], [sx * 0.5, 0.98, sx * -0.3], [sx * 0.15, 1.08, sx * -0.4]], 0.028, '#d4622a', { finish: 'rubber' }),
]);
export const gearboxSolids = (): Solid[] => [-1, 1].map((sx) => plate(
  [[-0.32, -0.3], [0.32, -0.3], [0.36, 0], [0.32, 0.3], [-0.15, 0.36], [-0.78, 0.28], [-0.84, 0], [-0.74, -0.2]].map(([x, y]) => [x * sx, y] as [number, number]),
  0.18, [sx * WB / 2, R + 0.02, sx * 0.28], '#5c6a72'));
export const brakeSolids = (motored: boolean): Solid[] => [-1, 1].flatMap((sx) => (motored ? [-0.6, 0.6] : [-0.34, 0.34]).flatMap((z) => [
  box(0.3, 0.2, 0.28, [sx * (WB / 2 - 0.5), R + 0.3, z], '#8a2f24'),
  box(0.3, 0.2, 0.035, [sx * (WB / 2 - 0.27), R + 0.08, z - 0.075], '#33383b', { finish: 'matte' }),
  box(0.3, 0.2, 0.035, [sx * (WB / 2 - 0.27), R + 0.08, z + 0.075], '#33383b', { finish: 'matte' }),
]));
/** Traction rod that carries pulling and braking force to the body. */
export const tractionRodSolids = (): Solid[] => [
  cyl(0.13, 0.4, [0, 0.9, 0], 'y', STEEL, { finish: 'metal' }),
  rod([-0.7, 0.55, 0.1], [0, 0.72, 0.1], 0.045, '#c7a22b'),
  rod([0.7, 0.55, -0.1], [0, 0.72, -0.1], 0.045, '#c7a22b'),
];

// ---------- Pantograph (origin: top of the roof) ----------
export const PANTO = { low: 1.75, up: 1.95, base: 0.42 };
export const pantoBase = (): Solid[] => [
  ...[-0.75, 0.75].flatMap((x) => [-0.55, 0.55].map((z) => lathe([[0, 0], [0.09, 0], [0.05, 0.04], [0.09, 0.09], [0.05, 0.13], [0.09, 0.18], [0.05, 0.22], [0.07, 0.28], [0, 0.28]], [x, 0, z], '#7a3f28', { finish: 'ceramic', seg: 16 }))),
  ...[-0.55, 0.55].map((z) => box(1.75, 0.07, 0.08, [0, 0.32, z], '#a3362a')),
  ...[-0.75, 0.05, 0.75].map((x) => box(0.08, 0.07, 1.15, [x, 0.32, 0], '#a3362a')),
  cyl(0.05, 0.9, [0.75, PANTO.base, 0], 'z', STEEL, { finish: 'metal' }),
  cyl(0.09, 0.5, [0.1, 0.42, 0.25], 'x', '#1d2225', { finish: 'rubber' }),
];
/** Lower arm: pivots at the origin and extends towards -x. */
export const pantoLower = (): Solid[] => [
  rod([0, 0, 0], [-PANTO.low, 0, 0], 0.055, '#a3362a'),
  rod([0.05, -0.1, 0.12], [-PANTO.low + 0.1, -0.08, 0.05], 0.018, STEEL, { finish: 'metal' }),
  cyl(0.06, 0.4, [-PANTO.low, 0, 0], 'z', STEEL, { finish: 'metal' }),
];
/** Upper arm: a frame that pivots at the knee and extends towards +x. */
export const pantoUpper = (): Solid[] => [
  rod([0, 0, -0.16], [PANTO.up, 0, -0.42], 0.028, '#a3362a'), rod([0, 0, 0.16], [PANTO.up, 0, 0.42], 0.028, '#a3362a'),
  rod([PANTO.up * 0.55, 0, -0.3], [PANTO.up * 0.55, 0, 0.3], 0.018, '#a3362a'),
  rod([0, 0, -0.16], [PANTO.up * 0.55, 0, 0.3], 0.012, '#a3362a'),
  cyl(0.03, 0.95, [PANTO.up, 0, 0], 'z', STEEL, { finish: 'metal' }),
];
/** Collector head: two carbon strips with down-turned horns. */
export const pantoHead = (): Solid[] => [
  ...[-0.17, 0.17].flatMap((x) => [
    box(0.045, 0.035, 1.06, [x, 0.13, 0], '#17191a', { finish: 'matte' }),
    box(0.055, 0.03, 1.12, [x, 0.095, 0], '#c2c8cb', { finish: 'metal' }),
    ...[-1, 1].map((s) => tube([[x, 0.1, s * 0.54], [x, 0.08, s * 0.68], [x, -0.03, s * 0.8], [x, -0.18, s * 0.86]], 0.018, '#c2c8cb', { finish: 'metal' })),
  ]),
  ...[-0.42, 0.42].map((z) => box(0.4, 0.03, 0.03, [0, 0.04, z], STEEL, { finish: 'metal' })),
];
