import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const root = document.getElementById('game-root');
const loading = document.getElementById('loading');
const errorPanel = document.getElementById('error');
const errorMessage = document.getElementById('error-message');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (error) {
  errorPanel.classList.remove('hidden');
  errorMessage.textContent = 'Dieser Browser konnte WebGL nicht starten. Bitte prüfe die Hardwarebeschleunigung.';
  throw error;
}

renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
root.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9bc4cd);
scene.fog = new THREE.Fog(0x9bc4cd, 380, 1250);

const camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.1, 1800);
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
sun.shadow.bias = -0.00025;
scene.add(sun);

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

function islandHeight(x, z, rx = 230, rz = 150) {
  const nx = x / rx;
  const nz = z / rz;
  const radius = Math.sqrt(nx * nx + nz * nz);
  const hillA = 10 * Math.exp(-(((x + 85) / 95) ** 2 + ((z - 40) / 80) ** 2));
  const hillB = 7 * Math.exp(-(((x - 105) / 82) ** 2 + ((z - 72) / 90) ** 2));
  const ripple = 0.65 * Math.sin(x * 0.035) * Math.cos(z * 0.027);
  return 1.25 + Math.max(0, 1 - radius) * 8 + hillA + hillB + ripple;
}

function makeLand(name, centerX, centerZ, rx, rz, seed = 0) {
  const segments = 112;
  const rings = 22;
  const positions = [];
  const colors = [];
  const indices = [];
  const centerY = name === 'Mainland' ? 16 : 8;

  const grass = new THREE.Color(0x667c4d);
  const olive = new THREE.Color(0x87905a);
  const coast = new THREE.Color(0xcbbb91);

  positions.push(centerX, centerY, centerZ);
  colors.push(grass.r, grass.g, grass.b);

  for (let ring = 1; ring <= rings; ring++) {
    const t = ring / rings;
    for (let i = 0; i < segments; i++) {
      const angle = i / segments * Math.PI * 2;
      const edge = 1 + 0.045 * Math.sin(angle * 5 + seed) + 0.026 * Math.cos(angle * 9 - seed);
      const localX = Math.cos(angle) * rx * t * edge;
      const localZ = Math.sin(angle) * rz * t * edge;
      const radius = t * edge;
      let y;
      if (name === 'Mainland') {
        y = islandHeight(localX, localZ, rx, rz);
      } else {
        y = 1.25 + (1 - t) * 5 + 0.6 * Math.sin(angle * 3 + seed);
      }
      positions.push(centerX + localX, y, centerZ + localZ);
      const color = radius > 0.84 ? olive.clone().lerp(coast, (radius - 0.84) / 0.16) : grass.clone().lerp(olive, radius * 0.45);
      colors.push(color.r, color.g, color.b);
    }
  }

  for (let i = 0; i < segments; i++) {
    const a = 1 + i;
    const b = 1 + (i + 1) % segments;
    indices.push(0, b, a);
  }
  for (let ring = 1; ring < rings; ring++) {
    const inner = 1 + (ring - 1) * segments;
    const outer = 1 + ring * segments;
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      const a = inner + i, b = inner + next, c = outer + i, d = outer + next;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const landMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 1, flatShading: false
  });
  const land = new THREE.Mesh(geometry, landMaterial);
  land.name = name;
  land.position.set(0, 0, 0);
  land.receiveShadow = true;
  land.castShadow = true;
  scene.add(land);
  return land;
}

const sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), materials.sea);
sea.name = 'Adriatic Sea';
sea.rotation.x = -Math.PI / 2;
sea.position.y = 0;
sea.receiveShadow = true;
scene.add(sea);

makeLand('Mainland', 0, 0, 230, 150, 0.37);
makeLand('West Island', -340, 125, 70, 45, 1.2);
makeLand('East Island', 340, 115, 88, 53, 2.4);
makeLand('South Island', 205, -290, 64, 42, 0.8);

function groundY(x, z) {
  return islandHeight(x, z);
}

