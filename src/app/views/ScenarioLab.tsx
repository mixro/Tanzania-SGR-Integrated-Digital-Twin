import { useState } from 'react';
import { EMU8_CONSIST } from '../../data/consist';
import { SCENARIOS, SIGNALLING_SCENARIOS, type Command, type ScenarioId, type Snapshot } from '../../engine/sim';
import { fmtTime, useApp, type LabSample, type Tab } from '../store';
import { Row, Tag, Value } from '../ui/Value';
import { EventsPanel } from './Panels';
import { GuidedExperiments } from './Experiments';

/** Scenario library grouping, with the departments each scenario mainly affects. */
const GROUPS: { id: string; name: string; ids: ScenarioId[]; tab: Tab }[] = [
  { id: 'base', name: 'Baseline', ids: ['normal'], tab: 'overview' },
  { id: 'power', name: 'Traction power', ids: ['tps-outage', 'feeder-trip', 'low-grid'], tab: 'electrical' },
  { id: 'sig', name: 'Signalling and telecoms', ids: SIGNALLING_SCENARIOS, tab: 'signalling' },
];
const AFFECTS: Record<ScenarioId, string> = {
  normal: 'All departments at nominal state',
  'tps-outage': 'Electrical · Operations · Energy',
  'feeder-trip': 'Electrical · Operations',
  'low-grid': 'Electrical · Energy',
  'axle-counter': 'Signalling · Operations',
  'gsmr-outage': 'Signalling · Operations',
  'fibre-cut': 'Signalling (CTC indications)',
};

