import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
import { loadOsmWorld } from './osm-world.js';

const root = document.getElementById('game-root');
const loading = document.getElementById('loading');
const errorPanel = document.getElementById('error');
const errorMessage = document.getElementById('error-message');
const loadingText = document.getElementById('loading-text');
const loadingPercent = document.getElementById('loading-percent');
const loadingFill = document.getElementById('loading-progress-fill');
const loadingTrack = document.querySelector('.loading-progress-track');

function updateLoadingProgress(percent, message) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  if (loadingFill) loadingFill.style.width = value + '%';
  if (loadingPercent) loadingPercent.textContent = value + '%';
  if (loadingTrack) loadingTrack.setAttribute('aria-valuenow', String(value));
  if (message && loadingText) loadingText.textContent = message.toUpperCase();
}

function loadingStage(message) {
  const stages = [
    ['Vorbereitete OpenStreetMap-Daten', 8],
    ['Küstenlinien und Straßen', 24],
    ['Copernicus-Höhendaten', 34],
    ['Copernicus-Höhengelände', 46],
    ['Adria-Wasser', 54],
    ['Straßen und Wege', 63],
    ['Dalmatinische Häuser', 70],
    ['Gebäudegrundrisse', 78],
    ['Wälder und Olivenhaine', 88],
    ['Orte und Orientierungspunkte', 94]
  ];
  const stage = stages.find(([label]) => message.includes(label));
  if (stage) updateLoadingProgress(stage[1], message);
}

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (error) {
  errorPanel.classList.remove('hidden');
  errorMessage.textContent = 'Dieser Browser konnte WebGL nicht starten. Bitte prüfe die Hardwarebeschleunigung.';
  throw error;
}

renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = window.innerWidth > 700;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
root.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9bc4cd);
scene.fog = new THREE.Fog(0x9bc4cd, 380, 1250);

const camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.1, 5000);
camera.position.set(-155, 16, -39);

const hemisphere = new THREE.HemisphereLight(0xdff4ee, 0x7d745b, 1.65);
scene.add(hemisphere);

const sun = new THREE.DirectionalLight(0xffe6bd, 2.4);
sun.position.set(-280, 420, -180);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -330;
sun.shadow.camera.right = 330;
sun.shadow.camera.top = 330;
sun.shadow.camera.bottom = -330;
sun.shadow.bias = -0.0008;
sun.shadow.normalBias = 0.035;
scene.add(sun);
scene.add(sun.target);

