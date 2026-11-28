import { CARTO_API_KEY } from '@/config/mapKeys';
import type { TripMapBus, TripMapStop } from '@/utils/types';

/** Map-app palette (Google-like). Only used inside the map page. */
const MAP = {
  land: '#f1f3f4',
  water: '#aadaff',
  park: '#c8e6c9',
  building: '#e8eaed',
  road: '#ffffff',
  roadEdge: '#dadce0',
  major: '#fde293',
  majorEdge: '#f9c74f',
  label: '#5f6368',
  route: '#4285f4',
  routeEdge: '#1967d2',
  travelled: '#9aa0a6',
  travelledEdge: '#80868b',
  stopEdge: '#3c4043',
  start: '#34a853',
  home: '#34a853',
  destination: '#ea4335',
};

/** Vector map with the key (colours can be changed); plain OpenStreetMap pictures without a key. */
const STYLE = CARTO_API_KEY
  ? `https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json?key=${CARTO_API_KEY}`
  : {
      version: 8,
      sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '© OpenStreetMap' } },
      layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
    };

/** JavaScript the app injects to move the bus without reloading the map. */
export const tripMapUpdateScript = (bus: TripMapBus): string =>
  `window.updateBus && window.updateBus(${JSON.stringify([bus.point[1], bus.point[0]])}, ${bus.pathIndex}, ${bus.doneUpTo}); true;`;

/**
 * MapLibre page (no Google key needed) in a map-app style: Google-like colours, a blue road-following route with a
 * darker edge, the driven part in grey, stop markers, pins for the family's stop and the school, the bus, compass and
 * zoom buttons. Two fingers rotate and tilt. Needs internet for the map tiles.
 * `labelIndex` is the stop that always shows its name (the next stop, or the family's stop).
 */