function makeRoad(name, points, width) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], 0, p[1])));
  const divisions = Math.max(100, points.length * 22);
  const vertices = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= divisions; i++) {
    const t = i / divisions;
    const p = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x);
    const y = groundY(p.x, p.z) + 0.42;
    const left = p.clone().addScaledVector(side, width / 2);
    const right = p.clone().addScaledVector(side, -width / 2);
    left.y = y;
    right.y = y;
    vertices.push(left.x, left.y, left.z, right.x, right.y, right.z);
    uvs.push(0, t * 9, 1, t * 9);
  }
  for (let i = 0; i < divisions; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const road = new THREE.Mesh(geometry, materials.road);
  road.name = name;
  road.receiveShadow = true;
  scene.add(road);

  for (let i = 5; i < divisions; i += 17) {
    const t = i / divisions;
    const p = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const dash = addBox(scene, name + ' lane dash', p.x, groundY(p.x, p.z) + 0.48, p.z,
      0.22, 0.035, 3.2, materials.lane, false);
    dash.rotation.y = Math.atan2(tangent.x, tangent.z);
  }
  return curve;
}

makeRoad('Coastal Ring Road', [
  [-194, -45], [-173, -90], [-122, -118], [-55, -123], [28, -116],
  [98, -91], [158, -48], [171, 10], [142, 63], [86, 102],
  [15, 119], [-67, 111], [-139, 75], [-188, 20], [-194, -45]
], 9);

makeRoad('City Boulevard', [
  [-112, -103], [-86, -63], [-55, -18], [-22, 27], [20, 70], [60, 104]
], 12);

makeRoad('Hillside Road', [
  [-140, 70], [-100, 112], [-45, 135], [25, 137], [95, 116], [145, 78]
], 7);

makeRoad('Village Lane', [
  [82, 62], [116, 79], [150, 74], [173, 47], [166, 15]
], 5.5);

function makeBuilding(x, z, width, depth, height, style = 'stone', name = 'Coastal House') {
  const group = new THREE.Group();
  group.position.set(x, groundY(x, z), z);
  group.name = name;
  scene.add(group);

  const wall = style === 'stone' ? materials.stone : (style === 'villa' ? materials.plaster : materials.white);
  addBox(group, name + ' walls', 0, height / 2, 0, width, height, depth, wall);
  if (style === 'stone') {
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(width, depth) * 0.72, 2.2, 4), materials.roof);
    roof.position.y = height + 1.0;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    group.add(roof);
  } else {
    addBox(group, name + ' roof', 0, height + 0.35, 0, width + 0.6, 0.7, depth + 0.6, style === 'villa' ? materials.roadEdge : materials.white);
  }

  const windowRows = Math.max(1, Math.floor(height / 4.2));
  const windows = Math.max(2, Math.floor(width / 4.5));
  for (let row = 0; row < windowRows; row++) {
    for (let col = 0; col < windows; col++) {
      const wx = -width * 0.34 + col * (width * 0.68 / Math.max(1, windows - 1));
      const wy = 2.1 + row * 3.7;
      addBox(group, name + ' window', wx, wy, depth / 2 + 0.06, 1.2, 1.55, 0.12, style === 'modern' ? materials.darkGlass : materials.glass, false);
    }
  }
  return group;
}

