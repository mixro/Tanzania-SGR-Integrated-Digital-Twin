import { useEffect, useRef } from 'react';
import { Map as MlMap, NavigationControl, ScaleControl, setWorkerUrl, type GeoJSONSource, type MapLayerMouseEvent, type StyleSpecification } from 'maplibre-gl';
// Vite must emit MapLibre's worker as an asset; point MapLibre at it explicitly.
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { DISPLAY_SECTIONS, ALIGNMENT_NOTE } from '../../data/corridor';
import { Corridor } from '../../engine/corridor';
import { useApp } from '../store';
import { Tag } from '../ui/Value';

setWorkerUrl(mapWorkerUrl);

const corridor = new Corridor();
const BASEMAP = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
const FALLBACK: StyleSpecification = {
  version: 8,
  glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
  sources: {},
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#10191e' } }],
};

const fc = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features });

function arrowImage(): ImageData {
  const s = 48;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d')!;
  g.fillStyle = '#3DD6C6';
  g.strokeStyle = '#0E1417';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(s / 2, 4);
  g.lineTo(s - 10, s - 8);
  g.lineTo(s / 2, s - 16);
  g.lineTo(10, s - 8);
  g.closePath();
  g.fill();
  g.stroke();
  return g.getImageData(0, 0, s, s);
}

/** Use a font the loaded basemap's glyph server actually has. */
function styleFont(map: MlMap): string[] {
  for (const l of map.getStyle().layers ?? []) {
    const f = l.type === 'symbol' ? (l.layout as Record<string, unknown> | undefined)?.['text-font'] : undefined;
    if (Array.isArray(f) && f.every((x) => typeof x === 'string')) return f as string[];
  }
  return ['Open Sans Regular'];
}