const mat = (color, roughness = 0.82, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

const materials = {
  sea: mat(0x167b88, 0.27, 0.18),
  road: mat(0x343b3c, 0.95),
  roadEdge: mat(0xb6b8a9, 0.9),
  sand: mat(0xd7c394, 0.98),
  stone: mat(0xd7c7a8, 0.95),
  roof: mat(0x9b5038, 0.9),
  plaster: mat(0xe4ddca, 0.95),
  white: mat(0xf0eee4, 0.72),
  glass: mat(0x467c84, 0.22, 0.12),
  darkGlass: mat(0x24414a, 0.18, 0.18),
  wood: mat(0x765034, 0.9),
  pine: mat(0x315c43, 0.95),
  pineLight: mat(0x47724d, 0.95),
  trunk: mat(0x6a4b30, 0.95),
  car: mat(0x1763a0, 0.27, 0.48),
  carDark: mat(0x101a22, 0.3, 0.25),
  tire: mat(0x101315, 0.96),
  chrome: mat(0xc5d2d3, 0.2, 0.72),
  lane: mat(0xe8e3d1, 0.9)
};

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const cylinderGeo = new THREE.CylinderGeometry(1, 1, 1, 12);
const sphereGeo = new THREE.SphereGeometry(1, 14, 10);

function addBox(parent, name, x, y, z, sx, sy, sz, material, castShadow = true) {
  const mesh = new THREE.Mesh(boxGeo, material);
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

let osmWorld = null;
updateLoadingProgress(3, 'ADRIA BAY WIRD VORBEREITET');
const loadingArtwork = document.querySelector('.loading-image');
if (loadingArtwork && !loadingArtwork.complete) {
  await new Promise(resolve => {
    loadingArtwork.addEventListener('load', resolve, { once: true });
    loadingArtwork.addEventListener('error', resolve, { once: true });
  });
}
updateLoadingProgress(6, 'KARTEN UND GELÄNDE WERDEN GELADEN');

try {
  osmWorld = await loadOsmWorld({
    THREE,
    scene,
    materials,
    onProgress: (message) => loadingStage(message)
  });
  console.info('ADRIA BAY: OpenStreetMap world loaded.', osmWorld.stats);
  const livePill = document.querySelector('.live-pill');
  if (livePill) livePill.innerHTML = '<span></span> OPENSTREETMAP WORLD';
} catch (error) {
  console.error('ADRIA BAY: OpenStreetMap world could not be loaded.', error);
  updateLoadingProgress(91, 'OFFLINE-TESTGEBIET WIRD VORBEREITET');
  const livePill = document.querySelector('.live-pill');
  if (livePill) livePill.textContent = 'OSM OFFLINE · TESTGEBIET';

  const fallbackWater = new THREE.Mesh(
    new THREE.PlaneGeometry(1500, 1200),
    materials.sea
  );
  fallbackWater.rotation.x = -Math.PI / 2;
  fallbackWater.position.y = -1;
  scene.add(fallbackWater);

  const fallbackLand = new THREE.Mesh(
    new THREE.PlaneGeometry(620, 420),
    mat(0x71845a, 1)
  );
  fallbackLand.rotation.x = -Math.PI / 2;
  fallbackLand.position.y = 0;
  fallbackLand.name = 'Temporary offline test ground — not real geography';
  scene.add(fallbackLand);

  const fallbackRoad = new THREE.Mesh(
    new THREE.PlaneGeometry(520, 8),
    materials.road
  );
  fallbackRoad.rotation.x = -Math.PI / 2;
  fallbackRoad.position.set(0, 0.3, 0);
  scene.add(fallbackRoad);
}

function groundY(x, z) {
  return osmWorld ? osmWorld.heightAt(x, z) : 0;
}

// PLAYER CAR: detailed Porsche 911 GT3 RS-inspired track coupe.
// Model is built from Three.js geometry so it is part of the actual 3D scene.
const car = new THREE.Group();
car.name = 'GT3 RS Track Coupe';
scene.add(car);

const carPaint = new THREE.MeshPhysicalMaterial({
  color: 0xc9d2d6, metalness: 0.72, roughness: 0.24,
  clearcoat: 1, clearcoatRoughness: 0.12
});
const carbon = new THREE.MeshStandardMaterial({ color: 0x101619, metalness: 0.42, roughness: 0.34 });
const carbonWeave = new THREE.MeshStandardMaterial({ color: 0x20282a, metalness: 0.55, roughness: 0.42 });
const glass = new THREE.MeshPhysicalMaterial({
  color: 0x10232b, metalness: 0.35, roughness: 0.12,
  transparent: true, opacity: 0.9, clearcoat: 1, side: THREE.DoubleSide
});
const trim = new THREE.MeshStandardMaterial({ color: 0x252c2e, metalness: 0.72, roughness: 0.3 });
const rubber = new THREE.MeshStandardMaterial({ color: 0x090c0d, roughness: 0.94 });
const rimMetal = new THREE.MeshStandardMaterial({ color: 0xb9c2c4, metalness: 0.92, roughness: 0.22 });
const brakeRed = new THREE.MeshStandardMaterial({ color: 0x9c2523, metalness: 0.28, roughness: 0.48 });
const lamp = new THREE.MeshPhysicalMaterial({
  color: 0xdce9ee, emissive: 0x8dbdce, emissiveIntensity: 0.75,
  metalness: 0.12, roughness: 0.12, transparent: true, opacity: 0.96
});
const rearLamp = new THREE.MeshStandardMaterial({
  color: 0xb51f23, emissive: 0x5d080a, emissiveIntensity: 0.7,
  metalness: 0.18, roughness: 0.2
});

function carBox(parent, name, x, y, z, sx, sy, sz, material, castShadow = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function carPoly(parent, name, points, material) {
  const geometry = new THREE.BufferGeometry();
  const vertices = [];
  for (const point of points) vertices.push(point[0], point[1], point[2]);
  const indices = [];
  for (let i = 1; i < points.length - 1; i++) indices.push(0, i, i + 1);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.material = material;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// Loft a smooth body from cross-sections along the car's length.
// The nose points toward +Z; the broad rear haunches are toward -Z.
function carLoft(parent, name, sections, material, radialSteps = 10) {
  const vertices = [];
  const indices = [];
  const profile = [
    [-0.52, 1], [-0.92, 0.88], [-1, 0.42], [-0.91, 0.12], [-0.64, 0],
    [0.64, 0], [0.91, 0.12], [1, 0.42], [0.92, 0.88], [0.52, 1]
  ];
  for (const section of sections) {
    const [z, width, bottom, shoulder, top] = section;
    for (const [px, py] of profile) {
      let y;
      if (py === 0) y = bottom;
      else if (py < 0.4) y = bottom + (shoulder - bottom) * py / 0.4;
      else y = shoulder + (top - shoulder) * (py - 0.4) / 0.6;
      vertices.push(px * width, y, z);
    }
  }
  const stride = profile.length;
  for (let s = 0; s < sections.length - 1; s++) {
    for (let j = 0; j < stride; j++) {
      const a = s * stride + j;
      const b = s * stride + (j + 1) % stride;
      const c = (s + 1) * stride + j;
      const d = (s + 1) * stride + (j + 1) % stride;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.material = material;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function makeWheel(side, z, label) {
  const wheel = new THREE.Group();
  wheel.name = label;
  wheel.position.set(side * 1.02, 0.53, z);
  car.add(wheel);

  const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.34, 36, 1), rubber);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  wheel.add(tire);

  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.045, 32), trim);
  disc.rotation.z = Math.PI / 2;
  disc.position.x = side * 0.105;
  wheel.add(disc);

  const caliper = carBox(wheel, label + ' red brake caliper', side * 0.13, 0.12, 0.24, 0.11, 0.32, 0.17, brakeRed);
  caliper.rotation.x = -0.2;

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.39, 24), rimMetal);
  hub.rotation.z = Math.PI / 2;
  wheel.add(hub);

  const rimFace = new THREE.Group();
  rimFace.position.x = side * 0.178;
  wheel.add(rimFace);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.355, 0.027, 8, 36), rimMetal);
  lip.rotation.y = Math.PI / 2;
  rimFace.add(lip);
  for (let spoke = 0; spoke < 10; spoke++) {
    const bar = carBox(rimFace, label + ' forged wheel spoke', 0, 0, 0, 0.045, 0.57, 0.055, rimMetal, false);
    bar.rotation.x = spoke * Math.PI / 5;
  }
  const centerCap = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.035, 20), carbon);
  centerCap.rotation.z = Math.PI / 2;
  centerCap.position.x = side * 0.012;
  rimFace.add(centerCap);

  const arch = new THREE.Mesh(new THREE.TorusGeometry(0.535, 0.065, 8, 28, Math.PI), carbon);
  arch.rotation.y = Math.PI / 2;
  arch.position.set(side * 0.96, 0.55, z);
  car.add(arch);
  return wheel;
}

