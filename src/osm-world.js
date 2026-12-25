import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addDalmatianArchitecture } from './coastal-models.js';

const OVERPASS_ENDPOINTS = [
  'https://ovp.dresel.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass-api.de/api/interpreter'
];

const GEO = {
  south: 43.718,
  west: 15.716,
  north: 43.785,
  east: 15.826,
  originLat: 43.7515,
  originLon: 15.771
};

// WGS84 Transverse Mercator projection, UTM zone 33N (central meridian 15°E).
// Keep a local origin near the playable region to keep Three.js coordinates small.
const WGS84_A = 6378137.0;
const WGS84_F = 1 / 298.257223563;
const WGS84_E2 = WGS84_F * (2 - WGS84_F);
const UTM_E2P = WGS84_E2 / (1 - WGS84_E2);
const UTM_K0 = 0.9996;
const UTM_LON0 = 15 * Math.PI / 180;

function rawUtm33(lat, lon) {
  const phi = lat * Math.PI / 180;
  const lambda = lon * Math.PI / 180;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const tanPhi = Math.tan(phi);
  const n = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinPhi * sinPhi);
  const t = tanPhi * tanPhi;
  const c = UTM_E2P * cosPhi * cosPhi;
  const a = cosPhi * (lambda - UTM_LON0);
  const e4 = WGS84_E2 * WGS84_E2;
  const e6 = e4 * WGS84_E2;
  const m = WGS84_A * (
    (1 - WGS84_E2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi
    - (3 * WGS84_E2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * phi)
    + (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * phi)
    - (35 * e6 / 3072) * Math.sin(6 * phi)
  );
  const easting = 500000 + UTM_K0 * n * (
    a + (1 - t + c) * a ** 3 / 6
    + (5 - 18 * t + t * t + 72 * c - 58 * UTM_E2P) * a ** 5 / 120
  );
  const northing = UTM_K0 * (
    m + n * tanPhi * (
      a * a / 2
      + (5 - t + 9 * c + 4 * c * c) * a ** 4 / 24
      + (61 - 58 * t + t * t + 600 * c - 330 * UTM_E2P) * a ** 6 / 720
    )
  );
  return { x: easting, z: northing };
}

const UTM_ORIGIN = rawUtm33(GEO.originLat, GEO.originLon);

function project(lat, lon) {
  const point = rawUtm33(lat, lon);
  return { x: point.x - UTM_ORIGIN.x, z: point.z - UTM_ORIGIN.z };
}

function projectedBounds() {
  const corners = [
    project(GEO.south, GEO.west),
    project(GEO.south, GEO.east),
    project(GEO.north, GEO.west),
    project(GEO.north, GEO.east)
  ];
  return {
    minX: Math.min(...corners.map(p => p.x)),
    maxX: Math.max(...corners.map(p => p.x)),
    minZ: Math.min(...corners.map(p => p.z)),
    maxZ: Math.max(...corners.map(p => p.z))
  };
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function areaOf(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    sum += a.x * b.z - b.x * a.z;
  }
  return Math.abs(sum * 0.5);
}

function pointInPolygon(point, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    const crosses = ((a.z > point.z) !== (b.z > point.z)) &&
      (point.x < (b.x - a.x) * (point.z - a.z) / ((b.z - a.z) || 1e-12) + a.x);
    if (crosses) inside = !inside;
  }
  return inside;
}

