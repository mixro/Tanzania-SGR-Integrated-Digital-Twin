/** Piecewise motion for demonstration trains: position eased between [time, x] keys. Also returns speed. */
export function motion(keys: [number, number][], t: number): { x: number; v: number } {
  if (t <= keys[0][0]) return { x: keys[0][1], v: 0 };
  for (let i = 1; i < keys.length; i++) {
    const [t0, x0] = keys[i - 1], [t1, x1] = keys[i];
    if (t > t1) continue;
    const T = t1 - t0, k = (t - t0) / T, d = x1 - x0;
    // Keep moving through the ends of the demonstration; ease in and out of real stops
    const from = i > 1 && keys[i - 2][1] === x0, to = i < keys.length - 1 && keys[i + 1][1] === x1;
    if (from && to) return { x: x0 + d * k * k * (3 - 2 * k), v: (d / T) * 6 * k * (1 - k) };
    if (to) return { x: x0 + d * (2 * k - k * k), v: (d / T) * (2 - 2 * k) };
    if (from) return { x: x0 + d * k * k, v: (d / T) * 2 * k };
    return { x: x0 + d * k, v: d / T };
  }
  return { x: keys[keys.length - 1][1], v: 0 };
}
export const stageAt = (starts: number[], t: number) => { let s = 0; starts.forEach((x, i) => { if (t >= x) s = i; }); return s; };
