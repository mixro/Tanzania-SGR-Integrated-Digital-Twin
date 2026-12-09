export interface Source {
  id: string;
  title: string;
  publisher: string;
  url?: string;
  date: string;
  note?: string;
}

/** Every PUBLISHED value in /src/data points at one of these. */
export const SOURCES: Source[] = [
  {
    id: 'trc-ghg-2025',
    title: 'Annual Greenhouse Gas Emissions Report for SGR Operations, July 2024 - June 2025',
    publisher: 'Tanzania Railways Corporation (TRC)',
    url: 'https://trc.co.tz/uploads/publications/sw1774256450-TRC-%20ANNUAL_GHG_REPORT%202024-2025_111626.pdf',
    date: '2025',
    note: 'Traction 36.77 GWh, stations 5.33 GWh, total 42.11 GWh, 16,716 tCO2e, factor 0.3974 kgCO2e/kWh',
  },
  {
    id: 'trc-esia',
    title: 'SGR Environmental and Social Impact Assessment',
    publisher: 'TRC',
    url: 'https://www.trc.co.tz/uploads/publications/sw1572527512-ESIA%20latest%20version.pdf',
    date: '2019',
    note: 'Design provisions: 25 kV electrification, 7 TPS and 28 AT substations, 220 kV supply from TANESCO',
  },
  {
    id: 'trc-about-sgr',
    title: 'About SGR',
    publisher: 'TRC',
    url: 'https://www.trc.co.tz/pages/about-sgr',
    date: '2025',
    note: 'Station sequence and section list',
  },
  {
    id: 'mot-budget-2026',
    title: 'Ministry of Transport budget speech 2026/27',
    publisher: 'Ministry of Transport, Tanzania',
    url: 'https://www.taa.go.tz/uploads/documents/thumbs/photo-1778664405-BAJETI%20YA%20UCHUKUZI%2020262027.pdf',
    date: '2026',
    note: 'About 2.51 million SGR passengers and 102,452 t freight, July 2025 - March 2026',
  },
  {
    id: 'irj-hyundai-rotem',
    title: 'Hyundai Rotem to supply EMUs and locomotives to Tanzania',
    publisher: 'International Railway Journal',
    url: 'https://www.railjournal.com/fleet/hyundai-rotem-to-supply-emus-and-locomotives-to-tanzania/',
    date: '2021',
    note: '10 eight-car EMUs, 17 electric locomotives; EMU capacity reported as 589-590',
  },
  {
    id: 'wikipedia-tz-sgr',
    title: 'Tanzania Standard Gauge Railway',
    publisher: 'Wikipedia',
    url: 'https://en.wikipedia.org/wiki/Tanzania_Standard_Gauge_Railway',
    date: '2026',
    note: '25 kV 50 Hz AC; 160 km/h passenger, 120 km/h freight; section lengths',
  },
  {
    id: 'en-50163',
    title: 'EN 50163 Railway applications - Supply voltages of traction systems',
    publisher: 'CENELEC',
    date: '2004+A1',
    note: '25 kV system: Umin1 19 kV, Unom 25 kV, Umax1 27.5 kV',
  },
];