function simplifyPath(points, tolerance = 8) {
  if (points.length <= 4) return points.slice();
  const sqTolerance = tolerance * tolerance;
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    const a = points[first];
    const b = points[last];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lengthSq = dx * dx + dz * dz;
    let maxSq = sqTolerance;
    let index = -1;
    for (let i = first + 1; i < last; i++) {
      const p = points[i];
      let t = lengthSq ? ((p.x - a.x) * dx + (p.z - a.z) * dz) / lengthSq : 0;
      t = Math.max(0, Math.min(1, t));
      const px = a.x + t * dx;
      const pz = a.z + t * dz;
      const d = (p.x - px) ** 2 + (p.z - pz) ** 2;
      if (d > maxSq) {
        maxSq = d;
        index = i;
      }
    }
    if (index >= 0) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

function clipSegment(a, b, bounds) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  let t0 = 0;
  let t1 = 1;
  const tests = [
    [-dx, a.x - bounds.minX],
    [dx, bounds.maxX - a.x],
    [-dz, a.z - bounds.minZ],
    [dz, bounds.maxZ - a.z]
  ];
  for (const [p, q] of tests) {
    if (Math.abs(p) < 1e-12) {
      if (q < 0) return null;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }
  return [
    { x: a.x + t0 * dx, z: a.z + t0 * dz },
    { x: a.x + t1 * dx, z: a.z + t1 * dz }
  ];
}

function clipPolyline(points, bounds) {
  const result = [];
  let active = null;
  for (let i = 1; i < points.length; i++) {
    const clipped = clipSegment(points[i - 1], points[i], bounds);
    if (!clipped || distance(clipped[0], clipped[1]) < 0.5) {
      if (active && active.length > 1) result.push(active);
      active = null;
      continue;
    }
    if (active && distance(active[active.length - 1], clipped[0]) < 1.5) {
      active.push(clipped[1]);
    } else {
      if (active && active.length > 1) result.push(active);
      active = clipped;
    }
  }
  if (active && active.length > 1) result.push(active);
  return result;
}

function perimeterParam(point, bounds) {
  const w = bounds.maxX - bounds.minX;
  const h = bounds.maxZ - bounds.minZ;
  const candidates = [
    { d: Math.abs(point.z - bounds.minZ), t: point.x - bounds.minX },
    { d: Math.abs(point.x - bounds.maxX), t: w + point.z - bounds.minZ },
    { d: Math.abs(point.z - bounds.maxZ), t: w + h + bounds.maxX - point.x },
    { d: Math.abs(point.x - bounds.minX), t: 2 * w + h + bounds.maxZ - point.z }
  ];
  candidates.sort((a, b) => a.d - b.d);
  const perimeter = 2 * (w + h);
  return ((candidates[0].t % perimeter) + perimeter) % perimeter;
}

function perimeterPoint(t, bounds) {
  const w = bounds.maxX - bounds.minX;
  const h = bounds.maxZ - bounds.minZ;
  const p = 2 * (w + h);
  t = ((t % p) + p) % p;
  if (t <= w) return { x: bounds.minX + t, z: bounds.minZ };
  if (t <= w + h) return { x: bounds.maxX, z: bounds.minZ + t - w };
  if (t <= 2 * w + h) return { x: bounds.maxX - (t - w - h), z: bounds.maxZ };
  return { x: bounds.minX, z: bounds.maxZ - (t - 2 * w - h) };
}

function perimeterArc(from, to, direction, bounds) {
  const perimeter = 2 * ((bounds.maxX - bounds.minX) + (bounds.maxZ - bounds.minZ));
  const span = direction > 0
    ? ((to - from) % perimeter + perimeter) % perimeter
    : ((from - to) % perimeter + perimeter) % perimeter;
  const points = [perimeterPoint(from, bounds)];
  const step = 220;
  for (let d = step; d < span; d += step) points.push(perimeterPoint(from + direction * d, bounds));
  const corners = [
    0,
    bounds.maxX - bounds.minX,
    (bounds.maxX - bounds.minX) + (bounds.maxZ - bounds.minZ),
    2 * (bounds.maxX - bounds.minX) + (bounds.maxZ - bounds.minZ)
  ];
  for (const corner of corners) {
    for (const wrap of [-perimeter, 0, perimeter]) {
      const t = corner + wrap;
      const d = direction > 0 ? t - from : from - t;
      if (d > 0.5 && d < span - 0.5) points.push(perimeterPoint(t, bounds));
    }
  }
  points.push(perimeterPoint(to, bounds));
  points.sort((a, b) => {
    const da = direction > 0
      ? ((perimeterParam(a, bounds) - from) % perimeter + perimeter) % perimeter
      : ((from - perimeterParam(a, bounds)) % perimeter + perimeter) % perimeter;
    const db = direction > 0
      ? ((perimeterParam(b, bounds) - from) % perimeter + perimeter) % perimeter
      : ((from - perimeterParam(b, bounds)) % perimeter + perimeter) % perimeter;
    return da - db;
  });
  return points;
}

function stitchCoastSegments(segments, bounds) {
  const remaining = segments.map(s => s.slice()).filter(s => s.length > 1);
  const chains = [];
  while (remaining.length) {
    const chain = remaining.shift();
    let changed = true;
    let guard = 0;
    while (changed && guard++ < 5000) {
      changed = false;
      const start = chain[0];
      const end = chain[chain.length - 1];
      for (let i = 0; i < remaining.length; i++) {
        const part = remaining[i];
        if (distance(end, part[0]) < 8) {
          chain.push(...part.slice(1));
        } else if (distance(end, part[part.length - 1]) < 8) {
          chain.push(...part.slice(0, -1).reverse());
        } else if (distance(start, part[part.length - 1]) < 8) {
          chain.unshift(...part.slice(0, -1));
        } else if (distance(start, part[0]) < 8) {
          chain.unshift(...part.slice(1).reverse());
        } else {
          continue;
        }
        remaining.splice(i, 1);
        changed = true;
        break;
      }
    }
    if (chain.length > 2) chains.push(chain);
  }

  const cityAnchors = [
    project(43.75617, 15.74612),
    project(43.7607, 15.7791),
    project(43.74575, 15.80201)
  ];
  const rings = [];
  for (const raw of chains) {
    const chain = simplifyPath(raw, 5);
    if (chain.length < 4) continue;
    if (distance(chain[0], chain[chain.length - 1]) < 10) {
      chain.pop();
      if (areaOf(chain) > 10000) rings.push(chain);
      continue;
    }

    const first = chain[0];
    const last = chain[chain.length - 1];
    const tFirst = perimeterParam(first, bounds);
    const tLast = perimeterParam(last, bounds);
    const forwardArc = perimeterArc(tLast, tFirst, 1, bounds);
    const reverseArc = perimeterArc(tLast, tFirst, -1, bounds);
    const ringA = chain.concat(forwardArc.slice(1, -1));
    const ringB = chain.concat(reverseArc.slice(1, -1));
    const middle = chain[Math.floor(chain.length / 2)];
    const before = chain[Math.max(0, Math.floor(chain.length / 2) - 1)];
    const after = chain[Math.min(chain.length - 1, Math.floor(chain.length / 2) + 1)];
    const dx = after.x - before.x;
    const dz = after.z - before.z;
    const len = Math.hypot(dx, dz) || 1;
    const leftSample = { x: middle.x - dz / len * 45, z: middle.z + dx / len * 45 };

    const candidates = [ringA, ringB];
    candidates.sort((a, b) => {
      const score = ring => cityAnchors.reduce((sum, p) => sum + (pointInPolygon(p, ring) ? 1 : 0), 0);
      const sa = score(a);
      const sb = score(b);
      if (sa !== sb) return sb - sa;
      return Number(pointInPolygon(leftSample, b)) - Number(pointInPolygon(leftSample, a));
    });
    const chosen = candidates[0];
    if (chosen.length > 4 && areaOf(chosen) > 100000) rings.push(chosen);
  }
  return rings;
}

function buildOverpassQuery() {
  const box = [GEO.south, GEO.west, GEO.north, GEO.east].join(',');
  const q = '[out:json][timeout:90];(' +
    'way["natural"="coastline"](' + box + ');' +
    'way["highway"](' + box + ');' +
    'way["building"](' + box + ');' +
    'way["landuse"~"^(forest|orchard|vineyard|meadow|farmland|grass|residential|commercial|industrial)$"](' + box + ');' +
    'way["natural"~"^(wood|scrub|beach|sand)$"](' + box + ');' +
    'way["leisure"~"^(park|garden|marina)$"](' + box + ');' +
    'way["man_made"="pier"](' + box + ');' +
    'node["place"~"^(town|village|suburb|neighbourhood)$"](' + box + ');' +
    'node["name"~"Olympia Sky|Hangar|Tribunj|Vodice|Srima",i](' + box + ');' +
    ');out geom;';
  return q;
}

async function fetchOsmData(onProgress) {
  // Prefer a static data snapshot generated by GitHub Actions.
  // This avoids browser CORS, privacy-extension and intermittent API failures at runtime.
  onProgress('Vorbereitete OpenStreetMap-Daten werden geladen');
  try {
    const localResponse = await fetch('./assets/osm-data.json', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'force-cache'
    });
    if (localResponse.ok) {
      const localData = await localResponse.json();
      if (Array.isArray(localData.elements) && localData.elements.length) {
        console.info('ADRIA BAY: static OpenStreetMap snapshot loaded.');
        return localData;
      }
    }
  } catch (error) {
    console.warn('ADRIA BAY: static OSM snapshot unavailable; trying Overpass directly.', error);
  }

  const query = buildOverpassQuery();
  let lastError = null;
  for (let index = 0; index < OVERPASS_ENDPOINTS.length; index++) {
    const endpoint = OVERPASS_ENDPOINTS[index];
    onProgress('OpenStreetMap-Daten werden abgerufen (' + (index + 1) + '/' + OVERPASS_ENDPOINTS.length + ')');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), index === 0 ? 35000 : 22000);
    try {
      const url = endpoint + '?data=' + encodeURIComponent(query);
      const response = await fetch(url, {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        cache: 'force-cache',
        signal: controller.signal,
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) throw new Error('Overpass antwortet mit HTTP ' + response.status);
      const data = await response.json();
      if (data.remark) throw new Error(data.remark);
      if (!Array.isArray(data.elements) || !data.elements.length) throw new Error('OpenStreetMap lieferte keine Kartenelemente.');
      return data;
    } catch (error) {
      lastError = error;
      console.warn('ADRIA BAY Overpass endpoint failed:', endpoint, error);
    } finally {
      clearTimeout(timeout);
    }
  }
  throw lastError || new Error('OpenStreetMap ist momentan nicht erreichbar.');
}

