import type { TrainView } from '../../../engine/sim';

/** What the train is doing now, in words a student can connect to the 3D picture. */
export function drivingPhase(t: TrainView): { name: string; text: string } {
  if (t.mode === 'finished') return { name: 'Arrived', text: 'The journey is complete. Doors are open and the pantograph is lowered.' };
  if (!t.pantographUp) return { name: 'No current collection', text: 'The pantograph is down after a fault, so the train coasts without traction until the second pantograph rises.' };
  if (!t.energised) return { name: 'No traction supply', text: 'This overhead-line section is dead. The train coasts, then stops: electric trains carry no other source of traction power.' };
  if (t.mode === 'waiting' || t.mode === 'dwell') return t.held
    ? { name: 'Held at the platform', text: 'The timetable allows departure, but the line ahead is not free, so the RBC has not issued a movement authority.' }
    : { name: 'At the platform', text: 'Doors are open. The train draws only auxiliary power for air conditioning and lighting while it waits for its departure time and a movement authority.' };
  if (t.inNeutralSection) return { name: 'Crossing a neutral section', text: 'This short insulated length separates two substations. The train opens its main circuit breaker and coasts through it with no current.' };
  if (t.speed < 0.3) return { name: 'Stopped on the line', text: 'The train is standing at the end of its movement authority, or was ordered to stop.' };
  if (t.electricBrakeKN > 5) return { name: 'Regenerative braking', text: 'The motors now work as generators. Braking energy leaves the train through the pantograph and feeds other trains or the grid.' };
  if (t.brakeForceKN > 5) return { name: 'Friction braking', text: 'Brake pads press on the discs. The energy becomes heat, so nothing is returned to the line.' };
  if (t.tractionForceKN > 60 && t.accel > 0.05) return { name: 'Accelerating', text: 'The motors pull hard and current is high. Watch the pantograph voltage fall as the load grows.' };
  return { name: 'Cruising', text: 'Traction only balances air drag, rolling resistance and the gradient, so the current is lower than during acceleration.' };
}