function addLayers(map: MlMap) {
  const font = styleFont(map);
  if (!map.hasImage('train-arrow')) map.addImage('train-arrow', arrowImage(), { pixelRatio: 2 });
  map.addSource('sections', {
    type: 'geojson',
    data: fc(DISPLAY_SECTIONS.map((s) => ({ type: 'Feature', properties: { status: s.status, name: s.name }, geometry: { type: 'LineString', coordinates: s.coords } }))),
  });
  map.addSource('alignment', { type: 'geojson', data: fc([{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: corridor.ref.coords } }]) });
  map.addSource('stations', {
    type: 'geojson',
    data: fc(corridor.stations.map((s) => ({ type: 'Feature', properties: { name: s.name, major: s.major }, geometry: { type: 'Point', coordinates: s.lngLat } }))),
  });
  map.addSource('trains', { type: 'geojson', data: fc([]) });

  map.addLayer({ id: 'sec-op', type: 'line', source: 'sections', filter: ['==', ['get', 'status'], 'operational'], paint: { 'line-color': '#2a8f86', 'line-width': 3 } });
  map.addLayer({ id: 'sec-con', type: 'line', source: 'sections', filter: ['==', ['get', 'status'], 'construction'], paint: { 'line-color': '#b9a67c', 'line-width': 2.5, 'line-dasharray': [2, 2] } });
  map.addLayer({ id: 'sec-plan', type: 'line', source: 'sections', filter: ['==', ['get', 'status'], 'planned'], paint: { 'line-color': '#7d8a92', 'line-width': 1.5, 'line-dasharray': [1, 2] } });
  map.addLayer({ id: 'alignment', type: 'line', source: 'alignment', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#3DD6C6', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 3, 12, 6] } });
  map.addLayer({ id: 'stations', type: 'circle', source: 'stations', paint: { 'circle-radius': ['case', ['get', 'major'], 6, 4.5], 'circle-color': '#0E1417', 'circle-stroke-color': '#E6EDF0', 'circle-stroke-width': 2 } });
  map.addLayer({
    id: 'station-labels', type: 'symbol', source: 'stations',
    layout: { 'text-field': ['get', 'name'], 'text-size': 12, 'text-offset': [0, 1.2], 'text-anchor': 'top', 'text-font': font },
    paint: { 'text-color': '#C9D3D8', 'text-halo-color': '#0E1417', 'text-halo-width': 1.5 },
  });
  map.addLayer({
    id: 'trains', type: 'symbol', source: 'trains',
    layout: {
      'icon-image': 'train-arrow', 'icon-rotate': ['get', 'bearing'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true,
      'icon-size': ['case', ['get', 'selected'], 1.25, 0.9],
      'text-field': ['get', 'label'], 'text-size': 11, 'text-offset': [0, -1.8], 'text-allow-overlap': true, 'text-font': font,
    },
    paint: { 'text-color': '#F2F7F8', 'text-halo-color': '#0E1417', 'text-halo-width': 2 },
  });
}

export function MapView({ height }: { height?: number }) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const ready = useRef(false);
  const snap = useApp((s) => s.snap);
  const selected = useApp((s) => s.selectedTrain);
  const follow = useApp((s) => s.follow);
  const select = useApp((s) => s.select);
  const setFollow = useApp((s) => s.setFollow);

  useEffect(() => {
    if (!el.current) return;
    const map = new MlMap({
      container: el.current,
      style: BASEMAP,
      bounds: [[35.5, -7.2], [39.5, -5.8]],
      fitBoundsOptions: { padding: 30 },
      attributionControl: { compact: true },
    });
    let fellBack = false;
    map.on('error', (e: { error?: { message?: string } }) => {
      // Basemap unreachable (offline, blocked): fall back to a plain background so the twin still works.
      if (!ready.current && !fellBack && String(e.error?.message ?? '').match(/style|fetch|Failed/i)) {
        fellBack = true;
        map.setStyle(FALLBACK);
      }
    });
    map.on('style.load', () => {
      addLayers(map);
      ready.current = true;
    });
    map.addControl(new NavigationControl({ showCompass: true }), 'top-right');
    map.addControl(new ScaleControl({ unit: 'metric' }), 'bottom-left');
    map.on('click', 'trains', (e: MapLayerMouseEvent) => {
      const id = e.features?.[0]?.properties?.id;
      if (id) select(String(id));
    });
    map.on('mouseenter', 'trains', () => (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseleave', 'trains', () => (map.getCanvas().style.cursor = ''));
    map.on('dragstart', () => setFollow(false));
    mapRef.current = map;
    return () => {
      ready.current = false;
      map.remove();
    };
  }, [select, setFollow]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready.current || !snap) return;
    const src = map.getSource('trains') as GeoJSONSource | undefined;
    if (!src) return;
    src.setData(
      fc(snap.trains.filter((t) => t.mode !== 'finished').map((t) => ({
        type: 'Feature',
        properties: { id: t.id, bearing: t.bearing, selected: t.id === selected, label: `${t.id} ${(t.speed * 3.6).toFixed(0)} km/h` },
        geometry: { type: 'Point', coordinates: t.lngLat },
      }))),
    );
    if (follow && selected) {
      const t = snap.trains.find((x) => x.id === selected);
      if (t) map.easeTo({ center: t.lngLat, duration: 90, zoom: Math.max(map.getZoom(), 10) });
    }
  }, [snap, selected, follow]);

  const zoomAll = () => {
    setFollow(false);
    mapRef.current?.fitBounds([[35.5, -7.2], [39.5, -5.8]], { padding: 30 });
  };
  const zoomNetwork = () => {
    setFollow(false);
    mapRef.current?.fitBounds([[29.3, -7.3], [39.6, -2.3]], { padding: 30 });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="controls" style={{ justifyContent: 'space-between' }}>
        <div className="legend">
          <span><i style={{ height: 3, background: '#3DD6C6' }} />Simulated corridor</span>
          <span><i style={{ height: 3, background: '#2a8f86' }} />Operational, not simulated</span>
          <span><i style={{ borderTop: '3px dashed #b9a67c' }} />Under construction</span>
          <span><i style={{ borderTop: '2px dotted #7d8a92' }} />Planned</span>
        </div>
        <div className="controls">
          <button className={`small ${follow ? 'on' : ''}`} onClick={() => setFollow(!follow)} disabled={!selected}>Follow {selected ?? ''}</button>
          <button className="small" onClick={zoomAll}>Corridor</button>
          <button className="small" onClick={zoomNetwork}>Whole network</button>
        </div>
      </div>
      <div ref={el} className="map" style={height ? { height } : undefined} role="region" aria-label="Railway network map" />
      <div className="hint">
        Alignment <Tag p="DERIVED" /> approximate, not surveyed: {ALIGNMENT_NOTE} Station names <Tag p="PUBLISHED" sourceId="trc-about-sgr" />. Train positions <Tag p="SIMULATED" />. Click a train to inspect it.
      </div>
    </div>
  );
}