function wayPoints(element, bounds, clip = true) {
  if (!Array.isArray(element.geometry)) return [];
  const points = element.geometry.map(p => project(p.lat, p.lon));
  return clip ? clipPolyline(points, bounds) : [points];
}

function makeLandMesh(THREE, scene, ring, heightAt, index) {
  const clean = simplifyPath(ring, 5);
  const shape = new THREE.Shape();
  clean.forEach((p, i) => {
    if (i === 0) shape.moveTo(p.x, -p.z);
    else shape.lineTo(p.x, -p.z);
  });
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape, 2);
  const source = geometry.attributes.position;
  const positions = [];
  const colors = [];
  const grassA = new THREE.Color(0x687d50);
  const grassB = new THREE.Color(0x86905d);
  const rock = new THREE.Color(0xb7aa86);
  for (let i = 0; i < source.count; i++) {
    const x = source.getX(i);
    const z = -source.getY(i);
    const y = heightAt(x, z);
    positions.push(x, y, z);
    const noise = (Math.sin(x * 0.0017) * Math.cos(z * 0.0019) + 1) * 0.5;
    const color = grassA.clone().lerp(grassB, noise * 0.62);
    if (noise > 0.82) color.lerp(rock, (noise - 0.82) * 0.4);
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = index === 0 ? 'OpenStreetMap mainland coastline' : 'OpenStreetMap island ' + index;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  scene.add(mesh);
  return mesh;
}

function createRoadGeometry(THREE, points, width, heightAt) {
  if (points.length < 2) return null;
  const vertices = [];
  const indices = [];
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const sideX = -dz / len;
    const sideZ = dx / len;
    const p = points[i];
    const y = heightAt(p.x, p.z) + 0.14;
    vertices.push(
      p.x + sideX * width / 2, y, p.z + sideZ * width / 2,
      p.x - sideX * width / 2, y, p.z - sideZ * width / 2
    );
  }
  for (let i = 0; i < points.length - 1; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function polygonFromWay(element, bounds) {
  if (!Array.isArray(element.geometry) || element.geometry.length < 4) return null;
  const first = element.geometry[0];
  const last = element.geometry[element.geometry.length - 1];
  if (Math.abs(first.lat - last.lat) > 0.00001 || Math.abs(first.lon - last.lon) > 0.00001) return null;
  const ring = element.geometry.map(p => project(p.lat, p.lon));
  const clipped = ring.filter(p =>
    p.x >= bounds.minX - 1 && p.x <= bounds.maxX + 1 &&
    p.z >= bounds.minZ - 1 && p.z <= bounds.maxZ + 1
  );
  if (clipped.length < 4) return null;
  const clean = simplifyPath(clipped, 2.5);
  if (clean.length < 3 || areaOf(clean) < 18) return null;
  return clean;
}

function makePolygonOverlay(THREE, scene, ring, color, opacity, name, heightAt, offset = 0.18) {
  const shape = new THREE.Shape();
  ring.forEach((p, i) => {
    if (i === 0) shape.moveTo(p.x, -p.z);
    else shape.lineTo(p.x, -p.z);
  });
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape, 1);
  const source = geometry.attributes.position;
  const positions = [];
  for (let i = 0; i < source.count; i++) {
    const x = source.getX(i);
    const z = -source.getY(i);
    positions.push(x, heightAt(x, z) + offset, z);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    color, roughness: 1, transparent: opacity < 1, opacity,
    side: THREE.DoubleSide
  }));
  mesh.name = name;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