// Main sculpted shell and dark lower aero floor.
carLoft(car, 'Sculpted metallic GT3 body', [
  [-2.34, 0.78, 0.49, 0.88, 1.00],
  [-2.12, 0.91, 0.44, 1.03, 1.17],
  [-1.72, 1.00, 0.41, 1.16, 1.26],
  [-1.12, 1.00, 0.40, 1.16, 1.24],
  [-0.35, 0.94, 0.40, 1.12, 1.19],
  [0.55, 0.91, 0.41, 1.08, 1.15],
  [1.28, 0.97, 0.43, 1.05, 1.12],
  [1.82, 0.91, 0.47, 0.98, 1.05],
  [2.22, 0.72, 0.53, 0.82, 0.88]
], carPaint);
carBox(car, 'Carbon undertray', 0, 0.42, -0.02, 1.74, 0.12, 4.25, carbon);
carBox(car, 'Front carbon splitter', 0, 0.43, 2.30, 2.12, 0.10, 0.62, carbon);
carBox(car, 'Splitter outer wing left', -0.93, 0.43, 2.32, 0.26, 0.13, 0.72, carbonWeave);
carBox(car, 'Splitter outer wing right', 0.93, 0.43, 2.32, 0.26, 0.13, 0.72, carbonWeave);

// Cockpit greenhouse, sloping windscreen and rear glass.
carLoft(car, 'Dark glass cockpit', [
  [-1.12, 0.65, 1.16, 1.25, 1.83],
  [-0.66, 0.70, 1.18, 1.78, 2.03],
  [0.10, 0.69, 1.16, 1.89, 2.08],
  [0.66, 0.64, 1.12, 1.66, 1.90],
  [0.93, 0.57, 1.10, 1.34, 1.56]
], glass);
carBox(car, 'Painted roof panel', 0, 2.045, -0.22, 1.04, 0.105, 0.72, carPaint);
carBox(car, 'Roof carbon centre stripe', 0, 2.102, -0.22, 0.13, 0.012, 0.68, carbonWeave);

