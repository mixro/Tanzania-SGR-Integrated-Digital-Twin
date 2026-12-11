import { useState } from 'react';
import { EMU8, PUBLISHED_ENERGY, PUBLISHED_TRAFFIC, SUPPLY } from '../../data/params';
import { SIGNALLING } from '../../data/signalling';
import { SOURCES } from '../../data/sources';
import { KIND_LABEL, SERVICES, TIMETABLE_EFFECTIVE, TIMETABLE_PROVENANCE, TIMETABLE_SOURCE_ID, hhmmToS } from '../../data/timetable';
import { STATIONS } from '../../data/corridor';
import { SCENARIOS, Simulation, type Snapshot } from '../../engine/sim';
import type { Provenance } from '../../engine/types';
import { fmtHM, useApp } from '../store';
import { Tag, Value } from '../ui/Value';
import { EnergyPanel, EventsPanel } from './Panels';
import { OneLine } from './OneLine';

export function OperationsView({ snap }: { snap: Snapshot }) {
  const selected = useApp((s) => s.selectedTrain);
  const select = useApp((s) => s.select);
  return (
    <div className="row">
      <section className="panel grow">
        <h2><span>Trains in service</span><span>Timetable <Tag p={TIMETABLE_PROVENANCE} long /></span></h2>
        <div className="scroll">
          <table>
            <thead><tr><th>Train</th><th>Service</th><th>Type</th><th>Direction</th><th>Status</th><th>Speed</th><th>Next station</th><th>ETA</th><th>Delay</th><th>Load</th></tr></thead>
            <tbody>
              {snap.trains.map((t) => (
                <tr key={t.id} className={t.id === selected ? 'sel' : ''} onClick={() => select(t.id)} style={{ cursor: 'pointer' }}>
                  <td className="mono">{t.id}</td><td className="mono">{t.serviceId}</td>
                  <td>{KIND_LABEL[t.kind]}</td>
                  <td>{t.direction === 1 ? '→ Dodoma' : '→ Dar es Salaam'}</td>
                  <td>{t.mode}</td>
                  <td><Value v={t.speed * 3.6} unit="km/h" p="SIMULATED" digits={0} /></td>
                  <td>{t.nextStation ?? '—'}</td>
                  <td className="mono">{t.etaS !== undefined ? fmtHM(t.etaS) : '—'}</td>
                  <td><Value v={t.delayS / 60} unit="min" p="SIMULATED" digits={0} /></td>
                  <td><Value v={(t.passengers / EMU8.seats.value) * 100} unit="%" p="SIMULATED" digits={0} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {snap.trains.length === 0 && <div className="hint">No trains in service at this time. Increase the simulation speed to reach the next departure.</div>}
        <TimetableTable snap={snap} />
      </section>
      <div className="side" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <section className="panel">
          <h2>Published traffic</h2>
          <div className="kv"><span>Passengers, {PUBLISHED_TRAFFIC.period}</span><Value v={PUBLISHED_TRAFFIC.passengers.value / 1e6} unit="million" p="PUBLISHED" digits={2} sourceId="mot-budget-2026" /></div>
          <div className="kv"><span>Freight, same period</span><Value v={PUBLISHED_TRAFFIC.freightT.value} unit="t" p="PUBLISHED" digits={0} sourceId="mot-budget-2026" /></div>
          <div className="kv"><span>EMU fleet</span><Value v={PUBLISHED_TRAFFIC.fleetEmu.value} unit="sets" p="PUBLISHED" digits={0} sourceId="irj-hyundai-rotem" /></div>
          <div className="kv"><span>Electric locomotives (not simulated)</span><Value v={PUBLISHED_TRAFFIC.fleetLocos.value} unit="E6800" p="PUBLISHED" digits={0} sourceId="irj-hyundai-rotem" /></div>
        </section>
        <EventsPanel snap={snap} department="operations" />
      </div>
    </div>
  );
}

const stationName = (id: string) => STATIONS.find((s) => s.id === id)?.name ?? id;

/** The published TRC timetable with each service's state in the simulation. */
function TimetableTable({ snap }: { snap: Snapshot }) {
  const select = useApp((s) => s.select);
  const command = useApp((s) => s.command);
  const off = new Set(snap.disabledServices);
  const setOff = (ids: string[]) => command({ type: 'services', disabled: ids });
  const toggle = (id: string) => setOff(off.has(id) ? [...off].filter((x) => x !== id) : [...off, id]);
  const tod = snap.t % 86400;
  const cell = (svcId: string, station: string) => {
    const p = SERVICES.find((s) => s.id === svcId)!.timing.find((x) => x.station === station);
    if (!p) return <td>—</td>;
    const txt = p.arr && p.dep ? `${p.arr} / ${p.dep}` : (p.dep ?? p.arr);
    return <td className={`mono ${p.derived ? 'der' : 'pub'}`} title={p.derived ? 'DERIVED: not given clearly in the source' : 'PUBLISHED'}>{txt}{p.derived ? '*' : ''}</td>;
  };
  const rows = [...SERVICES].sort((a, b) => hhmmToS(a.departure) - hhmmToS(b.departure));
  return (
    <div style={{ marginTop: 16 }}>
      <h2>
        <span>TRC timetable, from {TIMETABLE_EFFECTIVE} <Tag p="PUBLISHED" long /></span>
        <span className="controls">
          <span className="hint">{SERVICES.length - off.size} of {SERVICES.length} services in operation</span>
          <button className="small" onClick={() => setOff([])} disabled={off.size === 0}>All</button>
          <button className="small" onClick={() => setOff(SERVICES.map((x) => x.id))} disabled={off.size === SERVICES.length}>None</button>
        </span>
      </h2>
      <div className="scroll">
        <table className="tt">
          <thead><tr><th>Run</th><th>Service</th><th>Type</th><th>Route</th><th>Dar es Salaam</th><th>Morogoro</th><th>Dodoma</th><th>State</th><th></th></tr></thead>
          <tbody>
            {rows.map((s) => {
              const tr = snap.trains.find((t) => t.serviceId === s.id);
              const last = s.timing[s.timing.length - 1];
              const end = hhmmToS(last.arr ?? last.dep!);
              const state = off.has(s.id) ? 'Off' : tr
                ? tr.mode === 'finished' ? 'Arrived' : tr.mode === 'waiting' ? 'At platform' : tr.delayS > 120 ? `Running, ${Math.round(tr.delayS / 60)} min late` : 'Running'
                : tod > end ? 'Completed' : 'Not started';
              return (
                <tr key={s.id} className={state === 'Completed' || off.has(s.id) ? 'done' : ''} onClick={() => tr && select(tr.id)} style={{ cursor: tr ? 'pointer' : undefined }} title={s.note}>
                  <td onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" checked={!off.has(s.id)} onChange={() => toggle(s.id)} aria-label={`Run ${s.id}`} />
                  </td>
                  <td className="mono">{s.id}</td>
                  <td>{KIND_LABEL[s.kind]}</td>
                  <td>{stationName(s.timing[0].station)} → {stationName(last.station)}{s.note ? ' ⓘ' : ''}</td>
                  {cell(s.id, 'DAR')}{cell(s.id, 'MOR')}{cell(s.id, 'DOD')}
                  <td>{state}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <button className="small" disabled={!!tr && tr.mode !== 'finished'} title={tr && tr.mode !== 'finished' ? 'This train is already out' : 'Start this train now, outside its timetable'} onClick={() => command({ type: 'dispatch', serviceId: s.id })}>Start now</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="hint" style={{ marginTop: 6 }}>
        Times at Dar es Salaam, Morogoro and Dodoma are as published (source: {SOURCES.find((x) => x.id === TIMETABLE_SOURCE_ID)?.title}). Times at the other stations are derived by the engine. Trains pace themselves to these times and wait at stations rather than leave early; crossings on the assumed passing-loop layout can still cost a few minutes. Hover a row marked ⓘ for how an ambiguous entry was read. * = derived. Untick a service to take it out of operation: a train already out is withdrawn at once, and a service switched back on runs from its next departure. Start now sends a service out a minute from now, at any time of day, keeping its published running times shifted to the new departure.
        Express and ordinary trains are locomotive-hauled in service but are simulated here with the EMU model.
      </div>
    </div>
  );
}

export function ElectricalView({ snap }: { snap: Snapshot }) {
  const command = useApp((s) => s.command);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <section className="panel">
        <h2><span>Traction power one-line · 2x25 kV AT feeding</span>
          <span className="controls">{SCENARIOS.map((s) => <button key={s.id} className={`small ${snap.scenario === s.id ? 'on' : ''}`} title={s.description} onClick={() => command({ type: 'scenario', id: s.id })}>{s.name}</button>)}</span>
        </h2>
        <OneLine snap={snap} interactive />
      </section>
      <div className="row">
        <section className="panel grow">
          <h2>Traction substations</h2>
          <div className="scroll">
            <table>
              <thead><tr><th>TPS</th><th>Chainage</th><th>State</th><th>Power</th><th>Current</th><th>Loading</th><th>Energy in</th><th>Energy returned</th><th></th></tr></thead>
              <tbody>
                {snap.network.tps.map((t) => (
                  <tr key={t.id}>
                    <td className="mono">{t.id}</td>
                    <td><Value v={t.chainage / 1000} unit="km" p="ASSUMED" /></td>
                    <td>{t.available ? `A ${t.feeders.A.closed ? 'closed' : 'OPEN'} · B ${t.feeders.B.closed ? 'closed' : 'OPEN'}` : 'Out of service'}</td>
                    <td><Value v={t.powerMW} unit="MW" p="SIMULATED" digits={2} /></td>
                    <td><Value v={t.currentA} unit="A" p="SIMULATED" digits={0} /></td>
                    <td><Value v={t.loading * 100} unit="%" p="SIMULATED" digits={0} /></td>
                    <td><Value v={t.importKWh / 1000} unit="MWh" p="SIMULATED" digits={2} /></td>
                    <td><Value v={t.exportKWh / 1000} unit="MWh" p="SIMULATED" digits={2} /></td>
                    <td><button className="small" onClick={() => command({ type: 'tps', tpsId: t.id, available: !t.available })}>{t.available ? 'Take out' : 'Restore'}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="hint" style={{ marginTop: 8 }}>
            Design reference: {SUPPLY.tpsCountDesign.value} TPS and {SUPPLY.atsCountDesign.value} AT substations for Dar es Salaam - Makutupora, {SUPPLY.gridKV.value} kV supply <Tag p="DESIGN" sourceId="trc-esia" />.
            This model places {SUPPLY.tpsCountCorridor.value} TPS on the simulated corridor <Tag p="ASSUMED" />, rated {SUPPLY.transformerMVA.value} MVA each <Tag p="ASSUMED" />. Network losses now <Value v={snap.network.lossesKW / 1000} unit="MW" p="SIMULATED" digits={2} />.
          </div>
        </section>
        <div className="side"><EventsPanel snap={snap} department="electrical" /></div>
      </div>
    </div>
  );
}

export function MechanicalView({ snap }: { snap: Snapshot }) {
  return (
    <section className="panel">
      <h2><span>Rolling stock condition</span><Tag p="SIMULATED" long /></h2>
      <div className="hint" style={{ marginBottom: 8 }}>Indicators are derived from the motion model, not from sensors. Open the Train 3D tab to inspect bogies, pantographs and doors, and to inject bearing or pantograph faults.</div>
      <div className="scroll">
        <table>
          <thead><tr><th>Train</th><th>Pantograph</th><th>Doors</th><th>Tractive effort</th><th>Brake effort (electric / total)</th><th>Traction motor temp.</th><th>Hottest axle box</th><th>Distance today</th></tr></thead>
          <tbody>
            {snap.trains.map((t) => (
              <tr key={t.id}>
                <td className="mono">{t.id}</td>
                <td>{t.pantographUp ? 'Up' : 'Down'}</td>
                <td>{t.doorsOpen ? 'Open' : 'Closed'}</td>
                <td><Value v={t.tractionForceKN} unit="kN" p="SIMULATED" digits={0} /></td>
                <td><Value v={t.electricBrakeKN} unit="/" p="SIMULATED" digits={0} /> <Value v={t.brakeForceKN} unit="kN" p="SIMULATED" digits={0} /></td>
                <td><Value v={t.motorTempC} unit="°C" p="SIMULATED" digits={0} /></td>
                <td><Value v={Math.max(...t.cars.flatMap((c) => c.bearingC))} unit="°C" p="SIMULATED" digits={0} /> car {t.cars.reduce((a, c) => (Math.max(...c.bearingC) > Math.max(...a.bearingC) ? c : a)).index}</td>
                <td><Value v={t.distanceM / 1000} unit="km" p="SIMULATED" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Calibration() {
  const [res, setRes] = useState<{ day: number; annual: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = () => {
    setBusy(true);
    setTimeout(() => {
      const s = new Simulation(1, 0);
      s.run(24 * 3600);
      const k = s.snapshot().totals;
      const day = (k.tractionImportKWh - k.exportKWh) / 1000;
      setRes({ day, annual: (day * 365) / 1000 });
      setBusy(false);
    }, 30);
  };
  const pub = PUBLISHED_ENERGY.tractionGWh.value;
  return (
    <section className="panel">
      <h2>Calibration against the published traction energy</h2>
      <div className="hint" style={{ marginBottom: 8 }}>Runs one full simulated weekday in your browser and scales it to a year. The published figure covers every TRC electric service on the line; this model simulates the 10 daily passenger services of the published January 2026 timetable (all with the EMU model), so a gap is expected until locomotive-hauled dynamics and freight trains are added.</div>
      <button onClick={run} disabled={busy}>{busy ? 'Running a simulated day…' : 'Run 24-hour calibration'}</button>
      {res && (
        <div style={{ marginTop: 10 }}>
          <div className="kv"><span>Simulated traction energy, one weekday</span><Value v={res.day} unit="MWh" p="SIMULATED" /></div>
          <div className="kv"><span>Annualised (x 365)</span><Value v={res.annual} unit="GWh" p="SIMULATED" digits={2} /></div>
          <div className="kv"><span>Published, {PUBLISHED_ENERGY.period}</span><Value v={pub} unit="GWh" p="PUBLISHED" digits={2} sourceId="trc-ghg-2025" /></div>
          <div className="kv"><span>Model covers</span><Value v={(res.annual / pub) * 100} unit="% of published" p="DERIVED" digits={0} /></div>
        </div>
      )}
    </section>
  );
}

export function EnergyView({ snap }: { snap: Snapshot }) {
  return (
    <div className="row">
      <div className="half"><EnergyPanel snap={snap} /></div>
      <div className="half"><Calibration /></div>
    </div>
  );
}

const PARAM_GROUPS: [string, Record<string, { value: unknown; provenance: Provenance; note?: string; sourceId?: string }>][] = [
  ['EMU', EMU8],
  ['Traction supply', SUPPLY],
  ['Signalling and telecoms', SIGNALLING],
];

export function SourcesView() {
  return (
    <div className="row">
      <section className="panel half">
        <h2>Sources</h2>
        {SOURCES.map((s) => (
          <div key={s.id} className="kv" style={{ alignItems: 'flex-start', flexDirection: 'column' }}>
            <strong>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> : s.title}</strong>
            <span className="hint">{s.publisher} · {s.date}{s.note ? ` · ${s.note}` : ''}</span>
          </div>
        ))}
      </section>
      <section className="panel half">
        <h2>Model parameters</h2>
        <div className="scroll">
          <table>
            <thead><tr><th>Group</th><th>Parameter</th><th>Value</th><th>Provenance</th></tr></thead>
            <tbody>
              {PARAM_GROUPS.flatMap(([g, obj]) => Object.entries(obj).map(([k, v]) => (
                <tr key={g + k} title={v.note}><td>{g}</td><td className="mono">{k}</td><td className="mono">{Array.isArray(v.value) ? v.value.join(', ') : String(v.value)}</td><td><Tag p={v.provenance} long sourceId={v.sourceId} /></td></tr>
              )))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
