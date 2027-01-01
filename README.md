# SGR Digital Twin: Integrated Railway Operations & Engineering Simulator

A browser-based digital twin **simulator** of Tanzania's Standard Gauge Railway (SGR), Dar es Salaam – Dodoma corridor.
Train movement and the 2x25 kV traction power supply are computed together, step by step, by one simulation engine.
Every department view (operations, electrical, mechanical, signalling, energy) reads the same shared state.

> **This is a simulator, not TRC live data.** Moving values are generated from stated engineering assumptions.
> It is not an official Tanzania Railways Corporation (TRC) system and has no connection to, and cannot send
> commands to, any operational railway or power system.

## Provenance: every number carries a tag

| Tag | Meaning | Example |
| --- | --- | --- |
| `PUBLISHED` | From an official or reputable publication, linked in `src/data/sources.ts` | 36.77 GWh traction energy, Jul 2024 – Jun 2025 (TRC GHG report) |
| `DESIGN` | Design-stage provision, not confirmed as built | 7 TPS, 28 AT substations, 220 kV supply (TRC ESIA) |
| `DERIVED` | Computed by this project from public data | Alignment chainage, block lengths |
| `ASSUMED` | Engineering assumption filling a gap | TPS positions, EMU mass, Davis coefficients |
| `SIMULATED` | Output of the engine | Speed, pantograph voltage, TPS loading |
| `LIVE` | Authorised real-time feed | None connected in release 1 |

The UI renders numbers only through `<Value p="...">`, so a value cannot appear without its tag.
All assumptions live in one file: [`src/data/params.ts`](src/data/params.ts).

## Run it

Requires Node 20.19+ (22 recommended).

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # engine tests (Vitest)
npm run build      # production build in dist/
```

## Deploy to Netlify

The repository includes [`netlify.toml`](netlify.toml) (build `npm run build`, publish `dist`, Node 22, SPA redirect).
In Netlify: **Add new site → Import an existing project → GitHub →** this repository. No other settings are needed.

## What release 1 does

| Phase | Status | What it covers |
| --- | --- | --- |
| 1. Corridor and map | Done | MapLibre map, 12 stations, simulated corridor, operational / under construction / planned sections, linear referencing by chainage, trains rotated along the track |
| 2. Train dynamics | Done | Hyundai Rotem 8-car EMU (589 seats), tractive-effort curve, Davis resistance, gradient, line-speed restrictions, braking curves, platform stops, 10 timetabled services |
| 3. Electrical network | Done | TANESCO grid → 5 TPS → 2x25 kV AT feeders → neutral sections → pantograph; voltage drop, transformer loading, regeneration, losses, energy and CO₂ |
| 4. Faults and alarms | Done | Scenarios (TPS outage with extended feeding, feeder trip, low grid voltage), manual breaker and TPS control, shared alarm list with acknowledgement, event log |
| 5. Control centre UI | Done | Overview, Operations, Electrical, Mechanical, Signalling & CTC, Energy (with 24 h calibration run), Sources and parameters |
| Train digital twin (3D) | Done | **Train 3D** tab: procedural 8-car EMU (React Three Fiber), exterior and engineering-inspection modes, clickable cars, bogies, pantographs, doors, HVAC and underframe equipment, live wheel rotation, doors at platforms, pantograph raise and lower, per-car occupancy, axle-box bearing temperatures, and injectable bearing-defect and pantograph faults that raise mechanical alarms |

The 3D model is generic and deliberately neutral: the consist layout (4 motor + 4 trailer cars, pantographs on cars 3 and 6,
seat split by car) is `ASSUMED` until TRC or manufacturer documentation is available. Only the 8 cars and 589 seats are `PUBLISHED`.

### Signalling and telecoms (phase 4 of the extended plan)

| Part | What the model does |
| --- | --- |
| Track layout | Single track with a crossing loop at every intermediate station; one line section between adjacent stations, split into ~4 km axle-counter blocks |
| Interlocking | Direction lock per line section. Automatic route setting up to 15 km ahead; a train enters a section only if no opposing train holds it, so opposing trains cross in station loops |
| ETCS Level 2 | RBC-1 (Dar es Salaam – Morogoro) and RBC-2 (Morogoro – Dodoma) grant movement authorities block by block; trains brake to the end of authority, the onboard supervises a permitted-speed curve and logs brake interventions. Modes: Full Supervision, On Sight, Staff Responsible, Standby |
| GSM-R | Base stations every 6 km, 4.2 km range. Out of coverage a train keeps its last authority, brakes to a stop after 30 s, then continues in Staff Responsible at 40 km/h once authorised |
| Fibre backbone | Station-to-station ring: one cut removes redundancy (MEDIUM alarm), two cuts isolate the stations between them from the CTC at Dar es Salaam (HIGH) |
| Faults | Scenarios *Axle-counter failure*, *GSM-R radio gap*, *Double fibre cut*; click any block, radio site or fibre link on the CTC diagram to fail or restore it; reset a failed block so the next train sweeps it on sight; hold and release trains at stations |

ETCS Level 2 and computer-based interlocking are `PUBLISHED` for the line; GSM-R is `DESIGN`. Every layout figure
(block lengths, radio sites, RBC boundary, fibre route, timers) is `ASSUMED` and listed under Sources and parameters.
This is a training and planning model, not TRC's signalling design, and it never connects to a real interlocking or RBC.

Later releases (from the plan): civil and track assets, maintenance,
backend (FastAPI, PostGIS, TimescaleDB), and read-only integration of authorised live data.

## Learning platform

The side menu is grouped into Control centre, 3D twin, Departments, **Learn** and Reference.

| Page | What students do there |
| --- | --- |
| Learn | Six short lessons with a quick check each, links into the 3D views and experiments, and a glossary |
| Simulation Lab | Seven guided experiments that tick each step off when the simulation shows it, then the free scenario library and fault workbench |
| Railway 3D | Follow a simulated train past stations, substations, radio sites and signalling blocks, with power, return current, radio and authority drawn |
| Live map | Watch every train move on the map of Tanzania, with signalling blocks, substations and dead line from the same simulation |
| Department pages | Labelled 3D equipment with a guided tour and a "Take apart" control |

Lessons live in `src/data/lessons.ts` and experiments in `src/data/experiments.ts`. `tests/experiments.test.ts` runs every
experiment through the engine, so a model change that makes one impossible fails the tests. Progress stays in the browser.
All 3D shapes, liveries, station layouts and scenery are `ASSUMED`, and the track is drawn straight and level.

## Architecture

```
src/
  data/        reference data with provenance: corridor, timetable, params, sources
  engine/      pure TypeScript, no DOM: linear referencing, train dynamics, 2x25 kV solver, alarms, simulation
  app/         React UI; the engine runs in a Web Worker (worker.ts) and posts snapshots to one Zustand store
               app/three: shared 3D kit (geometry builder, materials, sky, track, labels)
               app/views/train3d, system3d, equipment: lazy-loaded 3D views