// Windshield and rear hatch glass, plus narrow structural pillars.
for (const side of [-1, 1]) {
  const sx = side;
  carPoly(car, 'Front windshield glass', [
    [sx * 0.07, 1.91, 0.81], [sx * 0.58, 1.78, 0.69],
    [sx * 0.54, 2.015, 0.12], [sx * 0.06, 2.045, 0.12]
  ], glass);
  carPoly(car, 'Rear sloped glass', [
    [sx * 0.06, 2.045, -0.66], [sx * 0.54, 2.00, -0.66],
    [sx * 0.62, 1.27, -1.25], [sx * 0.06, 1.27, -1.25]
  ], glass);
  carPoly(car, 'Side front window', [
    [sx * 0.705, 1.31, 0.79], [sx * 0.655, 1.78, 0.58],
    [sx * 0.66, 1.94, 0.08], [sx * 0.70, 1.94, -0.48],
    [sx * 0.715, 1.34, -0.48]
  ], glass);
  carPoly(car, 'Side rear quarter window', [
    [sx * 0.715, 1.32, -0.59], [sx * 0.66, 1.91, -0.59],
    [sx * 0.59, 1.87, -0.98], [sx * 0.67, 1.30, -1.12]
  ], glass);

  // Painted window frames, mirrors and sculpted side skirts.
  const aPillar = carBox(car, 'Painted A pillar', sx * 0.64, 1.60, 0.66, 0.095, 0.72, 0.13, carPaint);
  aPillar.rotation.x = -0.42;
  const bPillar = carBox(car, 'Black B pillar', sx * 0.70, 1.63, -0.50, 0.075, 0.70, 0.11, carbon);
  bPillar.rotation.x = 0.04;
  carBox(car, 'Carbon side skirt', sx * 0.94, 0.50, -0.03, 0.18, 0.17, 2.60, carbon);
  const mirrorStem = carBox(car, 'Mirror stem', sx * 0.86, 1.34, 0.49, 0.23, 0.075, 0.20, trim);
  mirrorStem.rotation.z = sx * -0.14;
  const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 10), carPaint);
  mirror.scale.set(1.0, 0.55, 0.78);
  mirror.position.set(sx * 1.01, 1.39, 0.46);
  car.add(mirror);

  // Functional-looking side air outlet behind the front wheel.
  carBox(car, 'Front fender side vent', sx * 0.985, 0.91, 0.83, 0.045, 0.27, 0.48, carbon);
  for (let slat = 0; slat < 3; slat++) {
    carBox(car, 'Side vent carbon slat', sx * 1.012, 0.82 + slat * 0.085, 0.83, 0.025, 0.025, 0.35, rimMetal, false);
  }
  const doorHandle = carBox(car, 'Flush door handle', sx * 0.953, 1.02, -0.05, 0.027, 0.045, 0.23, trim, false);
}