const scenarioName = (id: string) => SCENARIOS.find((s) => s.id === id)?.name ?? id;
const fmtDur = (s: number) => {
  const m = Math.max(0, Math.floor(s / 60));
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`;
};

/** Everything that differs from the nominal line, with the command that puts it back. */
interface Deviation { key: string; dept: string; text: string; restore?: Command[] }

function deviations(snap: Snapshot): Deviation[] {
  const out: Deviation[] = [];
  const n = snap.network;
  if (n.gridFactor < 1) out.push({ key: 'grid', dept: 'Electrical', text: `Grid supply at ${Math.round(n.gridFactor * 100)}% of nominal`, restore: [{ type: 'scenario', id: 'normal' }] });
  for (const t of n.tps) {
    if (!t.available) out.push({ key: `${t.id}:out`, dept: 'Electrical', text: `${t.id} out of service`, restore: [{ type: 'tps', tpsId: t.id, available: true }] });
    for (const f of [t.feeders.A, t.feeders.B]) if (!f.closed) out.push({ key: `${f.id}:open`, dept: 'Electrical', text: `Feeder breaker ${f.id} open`, restore: [{ type: 'breaker', feederId: f.id, closed: true }] });
  }
  const sig = snap.signalling;
  for (const b of sig.blocks) {
    if (b.failed) out.push({ key: `${b.id}:fail`, dept: 'Signalling', text: `Axle-counter block ${b.id} failed (shown occupied)`, restore: [{ type: 'block', blockId: b.id, action: 'reset' }] });
    else if (b.sweep) out.push({ key: `${b.id}:sweep`, dept: 'Signalling', text: `Block ${b.id} reset, waiting for a sweep train` });
  }
  for (const b of sig.bts) if (!b.up) out.push({ key: `${b.id}:down`, dept: 'Telecoms', text: `GSM-R base station ${b.id} down`, restore: [{ type: 'bts', btsId: b.id, up: true }] });
  for (const f of sig.fibre) if (!f.ok) out.push({ key: `${f.id}:cut`, dept: 'Telecoms', text: `Fibre ${f.id} cut (${f.fromStation} - ${f.toStation})`, restore: [{ type: 'fibre', linkId: f.id, ok: true }] });
  for (const t of snap.trains) {
    if (t.mode === 'finished') continue;
    const faults: string[] = [];
    for (const c of t.cars) c.hotAxle.forEach((h, b) => { if (h) faults.push(`bearing defect car ${c.index} bogie ${b + 1}`); });
    for (const p of t.pantographs) if (p.faulty) faults.push(`pantograph fault car ${p.car}`);
    if (faults.length) out.push({ key: `${t.id}:faults`, dept: 'Mechanical', text: `${t.id}: ${faults.join(', ')}`, restore: [{ type: 'clear-faults', trainId: t.id }] });
    if (t.userStop) out.push({ key: `${t.id}:stop`, dept: 'Operations', text: `${t.id} ordered to stop`, restore: [{ type: 'stop', trainId: t.id, stop: false }] });
    if (t.userLimitMs !== null) out.push({ key: `${t.id}:limit`, dept: 'Operations', text: `${t.id} limited to ${Math.round(t.userLimitMs * 3.6)} km/h`, restore: [{ type: 'speed-limit', trainId: t.id, kmh: null }] });
  }
  for (const id of sig.holds) out.push({ key: `${id}:hold`, dept: 'Operations', text: `${id} held by the dispatcher`, restore: [{ type: 'hold', trainId: id, held: false }] });
  return out;
}

/** Small line chart of one measure over the current run. */
function Trace({ samples, pick, label, unit, digits = 1, color = 'var(--sim)' }: {
  samples: LabSample[]; pick: (s: LabSample) => number | null; label: string; unit: string; digits?: number; color?: string;
}) {
  const W = 320, H = 70, P = 4;
  const pts = samples.map((s) => ({ t: s.t, v: pick(s) })).filter((p): p is { t: number; v: number } => p.v !== null && Number.isFinite(p.v));
  const last = pts.length ? pts[pts.length - 1].v : null;
  let path = '';
  if (pts.length >= 2) {
    const t0 = pts[0].t, t1 = pts[pts.length - 1].t || t0 + 1;
    let lo = Math.min(...pts.map((p) => p.v)), hi = Math.max(...pts.map((p) => p.v));
    if (hi - lo < 1e-6) { lo -= 1; hi += 1; }
    path = pts.map((p, i) => `${i ? 'L' : 'M'}${(P + ((p.t - t0) / (t1 - t0 || 1)) * (W - 2 * P)).toFixed(1)},${(H - P - ((p.v - lo) / (hi - lo)) * (H - 2 * P)).toFixed(1)}`).join(' ');
  }
  return (
    <div className="trace">
      <div className="trace-head"><span>{label}</span><Value v={last} unit={unit} p="SIMULATED" digits={digits} /></div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${label} over the current run`}>
        <rect x="0" y="0" width={W} height={H} rx="6" fill="var(--map-bg)" />
        {path ? <path d={path} fill="none" stroke={color} strokeWidth="1.8" vectorEffect="non-scaling-stroke" /> : <text x={W / 2} y={H / 2 + 4} fontSize="11" fill="var(--quiet)" textAnchor="middle">Collecting… (one sample every 30 s of sim time)</text>}
      </svg>
    </div>
  );
}

