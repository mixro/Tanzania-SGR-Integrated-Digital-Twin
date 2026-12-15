import { useState } from 'react';
import { CTC_STATION, RBC_AREAS, SIGNALLING } from '../../data/signalling';
import { SCENARIOS, SIGNALLING_SCENARIOS, type Snapshot, type TrainView } from '../../engine/sim';
import type { Block } from '../../engine/signalling';
import { useApp } from '../store';
import { Tag, Value } from '../ui/Value';
import { EventsPanel } from './Panels';

const W = 1000;
const X0 = 56;
const XW = 880;
const Y_LINE = 92;
const Y_LOOP = 76;
const Y_RADIO = 178;
const Y_FIBRE = 222;

const BLOCK_FILL: Record<string, string> = {
  free: 'var(--ctc-free)',
  reserved: 'var(--ctc-reserved)',
  occupied: 'var(--ctc-occupied)',
  failed: 'var(--ctc-failed)',
  sweep: 'var(--warn)',
};

const MODE_TEXT: Record<string, string> = {
  FS: 'Full Supervision',
  OS: 'On Sight',
  SR: 'Staff Responsible',
  SB: 'Standby (held)',
};

/** CTC / dispatcher view: single-track diagram, routes, movement authorities, RBC sessions, radio and fibre. */
export function SignallingView({ snap }: { snap: Snapshot }) {
  const command = useApp((s) => s.command);
  const select = useApp((s) => s.select);
  const selected = useApp((s) => s.selectedTrain);
  const [blockSel, setBlockSel] = useState<string | null>(null);
  const sig = snap.signalling;
  const L = snap.corridorLengthM;
  const x = (ch: number) => X0 + (ch / L) * XW;
  const stations = sig.stations.map((st, i) => ({ ...st, ch: i === 0 ? 0 : sig.sections[i - 1].toCh }));
  const blockFill = (b: Block) => BLOCK_FILL[b.state === 'free' && b.reservedBy ? 'reserved' : b.state];
  const morCh = stations.find((s) => s.id === 'MOR')!.ch;
  const block = sig.blocks.find((b) => b.id === blockSel) ?? null;
  const cuts = sig.fibre.filter((f) => !f.ok).length;
  const live = snap.trains.filter((t) => t.mode !== 'finished');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <section className="panel">
        <h2>
          <span>CTC track diagram · single track, crossing loops, ETCS Level 2</span>
          <span className="controls">
            {SCENARIOS.filter((s) => s.id === 'normal' || SIGNALLING_SCENARIOS.includes(s.id)).map((s) => (
              <button key={s.id} className={`small ${snap.scenario === s.id ? 'on' : ''}`} title={s.description} onClick={() => command({ type: 'scenario', id: s.id })}>{s.name}</button>
            ))}
          </span>
        </h2>
        <div className="hint" style={{ marginBottom: 8 }}>
          A training and planning model, not TRC's signalling layout. Track layout, block lengths, radio sites and fibre route are <Tag p="ASSUMED" long />; train control type <Tag p="PUBLISHED" sourceId="fs-engineering-sgr" />; every state shown is <Tag p="SIMULATED" long />. Read-only: nothing here connects to a real interlocking or RBC.
          {' '}Click a block to fail or reset it, a radio site or fibre link to take it out of service.
        </div>
        <svg viewBox={`0 0 ${W} 250`} role="img" aria-label="CTC track diagram" style={{ width: '100%', height: 'auto' }}>
          {/* RBC areas */}
          {RBC_AREAS.map((r, i) => {
            const a = i === 0 ? 0 : morCh, b = i === 0 ? morCh : L;
            return (
              <g key={r.id}>
                <rect x={x(a)} y={4} width={x(b) - x(a)} height={14} fill={i ? 'var(--ctc-band2)' : 'var(--ctc-band1)'} rx={3} />
                <text x={(x(a) + x(b)) / 2} y={15} fontSize={10} fill="var(--quiet)" textAnchor="middle">{r.id} · {r.name}</text>
              </g>
            );
          })}
          {/* Direction locks */}
          {sig.sections.map((s) => s.lock !== 0 && (
            <text key={s.id} x={(x(s.fromCh) + x(s.toCh)) / 2} y={Y_LINE - 26} fontSize={12} fill="var(--ctc-green)" textAnchor="middle" className="mono">
              {s.lock === 1 ? `${s.id} ▶` : `◀ ${s.id}`}
            </text>
          ))}
          {/* Blocks */}
          {sig.blocks.map((b) => (
            <rect key={b.id} x={x(b.fromCh) + 0.6} y={Y_LINE - 4} width={Math.max(0.8, x(b.toCh) - x(b.fromCh) - 1.2)} height={8}
              fill={blockFill(b)} stroke={b.id === blockSel ? 'var(--ctc-sel)' : 'none'} strokeWidth={1}
              style={{ cursor: 'pointer' }} onClick={() => setBlockSel(b.id)}>
              <title>{`${b.id}: ${b.state}${b.reservedBy ? `, in MA of ${b.reservedBy}` : ''}${b.occupiedBy.length ? `, occupied by ${b.occupiedBy.join(', ')}` : ''}`}</title>
            </rect>
          ))}
          {/* Stations and loops */}
          {stations.map((s, i) => {
            const sx = x(s.ch);
            const loop = i > 0 && i < stations.length - 1;
            return (
              <g key={s.id}>
                {loop && <path d={`M ${sx - 9} ${Y_LINE} L ${sx - 5} ${Y_LOOP} L ${sx + 5} ${Y_LOOP} L ${sx + 9} ${Y_LINE}`} fill="none" stroke="var(--ctc-loop)" strokeWidth={1.4} />}
                <line x1={sx} x2={sx} y1={Y_LINE + 6} y2={Y_LINE + 12} stroke="var(--ink)" />
                <text x={sx} y={Y_LINE + 22} fontSize={10} fill={s.indication ? 'var(--ctc-label)' : 'var(--svg-off)'} textAnchor="start" transform={`rotate(30 ${sx} ${Y_LINE + 22})`}>
                  {s.name}{s.id === CTC_STATION ? ' (CTC)' : ''}{s.indication ? '' : ' · no indication'}
                </text>
                {!s.indication && <circle cx={sx} cy={Y_LOOP - 8} r={5} fill="none" stroke="var(--ctc-failed)" strokeDasharray="2 2" />}
              </g>
            );
          })}
          {/* Movement authorities and trains */}
          {live.map((t) => <TrainGlyph key={t.id} t={t} x={x} stations={stations} sel={t.id === selected} onClick={() => select(t.id)} />)}
          {/* GSM-R */}
          <text x={X0 - 50} y={Y_RADIO + 4} fontSize={10} fill="var(--quiet)">GSM-R</text>
          {sig.bts.map((b) => {
            const r = (SIGNALLING.btsRangeM.value / L) * XW;
            return (
              <g key={b.id} style={{ cursor: 'pointer' }} onClick={() => command({ type: 'bts', btsId: b.id, up: !b.up })}>
                {b.up && <rect x={x(b.chainage) - r} y={Y_RADIO - 2} width={2 * r} height={4} fill="var(--radio-cov)" opacity={0.5} />}
                <circle cx={x(b.chainage)} cy={Y_RADIO} r={b.connected.length ? 3.4 : 2.4} fill={b.up ? (b.connected.length ? 'var(--radio-on)' : 'var(--radio-idle)') : 'var(--ctc-occupied)'} />
                <title>{`${b.id} at km ${(b.chainage / 1000).toFixed(1)}: ${b.up ? 'in service' : 'OUT OF SERVICE'}${b.connected.length ? `, serving ${b.connected.join(', ')}` : ''}. Click to toggle.`}</title>
              </g>
            );
          })}
          {/* Fibre */}
          <text x={X0 - 50} y={Y_FIBRE + 4} fontSize={10} fill="var(--quiet)">Fibre</text>
          {sig.fibre.map((f, i) => {
            const a = x(stations[i].ch), b = x(stations[i + 1].ch);
            return (
              <g key={f.id} style={{ cursor: 'pointer' }} onClick={() => command({ type: 'fibre', linkId: f.id, ok: !f.ok })}>
                <rect x={a} y={Y_FIBRE - 6} width={b - a} height={12} fill="transparent" />
                <line x1={a + 2} x2={b - 2} y1={Y_FIBRE} y2={Y_FIBRE} stroke={f.ok ? 'var(--fibre)' : 'var(--ctc-occupied)'} strokeWidth={2} strokeDasharray={f.ok ? undefined : '4 3'} />
                {!f.ok && <text x={(a + b) / 2} y={Y_FIBRE + 4} fontSize={12} fill="var(--ctc-occupied)" textAnchor="middle">✕</text>}
                <title>{`${f.id} ${f.fromStation} – ${f.toStation}: ${f.ok ? 'OK' : 'CUT'}. Click to toggle.`}</title>
              </g>
            );
          })}
        </svg>
        <div className="controls" style={{ fontSize: 12, marginTop: 6 }}>
          {Object.entries({ free: 'Free', reserved: 'In a movement authority', occupied: 'Occupied (axle counter)', failed: 'Failed / disturbed', sweep: 'Reset, awaiting sweep' }).map(([k, label]) => (
            <span key={k}><span style={{ display: 'inline-block', width: 14, height: 8, background: BLOCK_FILL[k], marginRight: 5, borderRadius: 2 }} />{label}</span>
          ))}
          <span>▶ / ◀ direction lock set by the interlocking</span>
          <span>Fibre: {cuts === 0 ? 'ring intact' : cuts === 1 ? 'one cut, no redundancy' : `${cuts} cuts, stations isolated`}</span>
        </div>
        {block && (
          <div className="controls" style={{ marginTop: 10 }}>
            <strong className="mono">Block {block.id}</strong>
            <span>km <Value v={block.fromCh / 1000} p="ASSUMED" /> – <Value v={block.toCh / 1000} p="ASSUMED" /></span>
            <span>State: {block.state}{block.occupiedBy.length ? ` (${block.occupiedBy.join(', ')})` : ''}</span>
            <button className="small" disabled={block.failed} onClick={() => command({ type: 'block', blockId: block.id, action: 'fail' })}>Inject axle-counter failure</button>
            <button className="small" disabled={!block.failed} onClick={() => command({ type: 'block', blockId: block.id, action: 'reset' })}>Reset (sweep on sight)</button>
            <button className="small" onClick={() => setBlockSel(null)}>Close</button>
          </div>
        )}
      </section>

      <div className="row">
        <section className="panel grow">
          <h2><span>RBC sessions and movement authorities</span><Tag p="SIMULATED" long /></h2>
          <div className="scroll">
            <table>
              <thead><tr><th>Train</th><th>RBC</th><th>Radio</th><th>ETCS mode</th><th>MA ahead</th><th>Permitted</th><th>Speed</th><th>Waiting</th><th></th></tr></thead>
              <tbody>
                {live.map((t) => {
                  const held = sig.holds.includes(t.id);
                  return (
                    <tr key={t.id} className={t.id === selected ? 'sel' : ''} onClick={() => select(t.id)} style={{ cursor: 'pointer' }}>
                      <td className="mono">{t.id}</td>
                      <td className="mono">{t.etcs.rbc}</td>
                      <td className="mono" style={{ color: t.etcs.radio ? undefined : 'var(--ctc-occupied)' }}>{t.etcs.radio ?? `lost ${Math.round(t.etcs.radioLostS)} s`}</td>
                      <td title={MODE_TEXT[t.etcs.mode]}>{t.etcs.mode}{t.etcs.intervention ? ' · BRAKE' : ''}</td>
                      <td><Value v={t.etcs.distToEoa / 1000} unit="km" p="SIMULATED" digits={1} /></td>
                      <td><Value v={t.etcs.permittedMs * 3.6} unit="km/h" p="SIMULATED" digits={0} /></td>
                      <td><Value v={t.speed * 3.6} unit="km/h" p="SIMULATED" digits={0} /></td>
                      <td>{t.held ? <Value v={t.etcs.heldS / 60} unit="min" p="SIMULATED" digits={0} /> : '—'}</td>
                      <td><button className={`small ${held ? 'on' : ''}`} onClick={(e) => { e.stopPropagation(); command({ type: 'hold', trainId: t.id, held: !held }); }}>{held ? 'Release' : 'Hold at station'}</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {live.length === 0 && <div className="hint">No trains in service at this time.</div>}
          <div className="hint" style={{ marginTop: 8 }}>
            Routes are set automatically up to <Value v={SIGNALLING.routeHorizonM.value / 1000} unit="km" p="ASSUMED" digits={0} /> ahead; a train may enter a line section only when no opposing train holds it, so opposing trains cross in station loops.
            Out of radio coverage a train keeps its last authority for <Value v={SIGNALLING.radioTimeoutS.value} unit="s" p="ASSUMED" digits={0} />, then brakes to a stop and continues in Staff Responsible at <Value v={SIGNALLING.sweepSpeedKmh.value} unit="km/h" p="ASSUMED" digits={0} /> once authorised.
            ETCS brake interventions today: <Value v={sig.interventions} p="SIMULATED" digits={0} />.
          </div>
        </section>
        <div className="side"><EventsPanel snap={snap} department="signalling" /></div>
      </div>
    </div>
  );
}

function TrainGlyph({ t, x, stations, sel, onClick }: { t: TrainView; x: (ch: number) => number; stations: { ch: number }[]; sel: boolean; onClick: () => void }) {
  const tx = x(t.chainage);
  const inLoop = t.speed < 0.3 && stations.some((s, i) => i > 0 && i < stations.length - 1 && Math.abs(s.ch - t.chainage) < 300);
  const y = inLoop ? Y_LOOP : Y_LINE;
  const eoa = t.etcs.eoa;
  const col = t.etcs.radio === null ? 'var(--ctc-occupied)' : t.etcs.mode === 'OS' || t.etcs.mode === 'SR' ? 'var(--warn)' : 'var(--ctc-green)';
  const d = t.direction;
  return (
    <g style={{ cursor: 'pointer' }} onClick={onClick}>
      {eoa !== null && Math.abs(x(eoa) - tx) > 0.5 && (
        <g>
          <line x1={tx} x2={x(eoa)} y1={Y_LINE + (d === 1 ? -10 : 10)} y2={Y_LINE + (d === 1 ? -10 : 10)} stroke={col} strokeWidth={2} opacity={0.85} />
          <line x1={x(eoa)} x2={x(eoa)} y1={Y_LINE + (d === 1 ? -14 : 6)} y2={Y_LINE + (d === 1 ? -6 : 14)} stroke={col} strokeWidth={2} />
        </g>
      )}
      <path d={`M ${tx} ${y} l ${-d * 9} -6 l 0 12 z`} fill={sel ? 'var(--ctc-sel)' : t.held ? 'var(--warn)' : 'var(--ink)'} stroke="var(--ctc-stroke)" strokeWidth={0.8} />
      <text x={tx} y={y + (d === 1 ? -9 : 20)} fontSize={9.5} fill="var(--ink)" textAnchor="middle" className="mono">{t.id.replace('-', '')}</text>
      <title>{`${t.id} ${t.serviceId}: ${(t.speed * 3.6).toFixed(0)} km/h, ETCS ${t.etcs.mode}, MA ${(t.etcs.distToEoa / 1000).toFixed(1)} km${t.held ? ', waiting' : ''}`}</title>
    </g>
  );
}