function createDistricts() {
  // Historic old-town core with tight limestone blocks and red roofs.
  const oldTown = [
    [-70, 17, 15, 14, 11], [-44, 43, 17, 15, 13], [-18, 56, 16, 15, 15],
    [12, 49, 18, 15, 12], [42, 27, 17, 16, 14], [40, -2, 15, 15, 10],
    [7, -18, 17, 16, 12], [-30, -10, 17, 15, 11], [-88, 50, 15, 14, 9]
  ];
  oldTown.forEach((b, i) => makeBuilding(b[0], b[1], b[2], b[3], b[4], 'stone', 'Old Town House ' + (i + 1)));

  // Modern Split-inspired waterfront blocks.
  const modern = [
    [80, 4, 23, 20, 24], [112, -15, 24, 21, 31], [139, 5, 22, 20, 20],
    [84, -38, 21, 18, 18], [130, -48, 23, 20, 26]
  ];
  modern.forEach((b, i) => makeBuilding(b[0], b[1], b[2], b[3], b[4], 'modern', 'Modern Apartment ' + (i + 1)));

  // Vodice-like promenade hotels.
  const hotels = [
    [-140, -60, 25, 19, 17], [-104, -82, 28, 20, 21], [-63, -87, 24, 19, 15]
  ];
  hotels.forEach((b, i) => makeBuilding(b[0], b[1], b[2], b[3], b[4], 'modern', 'Seafront Hotel ' + (i + 1)));

  // Tribunj-like fishing village.
  const village = [
    [103, 74, 14, 13, 8], [128, 89, 15, 14, 9], [151, 70, 14, 13, 8],
    [165, 42, 16, 14, 10], [125, 39, 13, 13, 7], [91, 48, 13, 12, 8]
  ];
  village.forEach((b, i) => makeBuilding(b[0], b[1], b[2], b[3], b[4], 'stone', 'Fishing Village House ' + (i + 1)));

  // Luxury cove and villas.
  const villas = [[135, -104], [166, -83], [186, -48], [176, -126]];
  villas.forEach((p, i) => makeBuilding(p[0], p[1], 23, 19, 9, 'villa', 'Luxury Villa ' + (i + 1)));

  // Main square and old bell tower.
  addBox(scene, 'Old Town Square', -8, groundY(-8, 12) + 0.3, 17, 37, 0.35, 27, materials.sand, false);
  makeBuilding(-8, 84, 10, 10, 26, 'stone', 'Stone Bell Tower');
}
createDistricts();

function makePine(x, z, scale = 1) {
  const y = groundY(x, z);
  const trunk = new THREE.Mesh(cylinderGeo, materials.trunk);
  trunk.position.set(x, y + 2.1 * scale, z);
  trunk.scale.set(0.35 * scale, 4.2 * scale, 0.35 * scale);
  trunk.castShadow = true;
  scene.add(trunk);

  const crown = new THREE.Mesh(new THREE.ConeGeometry(2.5 * scale, 6.2 * scale, 7), materials.pine);
  crown.position.set(x, y + 6.0 * scale, z);
  crown.castShadow = true;
  scene.add(crown);
}
for (let i = 0; i < 56; i++) {
  const x = -204 + Math.random() * 408;
  const z = -134 + Math.random() * 268;
  const radius = Math.sqrt((x / 230) ** 2 + (z / 150) ** 2);
  if (radius < 0.69 || (x > -100 && x < 190 && z > -110 && z < 105)) continue;
  if (radius < 0.97) makePine(x, z, 0.7 + Math.random() * 0.65);
}

// Sand beaches and a pale stone promenade beside the Vodice-style coast.
function makeCoastStrip(name, points, width, material, yOffset = 0.2) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], 0, p[1])));
  const steps = 60;
  const verts = [];
  const idx = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x);
    const y = groundY(p.x, p.z) + yOffset;
    const left = p.clone().addScaledVector(side, width / 2);
    const right = p.clone().addScaledVector(side, -width / 2);
    left.y = y; right.y = y;
    verts.push(left.x, left.y, left.z, right.x, right.y, right.z);
  }
  for (let i = 0; i < steps; i++) {
    const a = i * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  mesh.material.side = THREE.DoubleSide;
  scene.add(mesh);
}
makeCoastStrip('Vodice Beach', [[-194,-88],[-170,-111],[-139,-129],[-104,-135],[-71,-127]], 16, materials.sand, 0.28);
makeCoastStrip('Hidden Cove Beach', [[135,-136],[164,-131],[190,-111],[205,-82]], 13, materials.sand, 0.24);
makeCoastStrip('Seafront Promenade', [[-196,-78],[-170,-100],[-140,-117],[-108,-122]], 4.5, materials.roadEdge, 0.65);

// Marina with wooden piers and a handful of static Mediterranean motor yachts.
function makePier(x, z, width, length, rotation = 0) {
  const pier = addBox(scene, 'Marina Pier', x, 1.45, z, width, 1.0, length, materials.wood);
  pier.rotation.y = rotation;
  for (let i = -2; i <= 2; i++) {
    const post = new THREE.Mesh(cylinderGeo, materials.trunk);
    post.position.set(x + i * (width / 2.5), 0.3, z - length * 0.46);
    post.scale.set(0.35, 2.1, 0.35);
    scene.add(post);
    const post2 = post.clone();
    post2.position.z = z + length * 0.46;
    scene.add(post2);
  }
}
makePier(78, -139, 13, 65, 0);
makePier(104, -138, 12, 60, 0);
makePier(130, -132, 11, 48, 0);
makePier(96, -104, 55, 8, 0);