function ScenarioLibrary({ snap }: { snap: Snapshot }) {
  const command = useApp((s) => s.command);
  const setTab = useApp((s) => s.setTab);
  const setSpeed = useApp((s) => s.setSpeed);
  return (
    <section className="panel" aria-label="Scenario library">
      <h2><span>Scenario library</span><span className="hint">{SCENARIOS.length} scenarios · layouts <Tag p="ASSUMED" /></span></h2>
      <div className="hint" style={{ marginBottom: 10 }}>Loading a scenario first puts the power network and signalling back to nominal, then applies the scenario. Train faults, holds and speed limits you set are kept.</div>
      {GROUPS.map((g) => (
        <div key={g.id} className="lab-group">
          <h3>{g.name}</h3>
          <div className="lab-cards">
            {g.ids.map((id) => {
              const s = SCENARIOS.find((x) => x.id === id)!;
              const on = snap.scenario === id;
              return (
                <article key={id} className={`lab-card${on ? ' on' : ''}`}>
                  <div className="lab-card-title"><strong>{s.name}</strong>{on && <span className="lab-badge">Active</span>}</div>
                  <p>{s.description}</p>
                  <div className="hint">Affects: {AFFECTS[id]}</div>
                  <div className="lab-card-actions">
                    <button className={`small ${on ? 'on' : ''}`} onClick={() => command({ type: 'scenario', id })}>{on ? 'Reload' : 'Load'}</button>
                    <button className="small" onClick={() => { command({ type: 'scenario', id }); setSpeed(60); }} title="Load and run at 60x">Load and run 60x</button>
                    {id !== 'normal' && <button className="small" onClick={() => setTab(g.tab)}>Open {g.tab === 'electrical' ? 'Electrical' : 'Signalling'}</button>}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}

function RunPanel({ snap }: { snap: Snapshot }) {
  const run = useApp((s) => s.labRun);
  if (!run) return null;
  const net = (snap.totals.tractionImportKWh - snap.totals.exportKWh - run.startNetKWh) / 1000;
  const elapsed = snap.t - run.startT;
  const now = run.samples[run.samples.length - 1];
  const raised = snap.alarms.filter((a) => a.raisedAt >= run.startT).length;
  return (
    <section className="panel" aria-label="Current run">
      <h2><span>Current run · {scenarioName(run.scenario)}</span><Tag p="SIMULATED" long /></h2>
      <Row label="Loaded at (sim time)"><span className="mono">{fmtTime(run.startT)}</span></Row>
      <Row label="Running for"><span className="mono">{fmtDur(elapsed)}</span></Row>
      <Row label="Lowest pantograph voltage this run"><Value v={run.lowestKV} unit="kV" p="SIMULATED" /></Row>
      <Row label="Average train delay now"><Value v={now?.avgDelayMin} unit="min" p="SIMULATED" /></Row>
      <Row label="Average train delay at load"><Value v={run.startAvgDelayMin} unit="min" p="SIMULATED" /></Row>
      <Row label="Worst average delay this run"><Value v={run.maxDelayMin} unit="min" p="SIMULATED" /></Row>
      <Row label="Net traction energy this run"><Value v={net} unit="MWh" p="SIMULATED" digits={2} /></Row>
      <Row label="Alarms raised this run"><Value v={raised} p="SIMULATED" digits={0} /></Row>
      <Row label="ETCS brake interventions this run"><Value v={snap.signalling.interventions - run.startInterventions} p="SIMULATED" digits={0} /></Row>
      <div className="traces">
        <Trace samples={run.samples} pick={(s) => s.minKV} label="Lowest pantograph voltage" unit="kV" />
        <Trace samples={run.samples} pick={(s) => s.avgDelayMin} label="Average train delay" unit="min" color="var(--warn)" />
        <Trace samples={run.samples} pick={(s) => s.netMW} label="Net traction load" unit="MW" digits={2} color="var(--pub)" />
        <Trace samples={run.samples} pick={(s) => s.alarms} label="Open alarms" unit="" digits={0} color="var(--high)" />
      </div>
      <div className="hint" style={{ marginTop: 8 }}>A new run starts when a scenario is loaded or the simulation is reset. Speed up time from the header to see the effect sooner.</div>
    </section>
  );
}

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="lab-field"><span>{label}</span>{children}</label>
);

function FaultBench({ snap }: { snap: Snapshot }) {
  const command = useApp((s) => s.command);
  const trains = snap.trains.filter((t) => t.mode !== 'finished');
  const sig = snap.signalling;
  const net = snap.network;
  const [trainId, setTrainId] = useState('');
  const [car, setCar] = useState(3);
  const [bogie, setBogie] = useState<0 | 1>(0);
  const pantoCars = EMU8_CONSIST.filter((c) => c.pantograph).map((c) => c.index);
  const [pantoCar, setPantoCar] = useState(pantoCars[0]);
  const [tpsId, setTpsId] = useState(net.tps[0]?.id ?? '');
  const feeders = net.tps.flatMap((t) => [t.feeders.A, t.feeders.B]);
  const [feederId, setFeederId] = useState(feeders[0]?.id ?? '');
  const [blockId, setBlockId] = useState(sig.blocks[0]?.id ?? '');
  const [btsId, setBtsId] = useState(sig.bts[0]?.id ?? '');
  const [fibreId, setFibreId] = useState(sig.fibre[0]?.id ?? '');

  const train = trains.find((t) => t.id === trainId) ?? trains[0];
  const tps = net.tps.find((t) => t.id === tpsId);
  const feeder = feeders.find((f) => f.id === feederId);
  const block = sig.blocks.find((b) => b.id === blockId);
  const bts = sig.bts.find((b) => b.id === btsId);
  const fibre = sig.fibre.find((f) => f.id === fibreId);

  return (
    <section className="panel" aria-label="Fault injection">
      <h2><span>Fault injection workbench</span><Tag p="SIMULATED" long /></h2>
      <div className="hint" style={{ marginBottom: 10 }}>Build your own scenario by combining faults on top of the loaded one. Everything here only changes the simulation.</div>
      <div className="lab-bench">
        <fieldset>
          <legend>Rolling stock</legend>
          {!train ? <div className="hint">No train in service right now. Start one from Operations or speed up time.</div> : (
            <>
              <Field label="Train">
                <select value={train.id} onChange={(e) => setTrainId(e.target.value)}>{trains.map((t) => <option key={t.id} value={t.id}>{t.id} · {t.serviceId}</option>)}</select>
              </Field>
              <div className="lab-inline">
                <Field label="Car"><select value={car} onChange={(e) => setCar(Number(e.target.value))}>{EMU8_CONSIST.map((c) => <option key={c.index} value={c.index}>{c.index}</option>)}</select></Field>
                <Field label="Bogie"><select value={bogie} onChange={(e) => setBogie(Number(e.target.value) as 0 | 1)}><option value={0}>1</option><option value={1}>2</option></select></Field>
                <button className="small" onClick={() => command({ type: 'fault', trainId: train.id, kind: 'hot-axle', car, bogie })}>Bearing defect</button>
              </div>
              <div className="lab-inline">
                <Field label="Pantograph car"><select value={pantoCar} onChange={(e) => setPantoCar(Number(e.target.value))}>{pantoCars.map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>
                <button className="small" onClick={() => command({ type: 'fault', trainId: train.id, kind: 'pantograph', car: pantoCar })}>Pantograph fault</button>
              </div>
              <button className="small" onClick={() => command({ type: 'clear-faults', trainId: train.id })}>Clear faults on {train.id}</button>
            </>
          )}
        </fieldset>
        <fieldset>
          <legend>Traction power</legend>
          <div className="lab-inline">
            <Field label="Substation"><select value={tpsId} onChange={(e) => setTpsId(e.target.value)}>{net.tps.map((t) => <option key={t.id} value={t.id}>{t.id}{t.available ? '' : ' (out)'}</option>)}</select></Field>
            {tps && <button className="small" onClick={() => command({ type: 'tps', tpsId: tps.id, available: !tps.available })}>{tps.available ? 'Take out of service' : 'Restore'}</button>}
          </div>
          <div className="lab-inline">
            <Field label="Feeder breaker"><select value={feederId} onChange={(e) => setFeederId(e.target.value)}>{feeders.map((f) => <option key={f.id} value={f.id}>{f.id}{f.closed ? '' : ' (open)'}</option>)}</select></Field>
            {feeder && <button className="small" onClick={() => command({ type: 'breaker', feederId: feeder.id, closed: !feeder.closed })}>{feeder.closed ? 'Trip (open)' : 'Close'}</button>}
          </div>
        </fieldset>
        <fieldset>
          <legend>Signalling and telecoms</legend>
          <div className="lab-inline">
            <Field label="Axle-counter block"><select value={blockId} onChange={(e) => setBlockId(e.target.value)}>{sig.blocks.map((b) => <option key={b.id} value={b.id}>{b.id}{b.failed ? ' (failed)' : ''}</option>)}</select></Field>
            {block && <button className="small" onClick={() => command({ type: 'block', blockId: block.id, action: block.failed ? 'reset' : 'fail' })}>{block.failed ? 'Reset' : 'Fail'}</button>}
          </div>
          <div className="lab-inline">
            <Field label="GSM-R site"><select value={btsId} onChange={(e) => setBtsId(e.target.value)}>{sig.bts.map((b) => <option key={b.id} value={b.id}>{b.id} · km {(b.chainage / 1000).toFixed(0)}{b.up ? '' : ' (down)'}</option>)}</select></Field>
            {bts && <button className="small" onClick={() => command({ type: 'bts', btsId: bts.id, up: !bts.up })}>{bts.up ? 'Take down' : 'Restore'}</button>}
          </div>
          <div className="lab-inline">
            <Field label="Fibre link"><select value={fibreId} onChange={(e) => setFibreId(e.target.value)}>{sig.fibre.map((f) => <option key={f.id} value={f.id}>{f.id} · {f.fromStation} - {f.toStation}{f.ok ? '' : ' (cut)'}</option>)}</select></Field>
            {fibre && <button className="small" onClick={() => command({ type: 'fibre', linkId: fibre.id, ok: !fibre.ok })}>{fibre.ok ? 'Cut' : 'Repair'}</button>}
          </div>
        </fieldset>
      </div>
    </section>
  );
}

function DeviationsPanel({ snap }: { snap: Snapshot }) {
  const command = useApp((s) => s.command);
  const list = deviations(snap);
  const restoreAll = () => {
    command({ type: 'scenario', id: 'normal' });
    for (const d of list) if (d.dept === 'Mechanical' || d.dept === 'Operations') d.restore?.forEach(command);
  };
  return (
    <section className="panel" aria-label="Active deviations">
      <h2><span>Active deviations ({list.length})</span>{list.length > 0 && <button className="small" onClick={restoreAll}>Restore everything to normal</button>}</h2>
      {list.length === 0 && <div className="hint">The line is in its nominal state. Load a scenario or inject a fault to start an experiment.</div>}
      <ul className="lab-devs">
        {list.map((d) => (
          <li key={d.key}>
            <span className="lab-dept">{d.dept}</span>
            <span className="grow-text">{d.text}</span>
            {d.restore && <button className="small" onClick={() => d.restore!.forEach(command)}>Restore</button>}
          </li>
        ))}
      </ul>
      {snap.disabledServices.length > 0 && <div className="hint" style={{ marginTop: 6 }}>{snap.disabledServices.length} timetable service(s) are switched off on the Operations page; restoring does not change that.</div>}
    </section>
  );
}

/** Simulation Lab: guided experiments first, then one place to load scenarios, inject faults, and watch their impact. */
export function ScenarioLab({ snap }: { snap: Snapshot }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="hint lab-intro">
        Follow a guided experiment, or build your own from the scenario library and the fault workbench. Everything runs only in this simulator; the layouts are <Tag p="ASSUMED" long /> and every result is <Tag p="SIMULATED" long />.
      </div>
      <GuidedExperiments />
      <div className="row">
        <div className="grow"><ScenarioLibrary snap={snap} /></div>
        <div className="side"><RunPanel snap={snap} /></div>
      </div>
      <div className="row">
        <div className="grow"><FaultBench snap={snap} /></div>
        <div className="side" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}><DeviationsPanel snap={snap} /><EventsPanel snap={snap} /></div>
      </div>
    </div>
  );
}
