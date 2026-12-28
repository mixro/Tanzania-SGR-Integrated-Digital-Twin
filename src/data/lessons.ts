import type { Tab } from '../app/store';

/** Short lessons that follow one journey through the system: power, train, track, control, operation, energy. */
export interface Lesson {
  id: string;
  title: string;
  idea: string;
  points: string[];
  see: { tab: Tab; equip?: [string, string]; name: string };
  experiment?: string;
  quiz: { q: string; options: string[]; answer: number; why: string };
}

export const LESSONS: Lesson[] = [
  {
    id: 'power', title: 'Power reaches the line', idea: 'The railway is one long electric circuit.',
    points: [
      'A substation takes 220 kV from the grid and produces two 25 kV outputs of opposite polarity.',
      'The contact wire carries +25 kV above the track. The negative feeder carries -25 kV on the outside of the masts.',
      'Autotransformers move return current from the rails to the feeder, so voltage drops less over long distances.',
    ],
    see: { tab: 'electrical', equip: ['electrical', 'tps'], name: 'Traction power in 3D' }, experiment: 'outage',
    quiz: { q: 'Why does the system use both a contact wire and a negative feeder?', options: ['To have a spare wire', 'To carry the same power with less current', 'To keep the wire straight'], answer: 1, why: 'Between the two conductors there are 50 kV. For the same power, twice the voltage means half the current, so losses fall.' },
  },
  {
    id: 'train', title: 'The train turns power into motion', idea: 'Pantograph, transformer, converter, motor, wheel.',
    points: [
      'The pantograph presses carbon strips against the contact wire and collects current while moving.',
      'Equipment under the floor converts it to three-phase power with adjustable frequency, which sets motor speed.',
      'Current leaves through the wheels into the rails and returns to the substation.',
    ],
    see: { tab: 'mechanical', equip: ['mechanical', 'bogie'], name: 'Bogie and pantograph in 3D' }, experiment: 'bearing',
    quiz: { q: 'How does current leave the train?', options: ['Through a second pantograph', 'Through the wheels into the rails', 'It is used up in the motors'], answer: 1, why: 'Current is not used up. It flows in a loop, and the rails are the first part of the return path.' },
  },
  {
    id: 'track', title: 'The track carries the load', idea: 'Each layer spreads the weight wider.',
    points: [
      'Wheel and rail touch on an area about the size of a coin.',
      'Rail, sleeper and ballast spread the load until the soil can carry it.',
      'Drains keep the formation dry, because wet soil loses strength.',
    ],
    see: { tab: 'civil', name: 'Track structure in 3D' },
    quiz: { q: 'What is the main job of ballast?', options: ['To make the track heavier', 'To hold sleepers, spread load and drain water', 'To insulate the rails'], answer: 1, why: 'Sharp stones lock together to hold the sleepers, and the gaps between them let water out.' },
  },
  {
    id: 'control', title: 'Signalling keeps trains apart', idea: 'No authority, no movement.',
    points: [
      'Axle counters prove which blocks are free. The interlocking sets and locks a safe route.',
      'The RBC sends each train a movement authority by GSM-R radio.',
      'The onboard computer brakes the train if it could pass the end of its authority.',
    ],
    see: { tab: 'signalling', equip: ['signalling', 'lineside'], name: 'Signalling in 3D' }, experiment: 'radio',
    quiz: { q: 'An axle counter fails. What does the system show for its block?', options: ['Free', 'Occupied', 'Nothing changes'], answer: 1, why: 'Railway signalling is fail-safe: whenever it is unsure, it assumes a train is there.' },
  },
  {
    id: 'operation', title: 'Trains share a single track', idea: 'The timetable decides where trains meet.',
    points: [
      'Between stations only one direction can run at a time.',
      'Opposing trains pass at stations, where one waits in the loop.',
      'A late train can delay the train it was due to meet, so delay spreads.',
    ],
    see: { tab: 'operations', name: 'Crossing lesson in Operations' }, experiment: 'axle',
    quiz: { q: 'Train A waits in the loop. When may it leave?', options: ['When its departure time comes', 'When the other train has cleared the single line and authority is given', 'When its doors are closed'], answer: 1, why: 'Departure time alone is not enough. The section ahead must be proved clear first.' },
  },
  {
    id: 'energy', title: 'Braking gives energy back', idea: 'A motor driven by the wheels is a generator.',
    points: [
      'During electric braking, motors turn motion back into electricity.',
      'It feeds other trains nearby, and the rest returns to the grid.',
      'Friction brakes are still needed for the final stop and as a backup.',
    ],
    see: { tab: 'energy', name: 'Regenerative braking in 3D' }, experiment: 'regen',
    quiz: { q: 'Who uses regenerated energy first?', options: ['Other trains on the same section', 'A battery at the station', 'It is always lost as heat'], answer: 0, why: 'Power flows to the nearest load. Only what other trains do not need goes back to the grid.' },
  },
];

export const GLOSSARY: [string, string][] = [
  ['AT', 'Autotransformer. Shares current between contact wire, rail and feeder.'],
  ['Balise', 'Transponder in the track that gives the train its position.'],
  ['CTC', 'Centralised Traffic Control. One centre watches and controls the whole line.'],
  ['EMU', 'Electric Multiple Unit. A train with motors under several cars and no locomotive.'],
  ['ETCS', 'European Train Control System. Level 2 sends authority by radio.'],
  ['GSM-R', 'Mobile radio network reserved for railways.'],
  ['MA', 'Movement Authority. Permission to run to a stated point.'],
  ['Neutral section', 'Dead length of overhead line between two substations.'],
  ['RBC', 'Radio Block Centre. Computer that issues movement authorities.'],
  ['TPS', 'Traction Power Substation. Feeds the overhead line from the grid.'],
];