function makeYacht(x, z, scale = 1, heading = 0) {
  const group = new THREE.Group();
  group.position.set(x, 1.1, z);
  group.rotation.y = heading;
  group.scale.setScalar(scale);
  scene.add(group);
  addBox(group, 'White Yacht Hull', 0, 0, 0, 3.2, 0.72, 8.5, materials.white);
  addBox(group, 'Teak Yacht Deck', 0, 0.43, -0.1, 2.8, 0.16, 6.9, materials.wood);
  addBox(group, 'Yacht Cabin', 0, 1.08, 0.5, 2.45, 1.25, 3.3, materials.white);
  addBox(group, 'Yacht Windows', 0, 1.15, 2.18, 2.0, 0.63, 0.09, materials.darkGlass, false);
  addBox(group, 'Yacht Flybridge', 0, 1.95, 0.55, 2.55, 0.18, 2.1, materials.white);
  addBox(group, 'Yacht Windscreen', 0, 1.73, 1.48, 1.7, 0.55, 0.08, materials.glass, false);
  return group;
}
makeYacht(65, -120, 0.8, 0.2);
makeYacht(111, -119, 0.72, -0.12);
makeYacht(141, -113, 0.65, 0.1);
makeYacht(-40, -178, 0.92, 0.8);
makeYacht(260, 38, 0.9, -1.1);

// Lighthouse and lookout on the island headland.
const lighthouse = new THREE.Group();
lighthouse.position.set(-178, groundY(-178, 6), 6);
scene.add(lighthouse);
const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.1, 13, 12), materials.white);
tower.position.y = 6.5; tower.castShadow = true; lighthouse.add(tower);
const lantern = addBox(lighthouse, 'Lighthouse Lantern', 0, 13.8, 0, 4.2, 2.6, 4.2, materials.darkGlass);
const cap = new THREE.Mesh(new THREE.ConeGeometry(3.1, 2.4, 8), materials.roof);
cap.position.y = 16.3; lighthouse.add(cap);


// ADRIA BAY WORLD PASS: mehr bebaute Küste und erkennbare dalmatinische Details.
const extraStoneHomes = [
  [-112, 31, 13, 12, 9], [-96, 12, 12, 13, 8], [-75, -13, 13, 12, 9],
  [-53, 70, 12, 12, 10], [-22, 82, 13, 12, 9], [9, 79, 14, 12, 10],
  [34, 65, 12, 13, 9], [61, 43, 13, 12, 8], [75, 24, 12, 12, 9],
  [89, 92, 12, 12, 8], [113, 108, 13, 12, 9], [142, 105, 13, 12, 8],
  [177, 80, 12, 12, 8], [184, 52, 13, 12, 9], [151, 20, 12, 12, 8],
  [112, 17, 12, 12, 8], [-151, 28, 12, 12, 8], [-130, 48, 13, 12, 9]
];
extraStoneHomes.forEach((b, i) => makeBuilding(b[0], b[1], b[2], b[3], b[4], 'stone', 'Dalmatian Home ' + (i + 1)));

const extraModernBlocks = [
  [94, -70, 19, 17, 19], [121, -78, 20, 17, 23], [151, -61, 18, 17, 18],
  [74, -12, 17, 16, 16], [106, -35, 18, 16, 21], [-89, -102, 20, 17, 15],
  [-44, -105, 19, 17, 17], [-12, -96, 20, 18, 19]
];
extraModernBlocks.forEach((b, i) => makeBuilding(b[0], b[1], b[2], b[3], b[4], 'modern', 'Coastal Apartment ' + (i + 1)));