tests/         Vitest acceptance tests (engine, train twin, signalling, experiments)
tools/         fetch-osm-alignment.mjs
```

Each 0.5 s simulation step runs: signalling (occupancy, routes, radio, movement authorities) → train dynamics → network solve (voltages and loading) → alarms.
Pantograph voltage feeds back into available tractive effort on the next step. The same seed gives the same results.

## Known limitations (read before using the numbers)

- **Alignment is approximate.** The centreline is hand-traced from public maps (`DERIVED`, not surveyed). Run
  `npm run fetch-alignment` on a machine that can reach the OpenStreetMap Overpass API to replace it with OSM geometry,
  then review the result. Validate against TRC engineering data before any engineering use.
- **Electrical sites are schematic.** TPS, AT and neutral-section positions are `ASSUMED`; real locations are not public.
- **The timetable is illustrative** (`ASSUMED`). Replace `src/data/timetable.ts` with TRC's published timetable.
- **Calibration gap.** The model simulates 10 EMU services a day. TRC's published 36.77 GWh covers all electric services,
  so the Energy tab's 24 h calibration shows what share of the published figure the modelled services explain.
- **Signalling is simplified.** Loops and points are not modelled individually: a train standing within 300 m of a station is
  treated as in the loop and clears the line. With the illustrative timetable (both directions leave at the same times),
  opposing trains cross mid-route and one of them waits about 20 minutes; a real timetable would place crossings deliberately.
- The network solver uses an equivalent impedance per km for the AT system. A full nodal model is a later step.

## Sources

See [`src/data/sources.ts`](src/data/sources.ts) and the in-app **Sources and parameters** tab. Key references:
TRC Annual GHG Emissions Report 2024–25, TRC SGR ESIA, Ministry of Transport budget 2026/27, International Railway Journal
(Hyundai Rotem fleet), EN 50163 (supply voltages). Basemap © OpenStreetMap contributors, © CARTO.
