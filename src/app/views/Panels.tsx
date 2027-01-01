import { EMU8, PUBLISHED_ENERGY } from '../../data/params';
import type { Snapshot, TrainView } from '../../engine/sim';
import { fmtHM, fmtTime, useApp } from '../store';
import { Row, Tag, Value } from '../ui/Value';

export function Kpis({ snap }: { snap: Snapshot }) {
  const active = snap.trains.filter((t) => t.mode !== 'finished');
  const open = snap.alarms.filter((a) => a.state !== 'cleared');
  const unacked = open.filter((a) => a.state === 'active').length;
  return (
    <div className="kpis">
      <div className="panel kpi"><div className="label">Trains in service</div><Value big v={active.length} digits={0} p="SIMULATED" /></div>
      <div className="panel kpi"><div className="label">Net traction load (all TPS)</div><Value big v={snap.totals.netLoadMW} unit="MW" p="SIMULATED" /></div>
      <div className="panel kpi"><div className="label">Lowest pantograph voltage</div><Value big v={snap.totals.minPantographKV} unit="kV" p="SIMULATED" /></div>
      <div className="panel kpi"><div className="label">Traction energy since start</div><Value big v={(snap.totals.tractionImportKWh - snap.totals.exportKWh) / 1000} unit="MWh" p="SIMULATED" digits={2} /></div>
      <div className={`panel kpi ${open.length ? 'alert' : ''}`}><div className="label">Active alarms ({unacked} unacknowledged)</div><Value big v={open.length} digits={0} p="SIMULATED" /></div>
    </div>
  );
}

export const modeText = (t: TrainView) => (t.mode === 'waiting' ? 'Waiting to depart' : t.mode === 'dwell' ? 'At platform' : t.mode === 'finished' ? 'Terminated' : t.speed > 0.5 ? 'Running' : 'Stopped');

const LIMITS = [40, 60, 80, 100, 120, 140];

/** Driver / dispatcher controls for the selected train. */
function TrainControl({ t, held }: { t: TrainView; held: boolean }) {
  const command = useApp((s) => s.command);
  if (t.mode === 'finished') return null;
  const atPlatform = t.mode === 'waiting' || t.mode === 'dwell';
  const limit = t.userLimitMs === null ? '' : String(Math.round(t.userLimitMs * 3.6));
  return (
    <div className="trainctl" role="group" aria-label={`Control ${t.id}`}>
      <button className={`small ${t.userStop ? 'on' : ''}`} onClick={() => command({ type: 'stop', trainId: t.id, stop: !t.userStop })}>
        {t.userStop ? 'Continue' : atPlatform ? 'Keep at platform' : 'Stop now'}
      </button>
      {atPlatform && (
        <button className={`small ${held ? 'on' : ''}`} onClick={() => command({ type: 'hold', trainId: t.id, held: !held })} title="Dispatcher hold: no route is set for this train">
          {held ? 'Release hold' : 'Hold (dispatcher)'}
        </button>
      )}
      <label className="hint">
        Speed limit{' '}
        <select value={limit} onChange={(e) => command({ type: 'speed-limit', trainId: t.id, kmh: e.target.value === '' ? null : Number(e.target.value) })}>
          <option value="">None (line speed)</option>
          {LIMITS.map((k) => <option key={k} value={k}>{k} km/h</option>)}
        </select>
      </label>
    </div>
  );
}