const extraVillas = [[151,-145],[180,-145],[205,-119],[202,-91],[181,-23],[154,-4]];
extraVillas.forEach((p, i) => {
  const villa = makeBuilding(p[0], p[1], 19, 16, 8 + (i % 3), 'villa', 'Adriatic Villa ' + (i + 1));
  addBox(villa, 'Villa terrace', 0, 0.25, 10, 23, 0.28, 7, materials.roadEdge, false);
  addBox(villa, 'Villa pool', 0, 0.45, 14, 9, 0.22, 4, materials.sea, false);
});

function makePalm(x, z, scale = 1) {
  const y = groundY(x, z);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * scale, 0.38 * scale, 5.2 * scale, 9), materials.trunk);
  stem.position.set(x, y + 2.6 * scale, z);
  stem.rotation.z = -0.07;
  stem.castShadow = true;
  scene.add(stem);
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.42 * scale, 4.2 * scale, 5), materials.pineLight);
    leaf.position.set(x + Math.cos(angle) * 1.55 * scale, y + 5.1 * scale, z + Math.sin(angle) * 1.55 * scale);
    leaf.rotation.z = Math.PI / 2 - Math.cos(angle) * 0.55;
    leaf.rotation.x = Math.sin(angle) * 0.55;
    leaf.castShadow = true;
    scene.add(leaf);
  }
}
[[-180,-103],[-157,-116],[-130,-121],[-105,-113],[-80,-116],[-55,-115],
 [76,-151],[94,-153],[116,-151],[140,-143],[168,-128],[194,-102],
 [-120,-55],[-95,-61],[60,8],[80,18],[98,34],[125,58],[151,64]].forEach((p, i) => makePalm(p[0], p[1], 0.85 + (i % 3) * 0.12));

function makeStreetLamp(x, z) {
  const y = groundY(x, z);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 5.2, 8), materials.carDark);
  pole.position.set(x, y + 2.6, z);
  pole.castShadow = true;
  scene.add(pole);
  const arm = addBox(scene, 'Street lamp arm', x + 0.55, y + 5.05, z, 1.2, 0.12, 0.12, materials.carDark, false);
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe6a8 }));
  light.position.set(x + 1.08, y + 4.9, z);
  scene.add(light);
}
[[-175,-88],[-145,-109],[-115,-119],[-85,-116],[-55,-110],[-20,-104],
 [18,-105],[52,-122],[80,-139],[110,-139],[140,-128],[164,-107],
 [-65,10],[-20,34],[25,43],[70,55],[115,68],[153,49]].forEach(p => makeStreetLamp(p[0], p[1]));

function makeBeachUmbrella(x, z, color) {
  const y = groundY(x, z) + 0.35;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.1, 7), materials.wood);
  pole.position.set(x, y + 1.05, z);
  scene.add(pole);
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.65, 0.55, 12), mat(color, 0.8));
  canopy.position.set(x, y + 2.15, z);
  canopy.rotation.x = Math.PI;
  canopy.castShadow = true;
  scene.add(canopy);
}
[[-178,-112],[-160,-121],[-142,-125],[-123,-127],[-103,-125],[-84,-119],
 [151,-132],[172,-122],[190,-105]].forEach((p, i) => makeBeachUmbrella(p[0], p[1], i % 2 ? 0xf1eee2 : 0x2d8190));

// Small fishing boats give the village shoreline more life.
function makeFishingBoat(x, z, heading = 0) {
  const boat = new THREE.Group();
  boat.position.set(x, 0.8, z);
  boat.rotation.y = heading;
  scene.add(boat);
  addBox(boat, 'Fishing boat hull', 0, 0, 0, 2.1, 0.55, 5.2, materials.white);
  addBox(boat, 'Fishing boat cabin', 0, 0.52, -0.35, 1.45, 0.8, 1.7, materials.white);
  addBox(boat, 'Fishing boat windshield', 0, 0.65, 0.55, 1.2, 0.38, 0.08, materials.darkGlass, false);
}
makeFishingBoat(188, 21, 0.4);
makeFishingBoat(205, 8, 0.1);
makeFishingBoat(91, -170, -0.2);
makeFishingBoat(115, -174, 0.15);

