import { SUPPLY } from '../../data/params';
import type { Snapshot } from '../../engine/sim';
import { useApp } from '../store';
import { Tag } from '../ui/Value';

const W = 1000;
const X0 = 30;
const X1 = 970;

/** Schematic one-line diagram of the 2x25 kV supply with a live voltage profile. Positions are ASSUMED. */
export function OneLine({ snap, interactive }: { snap: Snapshot; interactive?: boolean }) {
  const command = useApp((s) => s.command);
  const select = useApp((s) => s.select);
  const selected = useApp((s) => s.selectedTrain);
  const L = snap.corridorLengthM;
  const x = (ch: number) => X0 + (ch / L) * (X1 - X0);
  const net = snap.network;
  const yBus = 118;
  const yFeeder = 150;
  const yNeg = 162;

  // Voltage chart scale
  const vy0 = 230, vy1 = 330, vMin = 17, vMax = 28.5;
  const vy = (kv: number) => vy1 - ((Math.max(vMin, Math.min(vMax, kv)) - vMin) / (vMax - vMin)) * (vy1 - vy0);
  const prof = snap.voltageProfile.filter((p) => p.kv > 0);

  const loadColour = (l: number) => (l >= SUPPLY.loadingHigh.value ? 'var(--high)' : l >= SUPPLY.loadingWarn.value ? 'var(--warn)' : 'var(--sim)');

  return (
    <div>
      <svg viewBox={`0 0 ${W} 350`} role="img" aria-label="One-line diagram of traction substations, feeders, neutral sections and trains, with catenary voltage profile" style={{ width: '100%', height: 'auto' }}>
        <defs>
          <style>{`.flow{stroke-dasharray:6 6;animation:flow 1.2s linear infinite}.flow.rev{animation-direction:reverse}@keyframes flow{to{stroke-dashoffset:-12}}`}</style>
        </defs>
        {/* Grid bus */}
        <rect x={X0} y={8} width={X1 - X0} height={26} rx={6} fill="var(--panel2)" stroke="var(--svg-wire)" />
        <text x={X0 + 10} y={25} fontSize={12} fill="var(--ink)">TANESCO grid · 220 kV {net.gridFactor < 1 ? `(${(net.gridFactor * 100).toFixed(0)}%)` : ''}</text>
        <text x={X1 - 10} y={25} fontSize={11} fill="var(--des)" textAnchor="end">DESIGN</text>

        {net.tps.map((t) => {
          const cx = x(t.chainage);
          const c = t.available ? loadColour(t.loading) : 'var(--svg-off)';
          return (
            <g key={t.id}>
              <line x1={cx} y1={34} x2={cx} y2={62} stroke="var(--svg-wire)" />
              <rect x={cx - 46} y={62} width={92} height={40} rx={6} fill="var(--panel2)" stroke={c} strokeWidth={t.loading >= SUPPLY.loadingWarn.value || !t.available ? 2 : 1} />
              <text x={cx} y={79} fontSize={12} fontWeight={600} fill="var(--ink)" textAnchor="middle">{t.id}</text>
              <text x={cx} y={95} fontSize={11} fill={c} textAnchor="middle" className="mono">{t.available ? `${(t.loading * 100).toFixed(0)}% · ${t.powerMW.toFixed(1)} MW` : 'OUT'}</text>
              <line x1={cx} y1={102} x2={cx} y2={yBus} stroke="var(--svg-wire)" />
              {(['A', 'B'] as const).map((side) => {
                const f = t.feeders[side];
                const from = x(f.from), to = x(f.to);
                const live = t.available && f.closed;
                const extended = !t.available && net.extendedFeeding;
                const bx = side === 'A' ? cx - 14 : cx + 14;
                return (
                  <g key={side}>
                    <line x1={from} x2={to} y1={yFeeder} y2={yFeeder} stroke={live ? 'var(--sim)' : extended ? 'var(--pub)' : 'var(--svg-dead)'} strokeWidth={3} />
                    <line x1={from} x2={to} y1={yNeg} y2={yNeg} stroke={live || extended ? 'var(--sim)' : 'var(--svg-dead)'} strokeWidth={1.2} strokeDasharray="4 4" opacity={0.7} />
                    {live && t.currentA > 5 && (
                      <line x1={side === 'A' ? cx : cx} x2={side === 'A' ? from : to} y1={yFeeder - 6} y2={yFeeder - 6} stroke="var(--sim)" strokeWidth={1.5} className="flow" opacity={0.8} />
                    )}
                    <line x1={cx} y1={yBus} x2={bx} y2={yBus} stroke="var(--svg-wire)" />
                    <line x1={bx} y1={yBus} x2={bx} y2={yFeeder} stroke="var(--svg-wire)" />
                    <g
                      role={interactive ? 'button' : undefined}
                      tabIndex={interactive ? 0 : undefined}
                      aria-label={interactive ? `Breaker ${f.id} ${f.closed ? 'closed, activate to open' : 'open, activate to close'}` : undefined}
                      style={{ cursor: interactive ? 'pointer' : 'default' }}
                      onClick={() => interactive && command({ type: 'breaker', feederId: f.id, closed: !f.closed })}
                      onKeyDown={(e) => interactive && (e.key === 'Enter' || e.key === ' ') && command({ type: 'breaker', feederId: f.id, closed: !f.closed })}
                    >
                      <rect x={bx - 6} y={yBus + 6} width={12} height={12} fill={f.closed ? 'var(--sim)' : 'var(--bg)'} stroke={f.closed ? 'var(--sim)' : 'var(--high)'} strokeWidth={1.5} />
                    </g>
                  </g>
                );
              })}
            </g>
          );
        })}

        {net.neutral.map((ns) => (
          <g key={ns.id}>
            <rect x={x(ns.chainage) - 5} y={yFeeder - 10} width={10} height={20} rx={2} fill={ns.bypassClosed ? 'var(--pub)' : 'var(--warn)'} />
            <text x={x(ns.chainage)} y={yFeeder - 14} fontSize={10.5} fill="var(--quiet)" textAnchor="middle">{ns.id}</text>
          </g>
        ))}
        {net.ats.map((a) => <circle key={a.id} cx={x(a.chainage)} cy={yFeeder + 6} r={2.6} fill="var(--quiet)" />)}

        {snap.trains.filter((t) => t.mode !== 'finished').map((t) => {
          const tx = x(t.chainage);
          const sel = t.id === selected;
          const c = !t.energised ? 'var(--high)' : t.powerMW < 0 ? 'var(--pub)' : 'var(--sim)';
          return (
            <g key={t.id} style={{ cursor: 'pointer' }} onClick={() => select(t.id)}>
              <line x1={tx} x2={tx} y1={yNeg} y2={182} stroke={c} />
              <rect x={tx - 26} y={182} width={52} height={17} rx={3} fill={sel ? 'var(--svg-hi)' : c} />
              <text x={tx} y={194.5} fontSize={10.5} fontWeight={600} fill={sel ? 'var(--bg)' : 'var(--on-accent)'} textAnchor="middle" className="mono">{t.id}</text>
              <text x={tx} y={212} fontSize={10} fill="var(--quiet)" textAnchor="middle" className="mono">{t.powerMW.toFixed(1)} MW</text>
            </g>
          );
        })}

        {/* Voltage profile */}
        <line x1={X0} x2={X1} y1={vy(25)} y2={vy(25)} stroke="var(--grid)" />
        <line x1={X0} x2={X1} y1={vy(SUPPLY.undervoltageAlarmKV.value)} y2={vy(SUPPLY.undervoltageAlarmKV.value)} stroke="var(--alarm-med-line)" strokeDasharray="4 4" />
        <line x1={X0} x2={X1} y1={vy(SUPPLY.minKV.value)} y2={vy(SUPPLY.minKV.value)} stroke="var(--alarm-high-line)" strokeDasharray="2 4" />
        <text x={X1} y={vy(25) - 4} fontSize={10.5} fill="var(--quiet)" textAnchor="end">25 kV nominal</text>
        <text x={X1} y={vy(SUPPLY.undervoltageAlarmKV.value) - 4} fontSize={10.5} fill="var(--warn)" textAnchor="end">22 kV alarm</text>
        <text x={X1} y={vy(SUPPLY.minKV.value) - 4} fontSize={10.5} fill="var(--high)" textAnchor="end">19 kV Umin1</text>
        {prof.length > 1 && <polyline points={prof.map((p) => `${x(p.chainage)},${vy(p.kv)}`).join(' ')} fill="none" stroke="var(--pub)" strokeWidth={2} />}
        {prof.map((p, i) => <circle key={i} cx={x(p.chainage)} cy={vy(p.kv)} r={2.5} fill="var(--pub)" />)}
        <text x={X0} y={vy0 - 6} fontSize={11} fill="var(--pub)">Catenary voltage at TPS busbars and train pantographs (kV)</text>
        <text x={X0} y={346} fontSize={11} fill="var(--quiet)">Dar es Salaam · km 0</text>
        <text x={X1} y={346} fontSize={11} fill="var(--quiet)" textAnchor="end">Dodoma · km {(L / 1000).toFixed(0)}</text>
      </svg>
      <div className="hint">
        2x25 kV autotransformer feeding <Tag p="DESIGN" sourceId="trc-esia" />. TPS, AT and neutral-section positions <Tag p="ASSUMED" /> are schematic, not real sites. Voltages, loadings and power <Tag p="SIMULATED" />.
        {' '}Amber blocks are neutral sections; blue means bypassed for extended feeding. Dots are autotransformers.{interactive ? ' Click a breaker square to open or close it.' : ''}
      </div>
    </div>
  );
}