export function TrainPanel({ snap }: { snap: Snapshot }) {
  const selected = useApp((s) => s.selectedTrain);
  const select = useApp((s) => s.select);
  const setTab = useApp((s) => s.setTab);
  const tab = useApp((s) => s.tab);
  const t = snap.trains.find((x) => x.id === selected);
  return (
    <section className="panel" aria-label="Selected train">
      <h2>
        <span>{t ? `${t.id} · ${t.serviceId}` : 'No train selected'}</span>
        <select aria-label="Select train" value={selected ?? ''} onChange={(e) => select(e.target.value)}>
          {snap.trains.map((x) => <option key={x.id} value={x.id}>{x.id} {x.direction === 1 ? '→ Dodoma' : '→ Dar es Salaam'}</option>)}
        </select>
      </h2>
      {!t ? <div className="hint">Trains appear 10 minutes before their departure time.</div> : (
        <>
          <div className="hint">
            {EMU8.name.value}, {EMU8.cars.value} cars, {EMU8.seats.value} seats <Tag p="PUBLISHED" sourceId="irj-hyundai-rotem" /> · {t.direction === 1 ? 'Dar es Salaam → Dodoma' : 'Dodoma → Dar es Salaam'} · {modeText(t)}
          </div>
          <TrainControl t={t} held={snap.signalling.holds.includes(t.id)} />
          <div style={{ margin: '8px 0 4px' }} className="bar"><div style={{ width: `${(t.progress * 100).toFixed(1)}%` }} /></div>
          <div className="hint">Journey {(t.progress * 100).toFixed(0)}% · {(t.distanceM / 1000).toFixed(1)} km travelled</div>
          <Row label="Speed"><Value v={t.speed * 3.6} unit="km/h" p="SIMULATED" digits={0} /></Row>
          <Row label="Target / line speed"><span><Value v={t.targetSpeed * 3.6} unit="/" p="SIMULATED" digits={0} /> <Value v={t.lineSpeed * 3.6} unit="km/h" p="ASSUMED" digits={0} /></span></Row>
          <Row label="Next station · ETA"><span className="mono">{t.nextStation ?? '—'} · {t.etaS !== undefined ? fmtHM(t.etaS) : '—'}<Tag p="SIMULATED" /></span></Row>
          <Row label="Delay vs plan"><Value v={t.delayS / 60} unit="min" p="SIMULATED" digits={0} /></Row>
          <Row label="Pantograph voltage"><Value v={t.inNeutralSection ? 0 : t.pantographKV} unit="kV" p="SIMULATED" /></Row>
          <Row label="Power at pantograph"><Value v={t.powerMW} unit="MW" p="SIMULATED" digits={2} /></Row>
          <Row label="Line current"><Value v={t.currentA} unit="A" p="SIMULATED" digits={0} /></Row>
          <Row label="Tractive / electric brake effort"><span><Value v={t.tractionForceKN} unit="/" p="SIMULATED" digits={0} /> <Value v={t.electricBrakeKN} unit="kN" p="SIMULATED" digits={0} /></span></Row>
          <Row label="Auxiliary load"><Value v={EMU8.auxiliaryMW.value} unit="MW" p="ASSUMED" /></Row>
          <Row label="Energy drawn / regenerated"><span><Value v={t.energyKWh / 1000} unit="/" p="SIMULATED" digits={2} /> <Value v={t.regenKWh / 1000} unit="MWh" p="SIMULATED" digits={2} /></span></Row>
          <Row label="Passengers"><span><Value v={t.passengers} unit={`/ ${EMU8.seats.value}`} p="SIMULATED" digits={0} /></span></Row>
          <div className="chips">
            <div>Pantograph <strong>{t.pantographUp ? 'Up' : 'Down'}</strong></div>
            <div>Supply <strong className={t.energised && !t.inNeutralSection ? '' : 'bad'}>{!t.energised ? 'None' : t.inNeutralSection ? 'Neutral section' : 'Live'}</strong></div>
            <div>Doors <strong>{t.doorsOpen ? 'Open' : 'Closed'}</strong></div>
            <div>Brakes <strong>{t.brakeForceKN > 1 ? (t.electricBrakeKN >= t.brakeForceKN - 1 ? 'Electric' : 'Blended') : 'Released'}</strong></div>
          </div>
          {tab !== 'train' && <button style={{ marginTop: 10, width: '100%' }} onClick={() => setTab('train')}>Open 3D train twin</button>}
        </>
      )}
    </section>
  );
}