// ARCHITECTURE DETAIL PASS: Fassaden, Fensterläden, Balkone und Hauseingänge.
function addArchitectureDetails() {
  const buildings = scene.children.filter(object =>
    object.isGroup &&
    /House|Home|Village|Apartment|Hotel|Villa|Tower/.test(object.name)
  );

  for (const building of buildings) {
    const walls = building.children.find(child => child.isMesh && child.name.endsWith(' walls'));
    if (!walls) continue;
    const width = walls.scale.x;
    const depth = walls.scale.z;
    const height = walls.scale.y;
    const frontZ = depth / 2 + 0.16;
    const isStone = /House|Home|Village|Tower/.test(building.name);

    // Dark timber entrance with a stone threshold and small handle.
    const doorWidth = Math.min(1.55, width * 0.19);
    addBox(building, building.name + ' timber entrance', -width * 0.22, 1.15, frontZ,
      doorWidth, 2.3, 0.12, materials.wood, false);
    addBox(building, building.name + ' door lintel', -width * 0.22, 2.38, frontZ + 0.02,
      doorWidth + 0.35, 0.18, 0.2, materials.roadEdge, false);
    const handle = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), materials.chrome);
    handle.position.set(-width * 0.22 + doorWidth * 0.34, 1.15, frontZ + 0.1);
    building.add(handle);

    const windows = building.children.filter(child => child.isMesh && child.name.endsWith(' window'));
    for (const windowMesh of windows) {
      const wx = windowMesh.position.x;
      const wy = windowMesh.position.y;
      const ww = windowMesh.scale.x;
      const wh = windowMesh.scale.y;
      const z = frontZ + 0.015;

      // Fine pale stone trim around the glazing.
      addBox(building, building.name + ' window lintel', wx, wy + wh / 2 + 0.12, z,
        ww + 0.38, 0.16, 0.18, materials.roadEdge, false);
      addBox(building, building.name + ' window sill', wx, wy - wh / 2 - 0.1, z,
        ww + 0.42, 0.18, 0.2, materials.roadEdge, false);

      if (isStone) {
        const shutter = mat(0x53634b, 0.88);
        addBox(building, building.name + ' left wooden shutter', wx - ww * 0.72, wy, z + 0.025,
          0.34, wh * 0.96, 0.12, shutter, false);
        addBox(building, building.name + ' right wooden shutter', wx + ww * 0.72, wy, z + 0.025,
          0.34, wh * 0.96, 0.12, shutter, false);
      }

      // Slim balcony slabs and railings on selected upper-floor windows.
      if (wy > 3.2 && (Math.round(wx * 10) % 2 === 0)) {
        addBox(building, building.name + ' balcony slab', wx, wy - wh * 0.72, z + 0.62,
          ww + 1.1, 0.18, 1.25, materials.roadEdge, false);
        addBox(building, building.name + ' balcony handrail', wx, wy - wh * 0.12, z + 1.16,
          ww + 1.05, 0.1, 0.1, materials.carDark, false);
        for (let post = -2; post <= 2; post++) {
          const px = wx + post * (ww + 0.8) / 4;
          addBox(building, building.name + ' balcony baluster', px, wy - wh * 0.43, z + 1.16,
            0.07, 0.58, 0.07, materials.carDark, false);
        }
      }
    }
  }
}
addArchitectureDetails();

// Promenade life: stone sea wall, benches, planters and marina bollards.
function makePromenadeFurniture(x, z, heading = 0) {
  const group = new THREE.Group();
  group.position.set(x, groundY(x, z) + 0.75, z);
  group.rotation.y = heading;
  scene.add(group);

  addBox(group, 'Promenade bench seat', 0, 0.62, 0, 2.5, 0.16, 0.72, materials.wood, false);
  addBox(group, 'Promenade bench back', 0, 1.12, -0.29, 2.5, 0.78, 0.14, materials.wood, false);
  for (const side of [-0.88, 0.88]) {
    addBox(group, 'Bench leg', side, 0.3, 0, 0.14, 0.6, 0.58, materials.carDark, false);
  }
}
[[-174,-91,0.15],[-143,-111,0.12],[-112,-119,0.05],[-80,-116,-0.08],[-48,-111,-0.1]].forEach(p => makePromenadeFurniture(p[0],p[1],p[2]));

