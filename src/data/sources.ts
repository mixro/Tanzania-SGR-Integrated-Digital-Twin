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
    id: 'trc-timetable-2026',
    title: 'TRC releases new SGR timetable for Dar-Dodoma route',
    publisher: 'Daily News (Tanzania Standard Newspapers), reporting the TRC timetable',
    url: 'https://dailynews.co.tz/trc-releases-new-sgr-timetable-for-dar-dodoma-route/',
    date: '2026-01-03',
    note: 'Timetable in effect from 3 January 2026: express, EMU and ordinary services Dar es Salaam - Morogoro - Dodoma, with times at the three main stations. Cross-checked against Elimu Forum, "Ratiba ya SGR Dodoma to Dar" (11 March 2026, https://elimuforum.com/ratiba-ya-sgr-dodoma-to-dar-timetable/). TRC advises checking booking.trc.co.tz before travel.',
  },
  {
    id: 'citizen-extra-emu-2026',
    title: 'Tanzania railways body adds extra SGR train on Dodoma-Dar es Salaam route',
    publisher: 'The Citizen',
    url: 'https://www.thecitizen.co.tz/tanzania/news/national/tanzania-railways-body-adds-extra-sgr-train-on-dodoma-dar-es-salaam-route-5509868',
    date: '2026-06-25',
    note: 'Friday-only special EMU leaving Dodoma at 19:10; not in the simulated base timetable.',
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
    id: 'fs-engineering-sgr',
    title: 'Dar es Salaam - Morogoro - Makutupora railway line (project page)',
    publisher: 'FS Engineering (Italferr)',
    url: 'https://www.gruppofsengineering.it/en/Our-projects/worldwide/africa/tanzania.html',
    date: '2026',
    note: 'ERTMS/ETCS Level 2 and computer-based interlocking (CBI) for Lot 1 Dar es Salaam - Morogoro (205 km)',
  },
  {
    id: 'irj-makutupora-tabora',
    title: 'Tanzania awards US $1.9bn contract for 358km SGR section',
    publisher: 'International Railway Journal',
    url: 'https://www.railjournal.com/news/tanzania-awards-us-1-9bn-contract-for-358km-sgr-section/',
    date: '2019',
    note: 'Single-track line with signalling and electrification (Makutupora - Tabora)',
  },
  {
    id: 'nit-gsmr',
    title: 'Nominal GSM-R radio network design for signalling and train control systems: Dar - Moro electrified SGR line',
    publisher: 'Journal of Logistics, Management and Engineering Sciences (NIT)',
    url: 'https://jlmes.nit.ac.tz/article/view/nominal-gsm-r-radio-network-design-for-signalling-and-train-control-systems-case-study-dar-moro-electrified-sgr-line-in-tanzania/48',
    date: '2023',
    note: 'GSM-R radio planning study for the Dar es Salaam - Morogoro corridor',
  },
  {
    id: 'ega-ict-readiness',
    title: 'Standards and Guidelines for ICT Readiness in Government Owned Infrastructure',
    publisher: 'e-Government Authority (eGA), Tanzania',
    url: 'https://www.ega.go.tz/uploads/standarddocuments/en-1666864589-Final%20Standards%20and%20Guidelines%20for%20ICT%20Readiness%20in%20Government%20Owned%20Infrastructure.pdf',
    date: '2022',
    note: 'Railway signalling references: ERTMS Level 2, GSM-R, axle counters, CTC',
  },
  {
    id: 'en-50163',
    title: 'EN 50163 Railway applications - Supply voltages of traction systems',
    publisher: 'CENELEC',
    date: '2004+A1',
    note: '25 kV system: Umin1 19 kV, Unom 25 kV, Umax1 27.5 kV',
  },
];
