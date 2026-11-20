// Builds index.html: simplifies NESO's official DFS-zone and DNO-licence-area
// boundaries, delta-encodes them, injects them into template.html, then
// self-checks the encoded geometry against the full-resolution files.
'use strict';
const fs = require('fs');
const path = require('path');
const { osgbToWgs84, areasContaining, toAreas } = require('./geo.js');

const LAYERS = [
  {
    key: 'ZONES',
    label: 'DFS zones',
    src: path.join(__dirname, 'data', '12_Zones_DFS.geojson'),
    tol: 0.0002, // ~22 m
    idOf: (f) => f.properties.Region,
    transform: null, // already lon/lat
  },
  {
    key: 'DNO',
    label: 'DNO licence areas',
    src: path.join(__dirname, 'data', 'gb-dno-licence-areas-20240503.geojson'),
    tol: 0.0003, // ~33 m
    idOf: (f) => f.properties.ID,
    transform: ([e, n]) => osgbToWgs84(e, n), // source is British National Grid
  },
];

function encodeRing(ring) {
  const out = [];
  let px = 0, py = 0;
  for (const [lon, lat] of ring) {
    const x = Math.round(lon * 1e5), y = Math.round(lat * 1e5);
    out.push(x - px, y - py);
    px = x; py = y;
  }
  return out.join(',');
}
function decode(encoded) { // identical to the page's decoder
  return encoded.map(([id, polys]) => {
    let minx = 999, miny = 999, maxx = -999, maxy = -999;
    const p = polys.map((poly) => poly.map((s) => {
      const n = s.split(',');
      const ring = [];
      let x = 0, y = 0;
      for (let i = 0; i < n.length; i += 2) {
        x += +n[i]; y += +n[i + 1];
        const lon = x / 1e5, lat = y / 1e5;
        if (lon < minx) minx = lon; if (lon > maxx) maxx = lon;
        if (lat < miny) miny = lat; if (lat > maxy) maxy = lat;
        ring.push([lon, lat]);
      }
      return ring;
    }));
    return { id, polys: p, bbox: [minx, miny, maxx, maxy] };
  });
}

let html = fs.readFileSync(path.join(__dirname, 'template.html'), 'utf8');
function inject(placeholder, value) {
  if (!html.includes(placeholder)) throw new Error('template placeholder missing: ' + placeholder);
  html = html.replace(placeholder, () => value);
}

for (const layer of LAYERS) {
  const geojson = JSON.parse(fs.readFileSync(layer.src, 'utf8'));
  const opts = { dp: 5, idOf: layer.idOf, transform: layer.transform };
  const simple = toAreas(geojson, { ...opts, tol: layer.tol });
  const encoded = simple.map((z) => [z.id, z.polys.map((poly) => poly.map(encodeRing))]);
  const json = JSON.stringify(encoded);
  inject('/*__' + layer.key + '__*/[]', json);

  if (layer.key === 'DNO') {
    const info = {};
    for (const f of geojson.features) {
      info[f.properties.ID] = { area: f.properties.Area, dno: f.properties.DNO_Full, short: f.properties.DNO, letter: String(f.properties.Name || '').replace(/^_/, '') };
    }
    inject('/*__DNO_INFO__*/{}', JSON.stringify(info));
  }

  // self-check: decoded page geometry vs full resolution, on random land points
  const decoded = decode(encoded);
  const full = toAreas(geojson, { ...opts, dp: 9, tol: 0 });
  let seed = 987654321;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  let n = 0, wrong = 0, none = 0;
  while (n < 200000) {
    const x = -8.7 + rnd() * 10.6, y = 49.8 + rnd() * 11.2;
    const want = areasContaining(x, y, full);
    if (!want.length) continue;
    n++;
    const got = areasContaining(x, y, decoded);
    if (!got.length) none++; else if (got[0] !== want[0]) wrong++;
  }
  let verts = 0;
  for (const z of decoded) for (const p of z.polys) for (const r of p) verts += r.length;
  console.log(layer.label + ':', decoded.length, 'areas,', verts, 'vertices,', (json.length / 1024).toFixed(0), 'KB',
    '| self-check on', n, 'points: wrong', wrong, '| off simplified coast', none);
}

const favicon = fs.readFileSync(path.join(__dirname, 'favicon.svg'), 'utf8').trim();
inject('<!--__FAVICON__-->', '<link rel="icon" href="data:image/svg+xml,' + encodeURIComponent(favicon) + '">');

fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log('index.html:', (html.length / 1024).toFixed(0), 'KB');