function makeStonePlanter(x, z, radius = 1.15) {
  const y = groundY(x,z) + 0.35;
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.82, 0.7, 10), materials.roadEdge);
  pot.position.set(x,y,z);
  pot.castShadow = true;
  scene.add(pot);
  const shrub = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.78, 10, 8), materials.pine);
  shrub.position.set(x,y + 0.65,z);
  shrub.scale.y = 0.75;
  shrub.castShadow = true;
  scene.add(shrub);
}
[[-188,-82],[-153,-105],[-119,-115],[-88,-111],[-55,-106],[34,-111],[64,-132],[147,-119]].forEach(p=>makeStonePlanter(p[0],p[1]));

function makeMarinaBollard(x,z) {
  const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.18,0.24,0.75,10),materials.carDark);
  bollard.position.set(x,1.05,z);
  bollard.castShadow = true;
  scene.add(bollard);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.3,0.12,10),materials.chrome);
  cap.position.set(x,1.45,z);
  scene.add(cap);
}
for (const x of [70,84,98,112,126,140]) {
  makeMarinaBollard(x,-171);
  makeMarinaBollard(x,-105);
}

//// Player car: lightweight placeholder geometry, with simple arcade driving physics.
const car = new THREE.Group();
car.name = 'Player Blue Sport Coupe';
scene.add(car);
const carBody = addBox(car, 'Car Body', 0, 0.9, 0, 2.05, 0.68, 4.05, materials.car);
carBody.castShadow = true;
addBox(car, 'Car Hood', 0, 1.25, 1.18, 1.82, 0.2, 1.45, materials.car);
addBox(car, 'Car Cabin', 0, 1.48, -0.28, 1.55, 0.78, 1.85, materials.darkGlass);
addBox(car, 'Car Roof', 0, 1.91, -0.32, 1.48, 0.12, 1.55, materials.car);
addBox(car, 'Front Bumper', 0, 0.69, 2.04, 2.0, 0.22, 0.18, materials.carDark);
addBox(car, 'Rear Bumper', 0, 0.69, -2.04, 2.0, 0.22, 0.18, materials.carDark);
for (const side of [-1, 1]) {
  for (const z of [-1.25, 1.25]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.34, 18), materials.tire);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 1.02, 0.55, z);
    wheel.castShadow = true;
    car.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.36, 16), materials.chrome);
    hub.rotation.z = Math.PI / 2;
    hub.position.copy(wheel.position);
    car.add(hub);
  }
}
for (const side of [-1, 1]) {
  addBox(car, 'Headlight', side * 0.68, 1.0, 2.05, 0.48, 0.2, 0.08, materials.white, false);
  addBox(car, 'Tail Light', side * 0.7, 0.98, -2.05, 0.42, 0.18, 0.08, mat(0xc54034), false);
}

const startPosition = new THREE.Vector3(-151, 0, -70);
let heading = Math.PI * 0.43;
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

  const radius = Math.sqrt((car.position.x / 230) ** 2 + (car.position.z / 150) ** 2);
  if (radius > 0.965) {
    car.position.x = oldX;
    car.position.z = oldZ;
    speed *= -0.18;
  }
  car.position.y = groundY(car.position.x, car.position.z) + 0.12;

  const kmh = Math.round(Math.abs(speed) * 3.1);
  speedElement.textContent = String(kmh).padStart(2, '0');
  gearElement.textContent = speed < -0.6 ? 'RÜCKWÄRTS' : (speed > 0.7 ? 'DRIVE' : 'PARK');
  if (car.position.x > 75 && car.position.z > 25) locationElement.textContent = 'TRIBUNJ VILLAGE';
  else if (car.position.x > 60 && car.position.z < -55) locationElement.textContent = 'MARINA DISTRICT';
  else if (car.position.x > 65) locationElement.textContent = 'SPLIT CITY';
  else if (car.position.x < -90 && car.position.z < -35) locationElement.textContent = 'VODICE COAST';
  else locationElement.textContent = 'OLD TOWN';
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

drawMiniMap();
animate();
setTimeout(() => loading.classList.add('done'), 700);
