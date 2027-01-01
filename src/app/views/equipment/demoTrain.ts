import { SERVICES } from '../../../data/timetable';
import type { TrainView } from '../../../engine/sim';
import { createTrain } from '../../../engine/train';
import { corridor } from '../system3d/World';

/** Stand-in train for teaching scenes: not part of the running simulation. */
export function demoTrain(patch: Partial<TrainView> = {}): TrainView {
  const t = createTrain(SERVICES[0], corridor, 0, 0.7);
  return { ...t, doorsOpen: false, mode: 'running', lngLat: [0, 0], bearing: 0, progress: 0, ...patch };
}
