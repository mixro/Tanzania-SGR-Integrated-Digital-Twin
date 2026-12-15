import { useEffect, useRef } from 'react';
import { Map as MlMap, NavigationControl, ScaleControl, setWorkerUrl, type GeoJSONSource, type MapLayerMouseEvent, type StyleSpecification } from 'maplibre-gl';
// Vite must emit MapLibre's worker as an asset; point MapLibre at it explicitly.
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { DISPLAY_SECTIONS, ALIGNMENT_NOTE } from '../../data/corridor';
import { Corridor } from '../../engine/corridor';
import { useApp } from '../store';
import { Tag } from '../ui/Value';
import { MAP_COLORS, useTheme, type Theme } from '../theme';

setWorkerUrl(mapWorkerUrl);

const corridor = new Corridor();
const fallback = (theme: Theme): StyleSpecification => ({
  version: 8,
  glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
  sources: {},
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': MAP_COLORS[theme].bg } }],
});

const fc = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features });

function arrowImage(theme: Theme): ImageData {
  const s = 48;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d')!;
  g.fillStyle = MAP_COLORS[theme].sim;
  g.strokeStyle = MAP_COLORS[theme].arrowStroke;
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

function addLayers(map: MlMap, theme: Theme) {
  const C = MAP_COLORS[theme];
  const font = styleFont(map);
  if (map.hasImage('train-arrow')) map.removeImage('train-arrow');
  map.addImage('train-arrow', arrowImage(theme), { pixelRatio: 2 });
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

  map.addLayer({ id: 'sec-op', type: 'line', source: 'sections', filter: ['==', ['get', 'status'], 'operational'], paint: { 'line-color': C.op, 'line-width': 3 } });
  map.addLayer({ id: 'sec-con', type: 'line', source: 'sections', filter: ['==', ['get', 'status'], 'construction'], paint: { 'line-color': C.con, 'line-width': 2.5, 'line-dasharray': [2, 2] } });
  map.addLayer({ id: 'sec-plan', type: 'line', source: 'sections', filter: ['==', ['get', 'status'], 'planned'], paint: { 'line-color': C.plan, 'line-width': 1.5, 'line-dasharray': [1, 2] } });
  map.addLayer({ id: 'alignment', type: 'line', source: 'alignment', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': C.sim, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 3, 12, 6] } });
  map.addLayer({ id: 'stations', type: 'circle', source: 'stations', paint: { 'circle-radius': ['case', ['get', 'major'], 6, 4.5], 'circle-color': C.stationFill, 'circle-stroke-color': C.stationStroke, 'circle-stroke-width': 2 } });
  map.addLayer({
    id: 'station-labels', type: 'symbol', source: 'stations',
    layout: { 'text-field': ['get', 'name'], 'text-size': 12, 'text-offset': [0, 1.2], 'text-anchor': 'top', 'text-font': font },
    paint: { 'text-color': C.label, 'text-halo-color': C.halo, 'text-halo-width': 1.5 },
  });
  map.addLayer({
    id: 'trains', type: 'symbol', source: 'trains',
    layout: {
      'icon-image': 'train-arrow', 'icon-rotate': ['get', 'bearing'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true,
      'icon-size': ['case', ['get', 'selected'], 1.25, 0.9],
      'text-field': ['get', 'label'], 'text-size': 11, 'text-offset': [0, -1.8], 'text-allow-overlap': true, 'text-font': font,
    },
    paint: { 'text-color': C.trainLabel, 'text-halo-color': C.halo, 'text-halo-width': 2 },
  });
}

export function MapView({ height }: { height?: number }) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const ready = useRef(false);
  const fallBackRef = useRef<() => boolean>(() => false);
  const pushTrains = useRef<() => void>(() => {});
  const snap = useApp((s) => s.snap);
  const selected = useApp((s) => s.selectedTrain);
  const follow = useApp((s) => s.follow);
  const select = useApp((s) => s.select);
  const setFollow = useApp((s) => s.setFollow);
  const theme = useTheme((s) => s.theme);
  const themeRef = useRef(theme);
  const lastSnap = useRef(snap);
  lastSnap.current = snap;

  useEffect(() => {
    if (!el.current) return;
    const map = new MlMap({
      container: el.current,
      style: MAP_COLORS[themeRef.current].basemap,
      bounds: [[35.5, -7.2], [39.5, -5.8]],
      fitBoundsOptions: { padding: 30 },
      attributionControl: { compact: true },
    });
    let fellBack = false;
    fallBackRef.current = () => fellBack;
    map.on('error', (e: { error?: { message?: string } }) => {
      // Basemap unreachable (offline, blocked): fall back to a plain background so the twin still works.
      if (!ready.current && !fellBack && String(e.error?.message ?? '').match(/style|fetch|Failed/i)) {
        fellBack = true;
        map.setStyle(fallback(themeRef.current));
      }
    });
    map.on('style.load', () => {
      addLayers(map, themeRef.current);
      ready.current = true;
      pushTrains.current();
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

  // Draw trains from the latest snapshot; also called after a style reload (theme switch).
  pushTrains.current = () => {
    const map = mapRef.current;
    const cur = lastSnap.current;
    if (!map || !ready.current || !cur) return;
    const src = map.getSource('trains') as GeoJSONSource | undefined;
    if (!src) return;
    src.setData(
      fc(cur.trains.filter((t) => t.mode !== 'finished').map((t) => ({
        type: 'Feature',
        properties: { id: t.id, bearing: t.bearing, selected: t.id === selected, label: `${t.id} ${(t.speed * 3.6).toFixed(0)} km/h` },
        geometry: { type: 'Point', coordinates: t.lngLat },
      }))),
    );
  };

  useEffect(() => {
    pushTrains.current();
    const map = mapRef.current;
    if (!map || !ready.current || !snap) return;
    if (follow && selected) {
      const t = snap.trains.find((x) => x.id === selected);
      if (t) map.easeTo({ center: t.lngLat, duration: 90, zoom: Math.max(map.getZoom(), 10) });
    }
  }, [snap, selected, follow]);

  // Light/dark switch: swap the basemap and redraw the railway layers in matching colours.
  useEffect(() => {
    if (themeRef.current === theme) return;
    themeRef.current = theme;
    const map = mapRef.current;
    if (!map) return;
    ready.current = false;
    map.setStyle(fallBackRef.current() ? fallback(theme) : MAP_COLORS[theme].basemap);
  }, [theme]);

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
          <span><i style={{ height: 3, background: MAP_COLORS[theme].sim }} />Simulated corridor</span>
          <span><i style={{ height: 3, background: MAP_COLORS[theme].op }} />Operational, not simulated</span>
          <span><i style={{ borderTop: `3px dashed ${MAP_COLORS[theme].con}` }} />Under construction</span>
          <span><i style={{ borderTop: `2px dotted ${MAP_COLORS[theme].plan}` }} />Planned</span>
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