function addLabel(THREE, scene, text, x, z, y, size = 1) {
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.font = '700 58px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(5, 23, 33, 0.8)';
  ctx.fillStyle = '#f6f2e7';
  ctx.strokeText(text.toUpperCase(), 256, 64);
  ctx.fillText(text.toUpperCase(), 256, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture, transparent: true, depthTest: false
  }));
  sprite.position.set(x, y, z);
  sprite.scale.set(150 * size, 37.5 * size, 1);
  sprite.name = 'Map label: ' + text;
  scene.add(sprite);
  return sprite;
}

function makeTreeInstances(THREE, scene, treePoints, heightAt, kind = 'pine') {
  if (!treePoints.length) return 0;
  const count = treePoints.length;
  const trunkHeight = kind === 'olive' ? 3.0 : 3.7;
  const trunkGeometry = new THREE.CylinderGeometry(
    kind === 'olive' ? 0.20 : 0.16,
    kind === 'olive' ? 0.38 : 0.30,
    trunkHeight,
    7
  );
  const trunkMaterial = new THREE.MeshStandardMaterial({
    color: kind === 'olive' ? 0x756047 : 0x725236,
    roughness: 1
  });
  const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, count);
  const dummy = new THREE.Object3D();

  for (let i = 0; i < count; i++) {
    const p = treePoints[i];
    const y = heightAt(p.x, p.z);
    const s = p.scale || 1;
    dummy.position.set(p.x, y + trunkHeight * 0.5 * s, p.z);
    dummy.rotation.set(0, p.rotation || 0, kind === 'olive' ? -0.035 : 0.02);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
  }
  trunks.instanceMatrix.needsUpdate = true;
  trunks.castShadow = true;
  trunks.receiveShadow = true;
  trunks.name = kind === 'olive' ? 'Dalmatian olive tree trunks' : 'Mediterranean pine trunks';
  scene.add(trunks);

  const foliageGeometry = new THREE.IcosahedronGeometry(1, 1);
  if (kind === 'pine') {
    // Broad, layered umbrella crowns typical of Mediterranean stone pines.
    const layers = [
      { x: 2.45, y: 0.72, z: 1.95, height: 3.75, color: 0x294a37, offset: -0.12 },
      { x: 2.12, y: 0.68, z: 1.72, height: 4.35, color: 0x315a40, offset: 0.10 },
      { x: 1.62, y: 0.60, z: 1.38, height: 4.88, color: 0x3b6447, offset: -0.04 }
    ];
    layers.forEach((layer, layerIndex) => {
      const geometry = foliageGeometry.clone();
      geometry.applyMatrix4(new THREE.Matrix4().makeScale(layer.x, layer.y, layer.z));
      geometry.computeVertexNormals();
      const material = new THREE.MeshStandardMaterial({
        color: layer.color,
        roughness: 0.96,
        flatShading: true
      });
      const crowns = new THREE.InstancedMesh(geometry, material, count);
      for (let i = 0; i < count; i++) {
        const p = treePoints[i];
        const s = p.scale || 1;
        dummy.position.set(
          p.x + Math.cos(p.rotation || 0) * layer.offset,
          heightAt(p.x, p.z) + layer.height * s,
          p.z + Math.sin(p.rotation || 0) * layer.offset
        );
        dummy.rotation.set(0.05 * (layerIndex - 1), p.rotation || 0, 0.02 * (layerIndex - 1));
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        crowns.setMatrixAt(i, dummy.matrix);
      }
      crowns.instanceMatrix.needsUpdate = true;
      crowns.castShadow = true;
      crowns.receiveShadow = true;
      crowns.name = 'Mediterranean stone pine canopy layer ' + (layerIndex + 1);
      scene.add(crowns);
    });
  } else {
    // Silver-green olive foliage is built from several irregular leaf masses, not one sphere.
    const oliveClusters = [
      [-1.0, 3.55, -0.16, 1.18, 0.78, 0.98],
      [0.95, 3.62, 0.08, 1.20, 0.82, 1.02],
      [0.02, 4.05, 0.18, 1.28, 0.84, 1.12],
      [-0.38, 4.55, -0.30, 0.92, 0.70, 0.85],
      [0.58, 4.48, 0.32, 0.94, 0.72, 0.86]
    ];
    const oliveMaterials = [
      new THREE.MeshStandardMaterial({ color: 0x687b4a, roughness: 1, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x788654, roughness: 1, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x586f43, roughness: 1, flatShading: true })
    ];
    const oliveGeometry = foliageGeometry.clone();
    oliveGeometry.applyMatrix4(new THREE.Matrix4().makeScale(1.0, 0.72, 0.88));
    oliveGeometry.computeVertexNormals();
    const foliage = new THREE.InstancedMesh(oliveGeometry, oliveMaterials[0], count * oliveClusters.length);
    let index = 0;
    for (const cluster of oliveClusters) {
      for (const p of treePoints) {
        const s = p.scale || 1;
        const angle = p.rotation || 0;
        const ox = cluster[0] * Math.cos(angle) - cluster[2] * Math.sin(angle);
        const oz = cluster[0] * Math.sin(angle) + cluster[2] * Math.cos(angle);
        dummy.position.set(
          p.x + ox * s,
          heightAt(p.x, p.z) + cluster[1] * s,
          p.z + oz * s
        );
        dummy.rotation.set(0.08, angle, -0.05);
        dummy.scale.set(cluster[3] * s, cluster[4] * s, cluster[5] * s);
        dummy.updateMatrix();
        foliage.setMatrixAt(index++, dummy.matrix);
      }
    }
    foliage.instanceMatrix.needsUpdate = true;
    foliage.castShadow = true;
    foliage.receiveShadow = true;
    foliage.name = 'Mediterranean olive tree silver-green canopy';
    scene.add(foliage);
  }
  return count;
}
function sampleVegetation(polygons, spacing, cap, seedBase) {
  const result = [];
  let seed = seedBase >>> 0;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (const poly of polygons) {
    if (result.length >= cap) break;
    const b = poly.bounds;
    const spanX = Math.max(0, b.maxX - b.minX);
    const spanZ = Math.max(0, b.maxZ - b.minZ);
    if (spanX < spacing || spanZ < spacing) continue;
    const jitter = spacing * 0.34;
    for (let x = b.minX + spacing / 2; x < b.maxX && result.length < cap; x += spacing) {
      for (let z = b.minZ + spacing / 2; z < b.maxZ && result.length < cap; z += spacing) {
        const p = { x: x + (random() - 0.5) * jitter, z: z + (random() - 0.5) * jitter };
        if (pointInPolygon(p, poly.ring)) {
          result.push({ ...p, scale: 0.72 + random() * 0.75, rotation: random() * Math.PI * 2 });
        }
      }
    }
  }
  return result;
}

