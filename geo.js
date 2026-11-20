// Shared geometry helpers: coordinate conversion, simplification, point-in-polygon.
'use strict';
const KX = 0.57; // lon scale at ~55N so tolerances are roughly isotropic

// ---- British National Grid (EPSG:27700) -> WGS84 lon/lat -------------------
// Standard OS formulas: inverse Transverse Mercator on Airy 1830, then a
// 7-parameter Helmert shift to WGS84. Accurate to about 5 m.
function osgbToWgs84(E, N) {
  const a = 6377563.396, b = 6356256.909, F0 = 0.9996012717;
  const lat0 = 49 * Math.PI / 180, lon0 = -2 * Math.PI / 180, N0 = -100000, E0 = 400000;
  const e2 = 1 - (b * b) / (a * a), n = (a - b) / (a + b);
  let lat = lat0, M = 0;
  do {
    lat = (N - N0 - M) / (a * F0) + lat;
    const Ma = (1 + n + (5 / 4) * n * n + (5 / 4) * n * n * n) * (lat - lat0);
    const Mb = (3 * n + 3 * n * n + (21 / 8) * n * n * n) * Math.sin(lat - lat0) * Math.cos(lat + lat0);
    const Mc = ((15 / 8) * n * n + (15 / 8) * n * n * n) * Math.sin(2 * (lat - lat0)) * Math.cos(2 * (lat + lat0));
    const Md = (35 / 24) * n * n * n * Math.sin(3 * (lat - lat0)) * Math.cos(3 * (lat + lat0));
    M = b * F0 * (Ma - Mb + Mc - Md);
  } while (N - N0 - M >= 0.00001);
  const sin = Math.sin(lat), cos = Math.cos(lat), tan = Math.tan(lat);
  const nu = a * F0 / Math.sqrt(1 - e2 * sin * sin);
  const rho = a * F0 * (1 - e2) / Math.pow(1 - e2 * sin * sin, 1.5);
  const eta2 = nu / rho - 1;
  const tan2 = tan * tan, tan4 = tan2 * tan2, tan6 = tan4 * tan2;
  const sec = 1 / cos;
  const VII = tan / (2 * rho * nu);
  const VIII = tan / (24 * rho * nu ** 3) * (5 + 3 * tan2 + eta2 - 9 * tan2 * eta2);
  const IX = tan / (720 * rho * nu ** 5) * (61 + 90 * tan2 + 45 * tan4);
  const X = sec / nu;
  const XI = sec / (6 * nu ** 3) * (nu / rho + 2 * tan2);
  const XII = sec / (120 * nu ** 5) * (5 + 28 * tan2 + 24 * tan4);
  const XIIA = sec / (5040 * nu ** 7) * (61 + 662 * tan2 + 1320 * tan4 + 720 * tan6);
  const dE = E - E0;
  const latA = lat - VII * dE ** 2 + VIII * dE ** 4 - IX * dE ** 6;
  const lonA = lon0 + X * dE - XI * dE ** 3 + XII * dE ** 5 - XIIA * dE ** 7;

  // Airy lat/lon -> cartesian
  const sinA = Math.sin(latA), cosA = Math.cos(latA);
  const nuA = a / Math.sqrt(1 - e2 * sinA * sinA);
  const x1 = nuA * cosA * Math.cos(lonA), y1 = nuA * cosA * Math.sin(lonA), z1 = nuA * (1 - e2) * sinA;
  // Helmert OSGB36 -> WGS84
  const tx = 446.448, ty = -125.157, tz = 542.060, s = -20.4894e-6;
  const sec2rad = Math.PI / (180 * 3600);
  const rx = 0.1502 * sec2rad, ry = 0.2470 * sec2rad, rz = 0.8421 * sec2rad;
  const x2 = tx + (1 + s) * x1 - rz * y1 + ry * z1;
  const y2 = ty + rz * x1 + (1 + s) * y1 - rx * z1;
  const z2 = tz - ry * x1 + rx * y1 + (1 + s) * z1;
  // cartesian -> WGS84 lat/lon
  const aW = 6378137, bW = 6356752.3141, e2W = 1 - (bW * bW) / (aW * aW);
  const p = Math.hypot(x2, y2);
  let latW = Math.atan2(z2, p * (1 - e2W)), prev;
  do {
    prev = latW;
    const nuW = aW / Math.sqrt(1 - e2W * Math.sin(latW) ** 2);
    latW = Math.atan2(z2 + e2W * nuW * Math.sin(latW), p);
  } while (Math.abs(latW - prev) > 1e-12);
  return [Math.atan2(y2, x2) * 180 / Math.PI, latW * 180 / Math.PI];
}

function dpSimplify(ring, tol) {
  // Douglas-Peucker on a closed ring (first == last)
  const pts = ring;
  const n = pts.length;
  if (n <= 5) return pts.slice();
  const keep = new Uint8Array(n);
  keep[0] = 1; keep[n - 1] = 1;
  const stack = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const ax = pts[a][0] * KX, ay = pts[a][1], bx = pts[b][0] * KX, by = pts[b][1];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let maxD = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const px = pts[i][0] * KX, py = pts[i][1];
      let d;
      if (len2 === 0) d = Math.hypot(px - ax, py - ay);
      else {
        let t = ((px - ax) * dx + (py - ay) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      }
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tol) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  const out = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(pts[i]);
  return out.length >= 4 ? out : pts.slice();
}

function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

// areas: [{ id, polys: [ [outer, hole, ...], ... ], bbox:[minx,miny,maxx,maxy] }]
function areasContaining(x, y, areas) {
  const hits = [];
  for (const z of areas) {
    if (x < z.bbox[0] || x > z.bbox[2] || y < z.bbox[1] || y > z.bbox[3]) continue;
    for (const poly of z.polys) {
      if (inRing(x, y, poly[0])) {
        let hole = false;
        for (let h = 1; h < poly.length; h++) if (inRing(x, y, poly[h])) { hole = true; break; }
        if (!hole) { hits.push(z.id); break; }
      }
    }
  }
  return hits;
}

// opts: { tol, dp, idOf(feature), transform([x,y]) -> [lon,lat] }
function toAreas(geojson, opts) {
  const round = (v) => +v.toFixed(opts.dp);
  const tf = opts.transform || ((p) => p);
  return geojson.features.map((f) => {
    const polysIn = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    let minx = 999, miny = 999, maxx = -999, maxy = -999;
    const polys = polysIn.map((poly) => poly.map((ring) => {
      const ll = ring.map((p) => tf(p));
      const s = opts.tol > 0 ? dpSimplify(ll, opts.tol) : ll;
      return s.map(([x, y]) => {
        if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
        return [round(x), round(y)];
      });
    }));
    return { id: opts.idOf(f), polys, bbox: [minx - 0.001, miny - 0.001, maxx + 0.001, maxy + 0.001] };
  }).sort((a, b) => a.id - b.id);
}

module.exports = { osgbToWgs84, dpSimplify, inRing, areasContaining, toAreas };
