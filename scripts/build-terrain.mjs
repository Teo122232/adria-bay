import fs from 'node:fs/promises';

const EXTENT = {
  south: 43.718,
  west: 15.716,
  north: 43.785,
  east: 15.826
};

// The public Copernicus GLO-90 elevation grid is about 90 m per source cell.
// This 96 x 80 sample keeps the game terrain close to that native resolution.
const WIDTH = 96;
const HEIGHT = 80;
const BATCH_SIZE = 100;
const CONCURRENCY = 1;
const INTER_BATCH_DELAY_MS = 1100;
const OUTPUT = 'assets/terrain-data.json';
const FALLBACK_URL = 'https://teo122232.github.io/adria-bay/assets/terrain-data.json';

function errorDelay(error, attempt) { return Math.max(error?.retryAfterMs || 0, Math.min(45000, 5000 * attempt)); }

function makeCoordinates() {
  const values = [];
  for (let row = 0; row < HEIGHT; row++) {
    const latitude = EXTENT.south + (EXTENT.north - EXTENT.south) * row / (HEIGHT - 1);
    for (let column = 0; column < WIDTH; column++) {
      const longitude = EXTENT.west + (EXTENT.east - EXTENT.west) * column / (WIDTH - 1);
      values.push({ index: row * WIDTH + column, latitude, longitude });
    }
  }
  return values;
}

async function fetchBatch(batch, batchNumber, totalBatches) {
  let lastError;
  for (let attempt = 1; attempt <= 5; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);
    try {
      const url = new URL('https://api.open-meteo.com/v1/elevation');
      url.searchParams.set('latitude', batch.map(p => p.latitude.toFixed(5)).join(','));
      url.searchParams.set('longitude', batch.map(p => p.longitude.toFixed(5)).join(','));
      const response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal
      });
      if (!response.ok) {
        const retryAfter = Number(response.headers.get('retry-after'));
        const error = new Error('Open-Meteo HTTP ' + response.status);
        if (Number.isFinite(retryAfter) && retryAfter > 0) error.retryAfterMs = retryAfter * 1000;
        throw error;
      }
      const data = await response.json();
      if (!Array.isArray(data.elevation) || data.elevation.length !== batch.length) {
        throw new Error('Elevation response has an unexpected number of values.');
      }
      const result = data.elevation.map(value => Number(value));
      if (result.some(value => !Number.isFinite(value) || value < -500 || value > 9000)) {
        throw new Error('Elevation response contains invalid heights.');
      }
      console.log('Elevation batch ' + batchNumber + '/' + totalBatches + ' loaded.');
      return result;
    } catch (error) {
      lastError = error;
      console.warn('Elevation batch ' + batchNumber + ', attempt ' + attempt + ': ' + error.message);
    } finally {
      clearTimeout(timeout);
    }
    if (attempt < 5) {
      const backoff = errorDelay(lastError, attempt);
      await new Promise(resolve => setTimeout(resolve, backoff));
    }
  }
  throw lastError || new Error('Elevation service did not respond.');
}

async function fetchAllElevations(coordinates) {
  const batches = [];
  for (let i = 0; i < coordinates.length; i += BATCH_SIZE) {
    batches.push(coordinates.slice(i, i + BATCH_SIZE));
  }

  const values = new Array(coordinates.length);
  let nextBatch = 0;
  async function worker() {
    while (true) {
      const batchIndex = nextBatch++;
      if (batchIndex >= batches.length) return;
      const batch = batches[batchIndex];
      const heights = await fetchBatch(batch, batchIndex + 1, batches.length);
      batch.forEach((point, index) => {
        values[point.index] = heights[index];
      });
      if (batchIndex + 1 < batches.length) {
        await new Promise(resolve => setTimeout(resolve, INTER_BATCH_DELAY_MS));
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, batches.length) }, worker));
  if (values.some(value => !Number.isFinite(value))) throw new Error('Terrain grid is incomplete.');
  return values;
}

function isValidGrid(data) {
  return data &&
    data.width === WIDTH &&
    data.height === HEIGHT &&
    Array.isArray(data.elevation) &&
    data.elevation.length === WIDTH * HEIGHT &&
    data.elevation.every(value => Number.isFinite(value));
}

async function fetchPreviousGrid() {
  try {
    const response = await fetch(FALLBACK_URL + '?fallback=' + Date.now(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(30000)
    });
    if (!response.ok) return null;
    const data = await response.json();
    return isValidGrid(data) ? data : null;
  } catch {
    return null;
  }
}

await fs.mkdir('assets', { recursive: true });
const coordinates = makeCoordinates();
let elevation;
let source = 'Copernicus DEM 2021 GLO-90 via Open-Meteo Elevation API';
const previous = process.env.REFRESH_TERRAIN === '1' ? null : await fetchPreviousGrid();

if (previous) {
  elevation = previous.elevation;
  source = previous.source || source;
  console.log('Reusing the last deployed Copernicus GLO-90 terrain grid.');
} else {
  try {
    elevation = await fetchAllElevations(coordinates);
    console.log('Fetched ' + elevation.length + ' Copernicus GLO-90 elevation samples.');
  } catch (error) {
    console.error('Fresh terrain fetch failed: ' + error.message);
    const fallback = await fetchPreviousGrid();
    if (!fallback) throw new Error('No current elevation data and no previously deployed terrain grid is available.');
    elevation = fallback.elevation;
    source = fallback.source || source;
    console.warn('Reusing the last deployed elevation grid.');
  }
}

const output = {
  width: WIDTH,
  height: HEIGHT,
  bounds: EXTENT,
  elevation,
  resolutionMeters: 90,
  source,
  generatedAt: new Date().toISOString(),
  attribution: 'Copernicus DEM 2021 GLO-90; elevation values served by Open-Meteo. https://open-meteo.com/en/docs/elevation-api ; https://doi.org/10.5270/ESA-c5d3d65'
};
await fs.writeFile(OUTPUT, JSON.stringify(output));
await fs.writeFile(
  'assets/terrain-data-ATTRIBUTION.txt',
  'Elevation data: Copernicus DEM 2021 GLO-90, served by Open-Meteo Elevation API.\n' +
  'Open-Meteo documentation: https://open-meteo.com/en/docs/elevation-api\n' +
  'Copernicus DEM DOI: https://doi.org/10.5270/ESA-c5d3d65\n'
);
const minimum = Math.min(...elevation);
const maximum = Math.max(...elevation);
console.log('Wrote ' + OUTPUT + ' (' + WIDTH + ' x ' + HEIGHT + '), elevation range ' + minimum.toFixed(1) + ' m to ' + maximum.toFixed(1) + ' m.');