export const tripMapHtml = (path: [number, number][], stops: TripMapStop[], bus: TripMapBus, labelIndex: number): string => {
  const data = {
    // MapLibre uses [longitude, latitude].
    all: path.map(([lat, lng]) => [lng, lat]),
    stops,
    labelIndex,
    bus: [bus.point[1], bus.point[0]],
    pathIndex: bus.pathIndex,
    doneUpTo: bus.doneUpTo,
  };
  return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css" />
<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
<style>
  html, body { margin: 0; height: 100%; overflow: hidden; touch-action: none; background: ${MAP.land};
               font-family: -apple-system, Roboto, 'Helvetica Neue', sans-serif; -webkit-user-select: none; user-select: none; }
  #map { position: absolute; inset: 0; }
  .stop { width: 16px; height: 16px; border-radius: 8px; background: #fff; border: 3px solid ${MAP.stopEdge}; box-sizing: border-box; box-shadow: 0 1px 3px rgba(0,0,0,.35); }
  .stop.done { border-color: ${MAP.travelledEdge}; background: #e8eaed; }
  .start { width: 18px; height: 18px; border-radius: 9px; background: ${MAP.start}; border: 3px solid #fff; box-sizing: border-box; box-shadow: 0 1px 4px rgba(0,0,0,.4); }
  .pin { position: relative; width: 34px; height: 44px; }
  .pin svg { position: absolute; left: 0; top: 0; filter: drop-shadow(0 2px 2px rgba(0,0,0,.35)); }
  .pin span { position: absolute; left: 0; right: 0; top: 7px; text-align: center; font-size: 15px; }
  .bus-wrap { position: relative; width: 44px; height: 44px; }
  .halo { position: absolute; inset: 0; border-radius: 22px; background: rgba(66,133,244,.25); animation: h 2s infinite; }
  .bus { position: absolute; left: 6px; top: 6px; width: 32px; height: 32px; border-radius: 16px; background: ${MAP.route};
         border: 3px solid #fff; box-sizing: border-box; display: flex; align-items: center; justify-content: center; font-size: 15px; box-shadow: 0 2px 6px rgba(0,0,0,.4); }
  @keyframes h { 0% { transform: scale(.7); opacity: .9; } 100% { transform: scale(1.9); opacity: 0; } }
  .label { background: #fff; border-radius: 6px; padding: 3px 7px; font-size: 11px; font-weight: 600; color: #202124; box-shadow: 0 1px 3px rgba(0,0,0,.3); white-space: nowrap; }
  .label.next { color: ${MAP.routeEdge}; }
  .label.home { color: #188038; }
  .controls { position: absolute; right: 10px; bottom: 28px; display: flex; flex-direction: column; gap: 8px; z-index: 5; }
  .controls button { width: 40px; height: 40px; border: 0; border-radius: 8px; background: #fff; color: #3c4043; font-size: 22px; line-height: 40px;
                     box-shadow: 0 1px 4px rgba(0,0,0,.3); padding: 0; }
  .controls button:active { background: #f1f3f4; }
  .maplibregl-popup-content { padding: 6px 10px; border-radius: 8px; font-size: 12px; font-weight: 600; color: #202124; }
  .maplibregl-ctrl-attrib { font-size: 9px; }
</style>
</head>
<body>
<div id="map"></div>
<div class="controls">
  <button id="compass" aria-label="Point north" onclick="north()" style="display:none">
    <svg id="needle" width="22" height="22" viewBox="0 0 22 22" style="margin-top:9px;transition:transform .1s">
      <path d="M11 2 L15 11 L11 9.5 L7 11 Z" fill="${MAP.destination}"/>
      <path d="M11 20 L7 11 L11 12.5 L15 11 Z" fill="#9aa0a6"/>
    </svg>
  </button>
  <button aria-label="Zoom in" onclick="map.zoomIn()">+</button>
  <button aria-label="Zoom out" onclick="map.zoomOut()">−</button>
  <button aria-label="Show whole route" onclick="fit()" style="font-size:18px">◎</button>
</div>
<script>
  const data = ${JSON.stringify(data)};
  const C = ${JSON.stringify(MAP)};
  const bounds = data.all.reduce(function (b, p) { return b.extend(p); }, new maplibregl.LngLatBounds(data.all[0], data.all[0]));
  const map = new maplibregl.Map({
    container: 'map',
    style: ${JSON.stringify(STYLE)},
    bounds: bounds,
    fitBoundsOptions: { padding: 40 },
    // Like a map app: two fingers rotate and tilt; one finger pans.
    dragRotate: true,
    pitchWithRotate: true,
    touchPitch: true,
    maxPitch: 60,
    attributionControl: { compact: true },
  });
  function fit() { map.fitBounds(bounds, { padding: 40, bearing: 0, pitch: 0, duration: 600 }); }
  function north() { map.resetNorthPitch({ duration: 500 }); }
  function syncCompass() {
    const btn = document.getElementById('compass');
    const turned = Math.abs(map.getBearing()) > 0.5 || map.getPitch() > 0.5;
    btn.style.display = turned ? 'block' : 'none';
    document.getElementById('needle').style.transform = 'rotate(' + -map.getBearing() + 'deg)';
  }
  map.on('rotate', syncCompass);
  map.on('pitch', syncCompass);

  // Repaint the base map in map-app colours. Layer names come from the CARTO Voyager style.
  function paint(id, prop, value) { try { map.setPaintProperty(id, prop, value); } catch (e) {} }
  function recolor() {
    (map.getStyle().layers || []).forEach(function (layer) {
      const id = layer.id;
      if (layer.type === 'background') return paint(id, 'background-color', C.land);
      if (layer.type === 'fill') {
        if (/water/.test(id)) return paint(id, 'fill-color', C.water);
        if (/park|wood|forest|grass|landcover|green/.test(id)) return paint(id, 'fill-color', C.park);
        if (/building/.test(id)) return paint(id, 'fill-color', C.building);
        if (/landuse|residential|aeroway/.test(id)) return paint(id, 'fill-color', C.land);
      }
      if (layer.type === 'line') {
        if (/water|river|stream/.test(id)) return paint(id, 'line-color', C.water);
        const major = /motorway|trunk|primary|major/.test(id);
        if (/road|highway|street|bridge|tunnel|path|link/.test(id)) {
          if (/case|casing|outline/.test(id)) return paint(id, 'line-color', major ? C.majorEdge : C.roadEdge);
          return paint(id, 'line-color', major ? C.major : C.road);
        }
      }
      if (layer.type === 'symbol') { paint(id, 'text-color', C.label); paint(id, 'text-halo-color', '#ffffff'); }
    });
  }

  function feature(coords) { return { type: 'Feature', geometry: { type: 'LineString', coordinates: coords } }; }
  function line(id, color, width) {
    map.addSource(id, { type: 'geojson', data: feature([]) });
    map.addLayer({ id: id, type: 'line', source: id, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': width } });
  }
  function el(html) { const d = document.createElement('div'); d.innerHTML = html; return d.firstChild; }
  // Every custom marker has a plain outer box: MapLibre positions that box, our styles stay inside it.
  const pin = function (fill, emoji) {
    return '<div><div class="pin"><svg width="34" height="44" viewBox="0 0 34 44"><path d="M17 0C7.6 0 0 7.4 0 16.6 0 29 17 44 17 44s17-15 17-27.4C34 7.4 26.4 0 17 0z" fill="' + fill + '"/><circle cx="17" cy="16" r="10" fill="#fff"/></svg><span>' + emoji + '</span></div></div>';
  };

  const stopEls = [];
  let busMarker = null;
  let shown = data.bus;
  let shownIndex = data.pathIndex;
  let animation = null;

  function draw(bus, pathIndex, doneUpTo) {
    const driven = data.all.slice(0, pathIndex + 1).concat([bus]);
    const ahead = [bus].concat(data.all.slice(pathIndex + 1));
    ['driven-edge', 'driven'].forEach(function (id) { map.getSource(id).setData(feature(driven)); });
    ['ahead-edge', 'ahead'].forEach(function (id) { map.getSource(id).setData(feature(ahead)); });
    stopEls.forEach(function (node, i) {
      const dot = node && node.querySelector ? (node.classList.contains('stop') ? node : null) : null;
      if (dot) dot.classList.toggle('done', i <= doneUpTo);
    });
  }

  function distance(a, b) { const dx = a[0] - b[0]; const dy = a[1] - b[1]; return Math.sqrt(dx * dx + dy * dy); }

  // Called by the app: move the bus along the road to its new place, redrawing the driven part as it goes.
  window.updateBus = function (bus, pathIndex, doneUpTo) {
    if (!busMarker) return;
    if (animation) cancelAnimationFrame(animation);
    // Trip started again (or jumped back): place the bus without gliding across the map.
    if (pathIndex < shownIndex) {
      shown = bus; shownIndex = pathIndex;
      busMarker.setLngLat(bus);
      draw(bus, pathIndex, doneUpTo);
      return;
    }
    // Points to pass: where the bus is shown now, the road points in between, the new place.
    const points = [shown].concat(data.all.slice(shownIndex + 1, pathIndex + 1)).concat([bus]);
    const lengths = [0];
    for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + distance(points[i - 1], points[i]));
    const total = lengths[lengths.length - 1];
    const startIndex = shownIndex;
    const started = performance.now();
    function step(now) {
      const t = total === 0 ? 1 : Math.min(1, (now - started) / 1500);
      const target = t * total;
      let k = 1;
      while (k < lengths.length - 1 && lengths[k] < target) k++;
      const segment = lengths[k] - lengths[k - 1];
      const f = segment === 0 ? 1 : (target - lengths[k - 1]) / segment;
      const a = points[k - 1];
      const b = points[k];
      shown = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      // Road points passed so far: the first k - 1 entries of points after the start are path points.
      shownIndex = Math.min(pathIndex, startIndex + Math.max(0, k - 1));
      busMarker.setLngLat(shown);
      draw(shown, shownIndex, doneUpTo);
      if (t < 1) animation = requestAnimationFrame(step);
      else { shown = bus; shownIndex = pathIndex; draw(bus, pathIndex, doneUpTo); }
    }
    animation = requestAnimationFrame(step);
  };

  map.on('load', function () {
    recolor();
    line('driven-edge', C.travelledEdge, 9);
    line('driven', C.travelled, 6);
    line('ahead-edge', C.routeEdge, 9);
    line('ahead', C.route, 6);

    const last = data.stops.length - 1;
    data.stops.forEach(function (s, i) {
      let node, anchor = 'center', offset = 12;
      if (i === last) { node = el(pin(C.destination, '🏫')); anchor = 'bottom'; offset = 40; }
      else if (s.isMyStop) { node = el(pin(C.home, '🏠')); anchor = 'bottom'; offset = 40; }
      else if (i === 0) node = el('<div class="start"></div>');
      else node = el('<div class="stop"></div>');
      stopEls.push(node);
      const popup = new maplibregl.Popup({ offset: offset, closeButton: false }).setText(s.name + ' · ' + s.time);
      new maplibregl.Marker({ element: node, anchor: anchor }).setLngLat([s.lng, s.lat]).setPopup(popup).addTo(map);
      if (i === last || i === data.labelIndex) {
        const kind = s.isMyStop ? ' home' : i === last ? '' : ' next';
        const text = s.isMyStop ? 'Your stop · ' + s.time : s.name + ' · ' + s.time;
        const pinned = i === last || s.isMyStop;
        new maplibregl.Marker({ element: el('<div class="label' + kind + '">' + text + '</div>'), anchor: 'left', offset: pinned ? [20, -24] : [12, 0] })
          .setLngLat([s.lng, s.lat]).addTo(map);
      }
    });

    busMarker = new maplibregl.Marker({ element: el('<div><div class="bus-wrap"><div class="halo"></div><div class="bus">🚌</div></div></div>') })
      .setLngLat(data.bus).addTo(map);
    draw(data.bus, data.pathIndex, data.doneUpTo);
  });
</script>
</body>
</html>`;
};