export function AlarmsPanel({ snap }: { snap: Snapshot }) {
  const command = useApp((s) => s.command);
  const open = snap.alarms.filter((a) => a.state !== 'cleared').sort((a, b) => (a.priority === b.priority ? b.raisedAt - a.raisedAt : a.priority === 'HIGH' ? -1 : 1));
  return (
    <section className="panel" aria-label="Alarms">
      <h2><span>Alarms</span><Tag p="SIMULATED" long /></h2>
      {open.length === 0 && <div className="hint">No active alarms.</div>}
      {open.map((a) => (
        <div key={a.id} className={`alarm ${a.priority} ${a.state}`}>
          <span className="mono" style={{ color: a.priority === 'HIGH' ? 'var(--high)' : 'var(--warn)' }}>{fmtHM(a.raisedAt)}</span>
          <div className="body"><strong>{a.text}</strong><span className="hint">{a.priority} · {a.department} · {a.state}</span></div>
          {a.state === 'active' && <button className="small" onClick={() => command({ type: 'ack', alarmId: a.id })}>Acknowledge</button>}
        </div>
      ))}
    </section>
  );
}

export function EventsPanel({ snap, department }: { snap: Snapshot; department?: string }) {
  const ev = snap.events.filter((e) => !department || e.department === department || e.department === 'system').slice().reverse();
  return (
    <section className="panel" aria-label="Event log">
      <h2><span>Event log</span><Tag p="SIMULATED" long /></h2>
      <div className="events">
        {ev.map((e, i) => <div key={i}><span className="t">{fmtTime(e.t)}</span><span>{e.text}</span></div>)}
      </div>
    </section>
  );
}

export function EnergyPanel({ snap }: { snap: Snapshot }) {
  const pe = PUBLISHED_ENERGY;
  const dailyPublished = (pe.tractionGWh.value * 1e6) / 365; // kWh/day
  const k = snap.totals;
  const simNet = k.tractionImportKWh - k.exportKWh;
  return (
    <section className="panel" aria-label="Energy">
      <h2><span>Energy · published baseline vs simulation</span><Tag p="PUBLISHED" long sourceId="trc-ghg-2025" /></h2>
      <div className="hint" style={{ marginBottom: 8 }}>TRC published figures, {pe.period}. Historical report values, not live readings.</div>
      <div style={{ display: 'grid', gridTemplateColumns: '90px minmax(0,1fr) auto', gap: '8px 10px', alignItems: 'center', fontSize: 13 }}>
        <span>Traction</span><div className="bar" style={{ height: 14 }}><div style={{ width: '100%', background: 'var(--pub)' }} /></div><Value v={pe.tractionGWh.value} unit="GWh" p="PUBLISHED" digits={2} sourceId="trc-ghg-2025" />
        <span>Stations</span><div className="bar" style={{ height: 14 }}><div style={{ width: `${(pe.stationsGWh.value / pe.tractionGWh.value) * 100}%`, background: 'var(--pub)' }} /></div><Value v={pe.stationsGWh.value} unit="GWh" p="PUBLISHED" digits={2} sourceId="trc-ghg-2025" />
      </div>
      <Row label="Published total / emissions"><span><Value v={pe.totalGWh.value} unit="GWh /" p="PUBLISHED" digits={2} sourceId="trc-ghg-2025" /> <Value v={pe.emissionsT.value} unit="tCO₂e" p="PUBLISHED" digits={0} sourceId="trc-ghg-2025" /></span></Row>
      <Row label="Published traction, daily average"><Value v={dailyPublished / 1000} unit="MWh/day" p="DERIVED" /></Row>
      <Row label="Simulated traction energy since start"><Value v={simNet / 1000} unit="MWh" p="SIMULATED" digits={2} /></Row>
      <Row label="Simulated regenerated (returned by trains)"><Value v={k.trainRegenKWh / 1000} unit="MWh" p="SIMULATED" digits={2} /></Row>
      <Row label="Simulated network losses"><Value v={k.lossesKWh / 1000} unit="MWh" p="SIMULATED" digits={2} /></Row>
      <Row label="Simulated emissions at TANESCO factor"><Value v={k.co2Kg / 1000} unit="tCO₂e" p="SIMULATED" digits={2} /></Row>
    </section>
  );
}
