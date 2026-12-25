import fs from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';

const EXTENT = {
  south: 43.718,
  west: 15.716,
  north: 43.785,
  east: 15.826
};
const TILE_LAT = 43;
const TILE_LON = 15;
const TILE_SIDE = 3601;
const WIDTH = 220;
const HEIGHT = 185;
const TILE_FILE = '/tmp/N43E015.hgt.gz';
const OUTPUT = 'assets/terrain-data.json';
const FALLBACK_URL = 'https://teo122232.github.io/adria-bay/assets/terrain-data.json';

function validGrid(data) {
  return data &&
    Number.isInteger(data.width) &&
    Number.isInteger(data.height) &&
    Array.isArray(data.elevation) &&
    data.elevation.length === data.width * data.height &&
    data.elevation.every(Number.isFinite);
}

async function fetchPreviousGrid() {
  try {
    const response = await fetch(FALLBACK_URL + '?fallback=' + Date.now(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(30000)
    });
    if (!response.ok) return null;
    const data = await response.json();
    return validGrid(data) ? data : null;
  } catch {
    return null;
  }
}

function buildFromHgt(raw) {
  const sampleCount = raw.length / 2;
  const side = Math.sqrt(sampleCount);
  if (!Number.isInteger(side) || (side !== 3601 && side !== 1201)) {
    throw new Error('Unexpected HGT tile dimensions: ' + raw.length + ' bytes.');
  }
  const intervals = side - 1;
  const arcSeconds = 3600 / intervals;

  function readHeight(row, column) {
    const r = Math.max(0, Math.min(side - 1, row));
    const c = Math.max(0, Math.min(side - 1, column));
    const value = raw.readInt16BE((r * side + c) * 2);
    return value === -32768 ? null : value;
  }

  function sample(latitude, longitude) {
    const column = Math.max(0, Math.min(intervals, (longitude - TILE_LON) * intervals));
    const row = Math.max(0, Math.min(intervals, (TILE_LAT + 1 - latitude) * intervals));
    const c0 = Math.floor(column);
    const r0 = Math.floor(row);
    const c1 = Math.min(intervals, c0 + 1);
    const r1 = Math.min(intervals, r0 + 1);
    const fx = column - c0;
    const fy = row - r0;
    const corners = [
      { value: readHeight(r0, c0), weight: (1 - fx) * (1 - fy) },
      { value: readHeight(r0, c1), weight: fx * (1 - fy) },
      { value: readHeight(r1, c0), weight: (1 - fx) * fy },
      { value: readHeight(r1, c1), weight: fx * fy }
    ].filter(p => p.value !== null);

    if (corners.length) {
      const weight = corners.reduce((sum, p) => sum + p.weight, 0);
      if (weight > 0) return corners.reduce((sum, p) => sum + p.value * p.weight, 0) / weight;
      return corners.reduce((sum, p) => sum + p.value, 0) / corners.length;
    }

    // Fill an occasional SRTM void from the nearest valid neighbour.
    for (let radius = 1; radius <= 6; radius++) {
      let total = 0;
      let count = 0;
      for (let dr = -radius; dr <= radius; dr++) {
        for (let dc = -radius; dc <= radius; dc++) {
          const value = readHeight(Math.round(row) + dr, Math.round(column) + dc);
          if (value !== null) {
            total += value;
            count++;
          }
        }
      }
      if (count) return total / count;
    }
    return 0;
  }

  const elevation = [];
  for (let r = 0; r < HEIGHT; r++) {
    const latitude = EXTENT.south + (EXTENT.north - EXTENT.south) * r / (HEIGHT - 1);
    for (let c = 0; c < WIDTH; c++) {
      const longitude = EXTENT.west + (EXTENT.east - EXTENT.west) * c / (WIDTH - 1);
      elevation.push(sample(latitude, longitude));
    }
  }

  return {
    width: WIDTH,
    height: HEIGHT,
    bounds: EXTENT,
    elevation,
    resolutionMeters: Math.round(111320 * arcSeconds / 3600 * Math.cos(43.75 * Math.PI / 180)),
    source: 'Mapzen/Skadi SRTM HGT tile N43E015 (' + arcSeconds.toFixed(2) + ' arc-seconds)',
    generatedAt: new Date().toISOString(),
    attribution: 'Mapzen terrain tiles / Skadi elevation dataset. Source notes: https://www.opentopodata.org/datasets/mapzen/'
  };
}

await fs.mkdir('assets', { recursive: true });
let output;
try {
  const compressed = await fs.readFile(TILE_FILE);
  const raw = gunzipSync(compressed);
  output = buildFromHgt(raw);
  console.log('Read Mapzen/Skadi SRTM tile N43E015.');
} catch (error) {
  console.warn('SRTM tile not available: ' + error.message);
  output = await fetchPreviousGrid();
  if (!output) throw new Error('No SRTM tile and no previously published terrain grid are available.');
  console.log('Reusing the previously published elevation grid.');
}

await fs.writeFile(OUTPUT, JSON.stringify(output));
await fs.writeFile(
  'assets/terrain-data-ATTRIBUTION.txt',
  'Elevation data: Mapzen / Skadi terrain tile N43E015, HGT grid.\\n' +
  'Source notes and resolution details: https://www.opentopodata.org/datasets/mapzen/\\n' +
  'Public terrain tile endpoint: https://s3.amazonaws.com/elevation-tiles-prod/skadi/N43/N43E015.hgt.gz\\n'
);
const minimum = Math.min(...output.elevation);
const maximum = Math.max(...output.elevation);
console.log('Wrote ' + OUTPUT + ' (' + WIDTH + ' x ' + HEIGHT + '), elevation range ' + minimum.toFixed(1) + ' m to ' + maximum.toFixed(1) + ' m, source resolution about ' + output.resolutionMeters + ' m.');
