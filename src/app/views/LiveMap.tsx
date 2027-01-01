import type { Snapshot } from '../../engine/sim';
import { useApp } from '../store';
import { Value } from '../ui/Value';
import { MapView } from './MapView';
import { modeText } from './Panels';

/** The whole railway on the map of Tanzania, driven by the same simulation as the 3D views. */
export function LiveMap({ snap }: { snap: Snapshot }) {
  const { selectedTrain, select, setFollow, setTab } = useApp();
  const trains = snap.trains.filter((t) => t.mode !== 'finished');
  return (
    <div className="row">
      <section className="panel grow" aria-label="Live map"><h2>Live map of the railway</h2><MapView height="min(62vh, 620px)" system /></section>
      <div className="side">
        <section className="panel" aria-label="Trains on the line">
          <h2>Trains on the line</h2>
          {trains.length === 0 ? <div className="hint">No train is running now. Trains appear 10 minutes before departure.</div> : (
            <>
              <div className="hint" style={{ marginBottom: 8 }}>Select a train to follow it. The 3D views show the same train at the same place.</div>
              <ul className="trainlist">
                {trains.map((t) => (
                  <li key={t.id}>
                    <button className={t.id === selectedTrain ? 'on' : ''} aria-pressed={t.id === selectedTrain} onClick={() => { select(t.id); setFollow(true); }}>
                      <strong>{t.id}</strong><Value v={t.speed * 3.6} unit="km/h" p="SIMULATED" digits={0} />
                      <small>{t.direction === 1 ? 'To Dodoma' : 'To Dar es Salaam'} · {modeText(t)}{t.nextStation ? ` · next ${t.nextStation}` : ''}</small>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="controls" style={{ marginTop: 10 }}>
                <button className="small" onClick={() => setTab('railway')}>See it in Railway 3D</button>
                <button className="small" onClick={() => setTab('train')}>See it in Train 3D</button>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
