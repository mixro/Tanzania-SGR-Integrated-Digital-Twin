import type { Provenance } from '../../engine/types';
import { SOURCES } from '../../data/sources';

const CLS: Record<Provenance, string> = {
  PUBLISHED: 'pub', DESIGN: 'des', DERIVED: 'der', ASSUMED: 'asm', SIMULATED: 'sim', LIVE: 'live',
};
const SHORT: Record<Provenance, string> = {
  PUBLISHED: 'PUB', DESIGN: 'DESIGN', DERIVED: 'DERIVED', ASSUMED: 'ASSUMED', SIMULATED: 'SIM', LIVE: 'LIVE',
};

export function Tag({ p, long, sourceId }: { p: Provenance; long?: boolean; sourceId?: string }) {
  const src = sourceId ? SOURCES.find((s) => s.id === sourceId) : undefined;
  const title = src ? `${p}: ${src.publisher}, ${src.title} (${src.date})` : p;
  return (
    <span className={`tag ${CLS[p]}`} title={title}>
      {long ? p : SHORT[p]}
    </span>
  );
}

/**
 * The only way a number is rendered in this app: value + unit + provenance tag.
 * A value without provenance cannot be displayed (the prop is required).
 */
export function Value({ v, unit, p, digits = 1, sourceId, big }: {
  v: number | null | undefined; unit?: string; p: Provenance; digits?: number; sourceId?: string; big?: boolean;
}) {
  const text = v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return (
    <span className={`value ${big ? 'big' : ''}`} data-provenance={p}>
      <span className="mono">{text}</span>
      {unit && <span className="unit"> {unit}</span>}
      <Tag p={p} sourceId={sourceId} />
    </span>
  );
}

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="kv">
      <span>{label}</span>
      {children}
    </div>
  );
}