function makeMarinaYachts(THREE, scene, polygons, isLand) {
  const candidates = sampleVegetation(polygons, 28, 54, 20261225)
    .filter(p => !isLand(p))
    .slice(0, 30);
  if (!candidates.length) return 0;

  // A tapered multi-section hull, with a narrow bow and fuller stern shoulders.
  const sections = [
    { z: -4.75, width: 0.12, bottom: -0.72, deck: -0.02 },
    { z: -4.10, width: 0.72, bottom: -0.82, deck: 0.03 },
    { z: -3.15, width: 1.13, bottom: -0.88, deck: 0.08 },
    { z: -1.65, width: 1.42, bottom: -0.90, deck: 0.12 },
    { z: 0.25, width: 1.48, bottom: -0.88, deck: 0.16 },
    { z: 2.15, width: 1.30, bottom: -0.75, deck: 0.18 },
    { z: 3.55, width: 0.88, bottom: -0.58, deck: 0.15 },
    { z: 4.65, width: 0.18, bottom: -0.35, deck: 0.10 }
  ];
  const profile = [
    [-1, 0.70], [-0.82, 0.22], [0, 0], [0.82, 0.22], [1, 0.70], [0, 1]
  ];
  const vertices = [];
  const indices = [];
  for (const section of sections) {
    for (const [px, py] of profile) {
      vertices.push(
        px * section.width,
        section.bottom + (section.deck - section.bottom) * py,
        section.z
      );
    }
  }
  const stride = profile.length;
  for (let section = 0; section < sections.length - 1; section++) {
    for (let j = 0; j < stride; j++) {
      const a = section * stride + j;
      const b = section * stride + (j + 1) % stride;
      const d = (section + 1) * stride + (j + 1) % stride;
      const e = (section + 1) * stride + j;
      indices.push(a, b, e, b, d, e);
    }
  }
  const hullGeometry = new THREE.BufferGeometry();
  hullGeometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  hullGeometry.setIndex(indices);
  hullGeometry.computeVertexNormals();

  const count = candidates.length;
  const hullMaterial = new THREE.MeshStandardMaterial({
    color: 0xf2f0e8, roughness: 0.32, metalness: 0.12, side: THREE.DoubleSide
  });
  const stripeMaterial = new THREE.MeshStandardMaterial({ color: 0x183a50, roughness: 0.44, metalness: 0.16 });
  const teakMaterial = new THREE.MeshStandardMaterial({ color: 0x9b7650, roughness: 0.88 });
  const cabinMaterial = new THREE.MeshStandardMaterial({ color: 0xe9e5d9, roughness: 0.54 });
  const glassMaterial = new THREE.MeshStandardMaterial({ color: 0x1e3b48, roughness: 0.18, metalness: 0.2 });
  const trimMaterial = new THREE.MeshStandardMaterial({ color: 0xc3c5bf, roughness: 0.3, metalness: 0.72 });
  const darkMaterial = new THREE.MeshStandardMaterial({ color: 0x1b262a, roughness: 0.5, metalness: 0.3 });

  const hulls = new THREE.InstancedMesh(hullGeometry, hullMaterial, count);
  const decks = new THREE.InstancedMesh(new THREE.BoxGeometry(2.72, 0.12, 8.15), teakMaterial, count);
  const sideStripes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.22, 7.1), stripeMaterial, count * 2);
  const cabins = new THREE.InstancedMesh(new THREE.BoxGeometry(2.25, 1.25, 2.85), cabinMaterial, count);
  const sideWindows = new THREE.InstancedMesh(new THREE.BoxGeometry(0.075, 0.54, 2.2), glassMaterial, count * 2);
  const frontGlass = new THREE.InstancedMesh(new THREE.BoxGeometry(2.05, 0.65, 0.10), glassMaterial, count);
  const flybridges = new THREE.InstancedMesh(new THREE.BoxGeometry(2.45, 0.12, 2.85), cabinMaterial, count);
  const bridgeCanopies = new THREE.InstancedMesh(new THREE.BoxGeometry(2.55, 0.16, 2.5), cabinMaterial, count);
  const swimPlatforms = new THREE.InstancedMesh(new THREE.BoxGeometry(2.45, 0.14, 0.72), teakMaterial, count);
  const antennas = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.045, 1.15, 7), darkMaterial, count);
  const dummy = new THREE.Object3D();

  candidates.forEach((p, index) => {
    const yaw = p.rotation || 0;
    const scale = Math.min(1.12, Math.max(0.78, (p.scale || 1) * 0.82));
    const set = (mesh, instanceIndex, y, sx, sy, sz, zOffset = 0, xOffset = 0) => {
      dummy.position.set(p.x + xOffset * scale, y, p.z + zOffset * scale);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(sx * scale, sy * scale, sz * scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(instanceIndex, dummy.matrix);
    };

    set(hulls, index, 0.72, 1, 1, 1);
    set(decks, index, 0.94, 1, 1, 1, 0.00);
    set(cabins, index, 1.72, 1, 1, 1, -0.32);

    set(flybridges, index, 2.42, 1, 1, 1, -0.28);
    set(bridgeCanopies, index, 3.12, 1, 1, 1, -0.36);
    set(swimPlatforms, index, 0.82, 1, 1, 1, -4.55);
    set(antennas, index, 3.72, 1, 1, 1, -0.36);

    set(sideStripes, index * 2, 0.83, 1, 1, 1, 0.05, -1.40);
    set(sideStripes, index * 2 + 1, 0.83, 1, 1, 1, 0.05, 1.40);
    set(sideWindows, index * 2, 1.82, 1, 1, 1, -0.35, -1.14);
    set(sideWindows, index * 2 + 1, 1.82, 1, 1, 1, -0.35, 1.14);
    set(frontGlass, index, 2.03, 1, 1, 1, 1.06);
  });

  const meshes = [
    hulls, decks, sideStripes, cabins, sideWindows, frontGlass,
    flybridges, bridgeCanopies, swimPlatforms, antennas
  ];
  for (const mesh of meshes) {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  hulls.name = 'Marina yacht shaped hulls';
  decks.name = 'Marina yachts teak decks';
  cabins.name = 'Marina yacht cabins';
  sideWindows.name = 'Marina yacht panoramic side windows';
  flybridges.name = 'Marina yacht flybridges';
  bridgeCanopies.name = 'Marina yacht hardtops';
  return count;
}
function getHighwayWidth(type) {
  const widths = {
    motorway: 10, trunk: 8.5, primary: 7.5, secondary: 6.5, tertiary: 5.6,
    unclassified: 4.7, residential: 4.5, living_street: 4.2, service: 3.2,
    track: 3.0, road: 4.2, pedestrian: 2.8, footway: 1.7, path: 1.5,
    cycleway: 1.8, steps: 1.4
  };
  return widths[type] || 3.8;
}

function nearestRoadStart(roads, target) {
  let best = null;
  let bestD = Infinity;
  for (const road of roads) {
    if (['footway', 'path', 'steps', 'pedestrian'].includes(road.type)) continue;
    for (let i = 1; i < road.points.length; i++) {
      const a = road.points[i - 1];
      const b = road.points[i];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const lenSq = dx * dx + dz * dz;
      if (lenSq < 0.01) continue;
      let t = ((target.x - a.x) * dx + (target.z - a.z) * dz) / lenSq;
      t = Math.max(0, Math.min(1, t));
      const point = { x: a.x + dx * t, z: a.z + dz * t };
      const d = distance(point, target);
      if (d < bestD) {
        bestD = d;
        best = { ...point, heading: Math.atan2(dx, dz) };
      }
    }
  }
  return best || { ...target, heading: 0 };
}

export async function loadOsmWorld({ THREE, scene, materials, onProgress = () => {} }) {
  const bounds = projectedBounds();
  const osm = await fetchOsmData(onProgress);
  const elements = osm.elements || [];
  onProgress('Küstenlinien und Straßen werden verarbeitet');

  const coastSegments = [];
  for (const el of elements) {
    if (el.type !== 'way' || el.tags?.natural !== 'coastline') continue;
    coastSegments.push(...wayPoints(el, bounds, true));
  }
  const coastlineRings = stitchCoastSegments(coastSegments, bounds);
  const mainlandAnchors = [
    project(43.75617, 15.74612),
    project(43.7607, 15.7791),
    project(43.74575, 15.80201)
  ];
  coastlineRings.sort((a, b) => {
    const score = ring => mainlandAnchors.reduce((n, p) => n + (pointInPolygon(p, ring) ? 1 : 0), 0);
    const sa = score(a);
    const sb = score(b);
    if (sa !== sb) return sb - sa;
    return areaOf(b) - areaOf(a);
  });
  const landRings = coastlineRings.filter(r => areaOf(r) > 10000).slice(0, 35);
  if (!landRings.length) throw new Error('Die OpenStreetMap-Küstenlinien konnten nicht zu Landflächen verbunden werden.');

  const isLand = point => landRings.some(ring => pointInPolygon(point, ring));

  const terrainHeight = (x, z) => {
    const hillA = 24 * Math.exp(-(((x + 1750) / 1900) ** 2 + ((z - 1850) / 1250) ** 2));
    const hillB = 17 * Math.exp(-(((x - 1250) / 2200) ** 2 + ((z - 2250) / 1450) ** 2));
    const lowRelief = 0.22 * Math.sin(x * 0.0011) * Math.cos(z * 0.0013);
    return 0.2 + hillA + hillB + lowRelief;
  };

  onProgress('Landflächen und Küsten werden aufgebaut');
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry((bounds.maxX - bounds.minX) + 5000, (bounds.maxZ - bounds.minZ) + 5000),
    materials.sea
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.set((bounds.minX + bounds.maxX) / 2, 0, (bounds.minZ + bounds.maxZ) / 2);
  sea.name = 'Adriatic Sea';
  scene.add(sea);

  landRings.forEach((ring, i) => makeLandMesh(THREE, scene, ring, terrainHeight, i));

  const coastMaterial = new THREE.LineBasicMaterial({ color: 0xd5c49a, transparent: true, opacity: 0.92 });
  for (const ring of landRings) {
    const points = ring.map(p => new THREE.Vector3(p.x, terrainHeight(p.x, p.z) + 0.10, p.z));
    points.push(points[0]);
    const lineGeometry = new THREE.BufferGeometry().setFromPoints(points);
    const line = new THREE.Line(lineGeometry, coastMaterial);
    line.name = 'OpenStreetMap coastline edge';
    scene.add(line);
  }

  onProgress('Straßen und Wege werden gebaut');
  const roadMaterials = {
    major: new THREE.MeshStandardMaterial({ color: 0x333a3c, roughness: 0.96, side: THREE.DoubleSide }),
    local: new THREE.MeshStandardMaterial({ color: 0x45494a, roughness: 1, side: THREE.DoubleSide }),
    path: new THREE.MeshStandardMaterial({ color: 0x8e866f, roughness: 1, side: THREE.DoubleSide }),
    pier: new THREE.MeshStandardMaterial({ color: 0x806344, roughness: 0.92, side: THREE.DoubleSide })
  };
  const roads = [];
  const roadGeometryBatches = { major: [], local: [], path: [], pier: [] };
  let roadCount = 0;
  let pierCount = 0;
  for (const el of elements) {
    if (el.type !== 'way' || !el.tags) continue;
    if (el.tags.highway && !(el.tags.bridge === 'yes' && el.tags['bridge:name'] === 'Vanka sela most')) {
      const clipped = wayPoints(el, bounds, true);
      for (const points of clipped) {
        if (points.length < 2) continue;
        const type = el.tags.highway;
        const major = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'].includes(type);
        const path = ['footway', 'path', 'steps', 'pedestrian', 'cycleway'].includes(type);
        const batch = major ? 'major' : (path ? 'path' : 'local');
        const geometry = createRoadGeometry(THREE, points, getHighwayWidth(type), terrainHeight);
        if (geometry) roadGeometryBatches[batch].push(geometry);
        roads.push({ points, type, name: el.tags.name || '' });
        roadCount++;
      }
    }
    if (el.tags.man_made === 'pier') {
      const clipped = wayPoints(el, bounds, true);
      for (const points of clipped) {
        if (points.length < 2) continue;
        const geometry = createRoadGeometry(THREE, points, 4.2, () => 0.05);
        if (geometry) roadGeometryBatches.pier.push(geometry);
        pierCount++;
      }
    }
  }

  for (const batchName of Object.keys(roadGeometryBatches)) {
    const geometries = roadGeometryBatches[batchName];
    if (!geometries.length) continue;
    const merged = mergeGeometries(geometries, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, roadMaterials[batchName]);
    mesh.name = 'OpenStreetMap roads — ' + batchName;
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    scene.add(mesh);
    geometries.forEach(geometry => geometry.dispose());
  }

  onProgress('Dalmatinische Häuser und Kirchtürme werden aufgebaut');
  const architecture = addDalmatianArchitecture({
    THREE,
    scene,
    elements,
    project,
    terrainHeight
  });

  onProgress('Gebäudegrundrisse werden zu 3D-Häusern');
  const wallMaterials = [
    new THREE.MeshStandardMaterial({ color: 0xd9cfb8, roughness: 0.96 }),
    new THREE.MeshStandardMaterial({ color: 0xe7dfce, roughness: 0.98 }),
    new THREE.MeshStandardMaterial({ color: 0xcbbda2, roughness: 0.98 }),
    new THREE.MeshStandardMaterial({ color: 0xf0e9d8, roughness: 0.98 })
  ];
  const roofMaterials = [
    new THREE.MeshStandardMaterial({ color: 0x98513d, roughness: 0.94 }),
    new THREE.MeshStandardMaterial({ color: 0xb65f45, roughness: 0.94 }),
    new THREE.MeshStandardMaterial({ color: 0x855144, roughness: 0.96 })
  ];
  const buildingElements = elements
    .filter(el => el.type === 'way' && el.tags?.building)
    .map(el => ({ el, ring: polygonFromWay(el, bounds) }))
    .filter(item => item.ring)
    .map(item => ({ ...item, area: areaOf(item.ring) }))
    .filter(item => item.area >= 22)
    .sort((a, b) => b.area - a.area)
    .slice(0, 3200);

  const buildingBatches = Array.from({ length: wallMaterials.length * roofMaterials.length }, () => []);
  let buildingCount = 0;
  for (const item of buildingElements) {
    if (architecture.excludedBuildingIds.has(item.el.id)) continue;
    const tags = item.el.tags || {};
    const ring = item.ring;
    const shape = new THREE.Shape();
    ring.forEach((p, i) => {
      if (i === 0) shape.moveTo(p.x, -p.z);
      else shape.lineTo(p.x, -p.z);
    });
    shape.closePath();
    const type = String(tags.building || '').toLowerCase();
    let height = Number.parseFloat(String(tags.height || '').replace(',', '.'));
    if (!Number.isFinite(height) || height < 2 || height > 100) {
      const levels = Number.parseInt(tags['building:levels'] || '', 10);
      height = Number.isFinite(levels) && levels > 0
        ? Math.min(42, levels * 3.1)
        : (/church|chapel|cathedral|tower/.test(type) ? 15 : (/hotel|apartments|commercial/.test(type) ? 10 : 6.8 + (item.area > 260 ? 2.5 : 0)));
    }
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: false,
      steps: 1,
      curveSegments: 1
    });
    geometry.rotateX(-Math.PI / 2);
    const centroid = ring.reduce((acc, p) => ({ x: acc.x + p.x / ring.length, z: acc.z + p.z / ring.length }), { x: 0, z: 0 });
    const wallIndex = (item.el.id || buildingCount) % wallMaterials.length;
    const roofIndex = (item.el.id || buildingCount) % roofMaterials.length;
    geometry.translate(0, terrainHeight(centroid.x, centroid.z), 0);
    buildingBatches[wallIndex * roofMaterials.length + roofIndex].push(geometry);
    buildingCount++;
  }

  for (let i = 0; i < buildingBatches.length; i++) {
    const geometries = buildingBatches[i];
    if (!geometries.length) continue;
    const merged = mergeGeometries(geometries, true);
    if (!merged) continue;
    const wallIndex = Math.floor(i / roofMaterials.length);
    const roofIndex = i % roofMaterials.length;
    const mesh = new THREE.Mesh(merged, [wallMaterials[wallIndex], roofMaterials[roofIndex]]);
    mesh.name = 'OpenStreetMap building batch ' + i;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    scene.add(mesh);
    geometries.forEach(geometry => geometry.dispose());
  }

  onProgress('Wälder und Olivenhaine werden bepflanzt');
  const vegetationPolygons = [];
  const orchardPolygons = [];
  const marinaPolygons = [];
  const beachElements = [];
  for (const el of elements) {
    if (el.type !== 'way' || !el.tags) continue;
    const ring = polygonFromWay(el, bounds);
    if (!ring) continue;
    const tags = el.tags;
    const polygon = {
      ring,
      bounds: {
        minX: Math.min(...ring.map(p => p.x)),
        maxX: Math.max(...ring.map(p => p.x)),
        minZ: Math.min(...ring.map(p => p.z)),
        maxZ: Math.max(...ring.map(p => p.z))
      }
    };
    if (tags.landuse === 'forest' || tags.natural === 'wood') vegetationPolygons.push(polygon);
    if (tags.landuse === 'orchard' || tags.landuse === 'vineyard') orchardPolygons.push(polygon);
    if (tags.leisure === 'marina' || tags.landuse === 'harbour') marinaPolygons.push(polygon);
    if (tags.natural === 'beach' || tags.natural === 'sand') beachElements.push(ring);
  }
  vegetationPolygons.sort((a, b) =>
    (b.bounds.maxX - b.bounds.minX) * (b.bounds.maxZ - b.bounds.minZ) -
    (a.bounds.maxX - a.bounds.minX) * (a.bounds.maxZ - a.bounds.minZ)
  );
  orchardPolygons.sort((a, b) =>
    (b.bounds.maxX - b.bounds.minX) * (b.bounds.maxZ - b.bounds.minZ) -
    (a.bounds.maxX - a.bounds.minX) * (a.bounds.maxZ - a.bounds.minZ)
  );
  for (const ring of beachElements.slice(0, 80)) {
    makePolygonOverlay(THREE, scene, ring, 0xd8c496, 0.96, 'OpenStreetMap beach / sand area', terrainHeight, 0.10);
  }

  const pinePoints = sampleVegetation(vegetationPolygons, 30, 4300, 438);
  const olivePoints = sampleVegetation(orchardPolygons, 16, 1600, 802);
  const treeCount = makeTreeInstances(THREE, scene, pinePoints, terrainHeight, 'pine');
  const oliveCount = makeTreeInstances(THREE, scene, olivePoints, terrainHeight, 'olive');
  const yachtCount = makeMarinaYachts(THREE, scene, marinaPolygons, isLand);

  onProgress('Orte und Orientierungspunkte werden markiert');
  const townSpecs = [
    { name: 'TRIBUNJ', lat: 43.75617, lon: 15.74612 },
    { name: 'VODICE', lat: 43.7607, lon: 15.7791 },
    { name: 'SRIMA', lat: 43.74575, lon: 15.80201 }
  ];
  const towns = townSpecs.map(t => ({ ...t, ...project(t.lat, t.lon) }));
  for (const town of towns) addLabel(THREE, scene, town.name, town.x, town.z, terrainHeight(town.x, town.z) + 80, 0.9);

  const namedPlaces = elements.filter(el => {
    const name = el.tags?.name || '';
    return /Olympia Sky|Hangar|Marina Tribunj|Marina Vodice/i.test(name);
  });
  for (const el of namedPlaces.slice(0, 12)) {
    let point = null;
    if (el.lat != null && el.lon != null) point = project(el.lat, el.lon);
    else if (Array.isArray(el.geometry) && el.geometry.length) {
      const mid = el.geometry[Math.floor(el.geometry.length / 2)];
      point = project(mid.lat, mid.lon);
    }
    if (point) addLabel(THREE, scene, el.tags.name, point.x, point.z, terrainHeight(point.x, point.z) + 35, 0.5);
  }

  const vodice = project(43.7607, 15.7791);
  const start = nearestRoadStart(roads, vodice);

  const locationName = point => {
    let best = null;
    let bestD = Infinity;
    for (const town of towns) {
      const d = distance(point, town);
      if (d < bestD) { bestD = d; best = town.name; }
    }
    return bestD < 750 ? best : 'ADRIATISCHE KÜSTE';
  };

  function drawMinimap(ctx, width, height, carPosition) {
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, width / 2 - 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#0c5d6a';
    ctx.fillRect(0, 0, width, height);
    const mapX = x => (x - bounds.minX) / (bounds.maxX - bounds.minX) * width;
    const mapY = z => height - (z - bounds.minZ) / (bounds.maxZ - bounds.minZ) * height;
    ctx.fillStyle = '#79865b';
    ctx.strokeStyle = '#d7c89e';
    ctx.lineWidth = 1.4;
    for (const ring of landRings) {
      ctx.beginPath();
      ring.forEach((p, i) => {
        const x = mapX(p.x);
        const y = mapY(p.z);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const road of roads) {
      ctx.beginPath();
      road.points.forEach((p, i) => {
        const x = mapX(p.x);
        const y = mapY(p.z);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = ['primary', 'secondary', 'tertiary'].includes(road.type) ? '#f2e5c4' : 'rgba(230,232,215,.72)';
      ctx.lineWidth = ['primary', 'secondary'].includes(road.type) ? 1.6 : 0.65;
      ctx.stroke();
    }
    ctx.fillStyle = '#bdf2e6';
    ctx.beginPath();
    ctx.arc(mapX(carPosition.x), mapY(carPosition.z), 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  return {
    bounds,
    start,
    towns,
    roads,
    landRings,
    roadCount,
    buildingCount,
    treeCount: treeCount + oliveCount,
    pierCount,
    heightAt: terrainHeight,
    isLand: (x, z) => isLand({ x, z }),
    locationName,
    drawMinimap,
    stats: {
      roadSegments: roadCount,
      buildingFootprints: buildingCount,
      coastlinePolygons: landRings.length,
      trees: treeCount + oliveCount,
      piers: pierCount,
      yachts: yachtCount,
      detailedHouses: architecture.houseCount,
      detailedChurches: architecture.churchCount,
      detailedBridges: architecture.bridgeCount,
      architectureMeshes: architecture.mergedMeshes
    }
  };
}
