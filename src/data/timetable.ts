/**
 * Weekday service pattern. ASSUMED / illustrative: replace with TRC's published
 * timetable when obtained (record it in sources.ts and set provenance PUBLISHED).
 */
export const TIMETABLE_PROVENANCE = 'ASSUMED' as const;

export interface ServiceDef {
  id: string;
  trainSet: string;
  direction: 1 | -1; // 1 = Dar es Salaam -> Dodoma, -1 = Dodoma -> Dar es Salaam
  departure: string; // HH:MM
  pattern: 'express' | 'all';
}

export const EXPRESS_STOPS = ['DAR', 'MOR', 'DOD'];

export const SERVICES: ServiceDef[] = [
  { id: 'S101', trainSet: 'EMU-01', direction: 1, departure: '06:00', pattern: 'express' },
  { id: 'S102', trainSet: 'EMU-02', direction: -1, departure: '06:00', pattern: 'express' },
  { id: 'S103', trainSet: 'EMU-03', direction: 1, departure: '08:30', pattern: 'all' },
  { id: 'S104', trainSet: 'EMU-04', direction: -1, departure: '08:30', pattern: 'all' },
  { id: 'S105', trainSet: 'EMU-05', direction: 1, departure: '13:00', pattern: 'all' },
  { id: 'S106', trainSet: 'EMU-06', direction: -1, departure: '13:00', pattern: 'all' },
  { id: 'S107', trainSet: 'EMU-07', direction: 1, departure: '16:00', pattern: 'express' },
  { id: 'S108', trainSet: 'EMU-08', direction: -1, departure: '16:00', pattern: 'express' },
  { id: 'S109', trainSet: 'EMU-09', direction: 1, departure: '18:30', pattern: 'all' },
  { id: 'S110', trainSet: 'EMU-10', direction: -1, departure: '18:30', pattern: 'all' },
];

export const hhmmToS = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 3600 + m * 60;
};