makeWheel(-1, 1.37, 'Front left wheel');
makeWheel(1, 1.37, 'Front right wheel');
makeWheel(-1, -1.40, 'Rear left wheel');
makeWheel(1, -1.40, 'Rear right wheel');

// Hood creases and deep front air intakes.
for (const side of [-1, 1]) {
  const hoodLine = carBox(car, 'Hood sculpting crease', side * 0.50, 1.143, 1.57, 0.025, 0.015, 0.92, trim, false);
  hoodLine.rotation.x = -0.03;
  const headlightOuter = new THREE.Mesh(new THREE.SphereGeometry(0.245, 20, 14), carbon);
  headlightOuter.scale.set(1.05, 0.42, 0.88);
  headlightOuter.position.set(side * 0.62, 1.04, 1.91);
  car.add(headlightOuter);
  const headlightInner = new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 14), lamp);
  headlightInner.scale.set(1.05, 0.38, 0.86);
  headlightInner.position.set(side * 0.62, 1.075, 1.94);
  car.add(headlightInner);

  carBox(car, 'Front bumper intake', side * 0.64, 0.73, 2.18, 0.47, 0.36, 0.12, carbon);
  carBox(car, 'Front intake inner wall', side * 0.64, 0.73, 2.105, 0.33, 0.23, 0.035, trim, false);
  for (let fin = 0; fin < 4; fin++) {
    carBox(car, 'Front intake vertical fin', side * (0.50 + fin * 0.095), 0.73, 2.09, 0.022, 0.27, 0.035, rimMetal, false);
  }

  // Rear-engine cooling slots on the rear deck.
  for (let slot = 0; slot < 4; slot++) {
    const vent = carBox(car, 'Rear deck cooling vent', side * 0.56, 1.255, -1.72 + slot * 0.16, 0.33, 0.025, 0.055, carbon, false);
    vent.rotation.y = side * 0.06;
  }
}

// Full-width rear light bar, rear diffuser and central twin exhaust.
carBox(car, 'Rear light bar dark housing', 0, 1.02, -2.23, 1.55, 0.19, 0.075, carbon);
carBox(car, 'Continuous red rear light', 0, 1.045, -2.273, 1.42, 0.055, 0.025, rearLamp, false);
carBox(car, 'Rear diffuser', 0, 0.47, -2.20, 1.78, 0.24, 0.55, carbon);
for (let fin = -2; fin <= 2; fin++) {
  carBox(car, 'Rear diffuser vertical fin', fin * 0.29, 0.43, -2.34, 0.065, 0.22, 0.48, carbonWeave);
}
for (const side of [-1, 1]) {
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.13, 0.16, 18), rimMetal);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(side * 0.24, 0.68, -2.34);
  car.add(exhaust);
  carBox(car, 'Rear bumper reflector', side * 0.73, 0.82, -2.245, 0.24, 0.065, 0.035, rearLamp, false);
}

// Signature tall GT rear wing on two swan-neck carbon supports.
for (const side of [-1, 1]) {
  const support = carBox(car, 'Swan neck rear wing support', side * 0.54, 1.64, -1.94, 0.10, 0.70, 0.13, carbon);
  support.rotation.x = -0.10;
}
const wing = carBox(car, 'Large GT rear wing', 0, 2.04, -1.98, 2.02, 0.13, 0.53, carbonWeave);
wing.rotation.x = -0.035;
carBox(car, 'Rear wing leading edge', 0, 2.10, -1.77, 2.0, 0.045, 0.12, carbon);
for (const side of [-1, 1]) {
  carBox(car, 'Rear wing end plate', side * 1.01, 2.04, -1.98, 0.055, 0.28, 0.52, carbon);
}

// Small motorsport details: tow point, badges, hood pins, mirrors and side markers.
carBox(car, 'Front tow hook mount', 0.0, 0.52, 2.34, 0.19, 0.09, 0.08, brakeRed);
for (const side of [-1, 1]) {
  const sideMarker = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), lamp);
  sideMarker.position.set(side * 0.95, 0.92, 1.46);
  car.add(sideMarker);
  const hoodPin = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.018, 12), rimMetal);
  hoodPin.position.set(side * 0.72, 1.145, 1.26);
  car.add(hoodPin);
}

