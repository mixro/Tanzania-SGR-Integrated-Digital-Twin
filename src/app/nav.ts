import type { Tab } from './store';

export interface NavItem { id: Tab; name: string; short: string }
export interface NavGroup { id: string; name: string; items: NavItem[] }

/** Side menu structure. The mobile bottom bar shows the same pages in the same order, without headings. */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'control', name: 'Control centre', items: [
      { id: 'overview', name: 'Overview', short: 'Overview' },
      { id: 'operations', name: 'Operations', short: 'Operations' },
    ],
  },
  {
    id: 'twin', name: '3D twin', items: [
      { id: 'railway', name: 'Railway 3D', short: 'Railway 3D' },
      { id: 'train', name: 'Train 3D', short: 'Train 3D' },
      { id: 'map', name: 'Live map', short: 'Live map' },
    ],
  },
  {
    id: 'departments', name: 'Departments', items: [
      { id: 'electrical', name: 'Electrical', short: 'Electrical' },
      { id: 'mechanical', name: 'Mechanical', short: 'Mechanical' },
      { id: 'civil', name: 'Track & civil', short: 'Track' },
      { id: 'signalling', name: 'Signalling & CTC', short: 'Signalling' },
      { id: 'energy', name: 'Energy', short: 'Energy' },
    ],
  },
  {
    id: 'learn', name: 'Learn', items: [
      { id: 'learn', name: 'Learn', short: 'Learn' },
      { id: 'lab', name: 'Simulation Lab', short: 'Lab' },
    ],
  },
  {
    id: 'reference', name: 'Reference', items: [
      { id: 'sources', name: 'Sources and parameters', short: 'Sources' },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);
export const pageName = (t: Tab) => NAV_ITEMS.find((x) => x.id === t)?.name ?? '';