// ADRIA BAY TEST CAR: load the supplied Ferrari LaFerrari GLB when the asset is present.
// Attribution from the GLB metadata: SC (Sketchfab: srineshchethiya), CC BY 4.0.
// Keep the procedural coupe as a fallback if the model file has not been uploaded yet.
const ferrariLoader = new GLTFLoader();
ferrariLoader.load(
  './assets/ferrari-laferrari.glb',
  (gltf) => {
    const model = gltf.scene;
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const targetLength = 4.5;
    const scale = targetLength / Math.max(size.z, 0.001);
    model.scale.setScalar(scale);
    model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
    model.traverse((object) => {
      if (object.isMesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
    car.clear();
    car.add(model);
    car.name = 'Ferrari LaFerrari';
    console.info('ADRIA BAY: Ferrari LaFerrari GLB loaded.');
  },
  undefined,
  (error) => console.warn('ADRIA BAY: Ferrari model not loaded; using fallback car.', error)
);

const startPosition = new THREE.Vector3(
  osmWorld ? osmWorld.start.x : 0,
  0,
  osmWorld ? osmWorld.start.z : 0
);
let heading = osmWorld ? osmWorld.start.heading : Math.PI * 0.43;
let speed = 0;
let handbrake = false;
let overheadCamera = false;
car.position.set(startPosition.x, groundY(startPosition.x, startPosition.z), startPosition.z);
car.rotation.y = heading;

const keys = new Set();
const touchKeys = new Set();
const blockedKeys = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ']);

window.addEventListener('keydown', event => {
  if (blockedKeys.has(event.key)) event.preventDefault();
  const key = event.key.toLowerCase();
  keys.add(key);
  if (key === 'c' && !event.repeat) overheadCamera = !overheadCamera;
  if (key === 'r' && !event.repeat) resetCar();
  if (key === ' ') handbrake = true;
});
window.addEventListener('keyup', event => {
  const key = event.key.toLowerCase();
  keys.delete(key);
  if (key === ' ') handbrake = false;
});
window.addEventListener('blur', () => { keys.clear(); touchKeys.clear(); handbrake = false; });

document.querySelectorAll('[data-key]').forEach(button => {
  const key = button.dataset.key;
  const down = event => { event.preventDefault(); touchKeys.add(key); };
  const up = event => { event.preventDefault(); touchKeys.delete(key); };
  button.addEventListener('pointerdown', down);
  button.addEventListener('pointerup', up);
  button.addEventListener('pointercancel', up);
  button.addEventListener('pointerleave', up);
});

document.getElementById('close-help').addEventListener('click', () => {
  document.getElementById('help-card').classList.add('compact');
});
function pressed(key) { return keys.has(key) || touchKeys.has(key); }

function resetCar() {
  car.position.set(startPosition.x, groundY(startPosition.x, startPosition.z), startPosition.z);
  heading = Math.PI * 0.43;
  car.rotation.y = heading;
  speed = 0;
}

const clock = new THREE.Clock();
let fpsFrames = 0;
let fpsTime = 0;
let lastMiniMap = 0;
const speedElement = document.getElementById('speed');
const gearElement = document.getElementById('gear');
const locationElement = document.getElementById('location');
const fpsElement = document.getElementById('fps');
const miniMap = document.getElementById('minimap');
const miniCtx = miniMap.getContext('2d');

function updateCar(dt) {
  const forward = pressed('w') || pressed('arrowup');
  const reverse = pressed('s') || pressed('arrowdown');
  const left = pressed('a') || pressed('arrowleft');
  const right = pressed('d') || pressed('arrowright');

  if (forward) speed += 25 * dt;
  if (reverse) speed -= (speed > 1 ? 46 : 14) * dt;
  const maxSpeed = 47;
  speed = THREE.MathUtils.clamp(speed, -13, maxSpeed);

  const drag = handbrake ? 5.7 : 1.05;
  if (!forward && !reverse) speed *= Math.max(0, 1 - drag * dt);
  if (handbrake) speed *= Math.max(0, 1 - 4.8 * dt);

  const steering = (right ? 1 : 0) - (left ? 1 : 0);
  const speedFactor = THREE.MathUtils.clamp(Math.abs(speed) / 8, 0, 1);
  heading += steering * 1.75 * speedFactor * dt * (speed >= 0 ? 1 : -1);
  car.rotation.y = heading;

  const oldX = car.position.x;
  const oldZ = car.position.z;
  car.position.x += Math.sin(heading) * speed * dt;
  car.position.z += Math.cos(heading) * speed * dt;

  const outsideWorld = osmWorld
    ? !osmWorld.isLand(car.position.x, car.position.z)
    : (Math.abs(car.position.x) > 310 || Math.abs(car.position.z) > 210);
  if (outsideWorld) {
    car.position.x = oldX;
    car.position.z = oldZ;
    speed *= -0.18;
  }
  car.position.y = groundY(car.position.x, car.position.z) + 0.12;

  const kmh = Math.round(Math.abs(speed) * 3.1);
  speedElement.textContent = String(kmh).padStart(2, '0');
  gearElement.textContent = speed < -0.6 ? 'RÜCKWÄRTS' : (speed > 0.7 ? 'DRIVE' : 'PARK');
  locationElement.textContent = osmWorld
    ? osmWorld.locationName(car.position)
    : 'OFFLINE TEST AREA';
}

function updateCamera(dt) {
  const distance = overheadCamera ? 28 : 13;
  const height = overheadCamera ? 33 : 6.2;
  const targetOffset = new THREE.Vector3(0, height, -distance);
  targetOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), heading);
  const targetPosition = car.position.clone().add(targetOffset);
  camera.position.lerp(targetPosition, 1 - Math.exp(-4.2 * dt));
  const look = car.position.clone().add(new THREE.Vector3(0, overheadCamera ? 0 : 1.9, 0));
  camera.lookAt(look);
}

function drawMiniMap() {
  const ctx = miniCtx;
  const w = miniMap.width;
  const h = miniMap.height;
  if (osmWorld) {
    osmWorld.drawMinimap(ctx, w, h, car.position);
    return;
  }
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#0b5664';
  ctx.fillRect(0, 0, w, h);
  ctx.beginPath();
  ctx.ellipse(w / 2, h / 2 + 1, 60, 42, -0.06, 0, Math.PI * 2);
  ctx.fillStyle = '#78865b';
  ctx.fill();
  ctx.strokeStyle = '#d4c394';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(w / 2, h / 2 + 1, 55, 37, -0.06, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(238,231,211,.88)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 53, h / 2 + 7);
  ctx.bezierCurveTo(w / 2 - 15, h / 2 - 28, w / 2 + 15, h / 2 + 29, w / 2 + 52, h / 2 - 7);
  ctx.stroke();
  ctx.fillStyle = '#d7e9df';
  ctx.beginPath();
  ctx.arc(w / 2 - car.position.x * 0.23, h / 2 - car.position.z * 0.23, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.04);
  updateCar(dt);
  if (osmWorld) osmWorld.update(clock.elapsedTime);
  if (sun && sun.target) {
    sun.position.set(car.position.x - 280, car.position.y + 420, car.position.z - 180);
    sun.target.position.set(car.position.x, car.position.y, car.position.z);
    sun.target.updateMatrixWorld();
  }
  updateCamera(dt);
  renderer.render(scene, camera);

  fpsFrames++;
  fpsTime += dt;
  if (fpsTime >= 0.6) {
    fpsElement.textContent = Math.round(fpsFrames / fpsTime) + ' FPS';
    fpsFrames = 0;
    fpsTime = 0;
  }
  lastMiniMap += dt;
  if (lastMiniMap > 0.12) {
    drawMiniMap();
    lastMiniMap = 0;
  }
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
});

updateLoadingProgress(97, 'FAHRZEUG UND KAMERAS WERDEN VORBEREITET');
drawMiniMap();
animate();
updateLoadingProgress(100, 'ADRIA BAY IST BEREIT');
setTimeout(() => loading.classList.add('done'), 550);