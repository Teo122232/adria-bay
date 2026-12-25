import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function polygonFromElement(element, project) {
  if (!Array.isArray(element.geometry) || element.geometry.length < 4) return null;
  const first = element.geometry[0];
  const last = element.geometry[element.geometry.length - 1];
  if (Math.abs(first.lat - last.lat) > 0.00001 || Math.abs(first.lon - last.lon) > 0.00001) return null;
  return element.geometry.map(point => project(point.lat, point.lon));
}

function polygonArea(ring) {
  let total = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    total += a.x * b.z - b.x * a.z;
  }
  return Math.abs(total * 0.5);
}

function makeBuildingFrame(ring) {
  const center = ring.reduce((sum, p) => ({
    x: sum.x + p.x / ring.length,
    z: sum.z + p.z / ring.length
  }), { x: 0, z: 0 });

  let xx = 0, zz = 0, xz = 0;
  for (const p of ring) {
    const x = p.x - center.x;
    const z = p.z - center.z;
    xx += x * x;
    zz += z * z;
    xz += x * z;
  }
  const angle = 0.5 * Math.atan2(2 * xz, xx - zz);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const local = ring.map(p => {
    const x = p.x - center.x;
    const z = p.z - center.z;
    return { x: c * x + s * z, z: -s * x + c * z };
  });
  const minX = Math.min(...local.map(p => p.x));
  const maxX = Math.max(...local.map(p => p.x));
  const minZ = Math.min(...local.map(p => p.z));
  const maxZ = Math.max(...local.map(p => p.z));
  let length = maxX - minX;
  let depth = maxZ - minZ;
  let rotation = -angle;

  // Keep the longer footprint direction along the model's local X axis.
  if (depth > length) {
    local.forEach(p => {
      const x = p.x;
      p.x = p.z;
      p.z = -x;
    });
    const nextLength = depth;
    depth = length;
    length = nextLength;
    rotation -= Math.PI / 2;
  }
  return {
    center,
    local,
    length: Math.max(5.4, length),
    depth: Math.max(5.2, depth),
    rotation
  };
}

function addBox(THREE, parent, material, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addCylinder(THREE, parent, material, radiusTop, radiusBottom, height, x, y, z, segments = 12, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments),
    material
  );
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function addGableRoof(THREE, group, materials, length, depth, wallHeight, rise, tileRows = 5) {
  const run = depth / 2 + 0.32;
  const slopeLength = Math.sqrt(run * run + rise * rise);
  const angle = Math.atan2(rise, run);
  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(length + 0.72, 0.18, slopeLength),
      materials.roof
    );
    panel.position.set(0, wallHeight + rise / 2, side * run / 2);
    panel.rotation.x = side * angle;
    panel.castShadow = true;
    panel.receiveShadow = true;
    group.add(panel);

    for (let row = 0; row < tileRows; row++) {
      const z = side * ((row + 1) * run / (tileRows + 1));
      const y = wallHeight + rise - rise * Math.abs(z) / run + 0.12;
      const tile = new THREE.Mesh(
        new THREE.BoxGeometry(length + 0.82, 0.055, 0.18),
        row % 2 ? materials.roofLight : materials.roof
      );
      tile.position.set(0, y, z);
      tile.rotation.x = side * angle;
      tile.castShadow = true;
      group.add(tile);
    }
  }

  const ridge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, length + 0.8, 10),
    materials.roofDark
  );
  ridge.rotation.z = Math.PI / 2;
  ridge.position.set(0, wallHeight + rise + 0.08, 0);
  ridge.castShadow = true;
  group.add(ridge);
}

function addHouseFacade(THREE, group, materials, length, depth, height, withBalcony) {
  const facadeZ = -depth / 2 - 0.08;
  const floors = height > 5.6 ? 2 : 1;
  const windowPositions = [-length * 0.24, length * 0.24];

  for (let floor = 0; floor < floors; floor++) {
    const y = 2.1 + floor * 2.7;
    for (const x of windowPositions) {
      const w = Math.min(1.12, length * 0.16);
      const h = floor === 0 ? 1.2 : 1.08;
      addBox(THREE, group, materials.glass, w, h, 0.11, x, y, facadeZ);
      addBox(THREE, group, materials.trim, w + 0.34, 0.13, 0.18, x, y + h / 2 + 0.12, facadeZ - 0.02);
      addBox(THREE, group, materials.trim, w + 0.34, 0.13, 0.18, x, y - h / 2 - 0.12, facadeZ - 0.02);
      addBox(THREE, group, materials.trim, 0.12, h + 0.18, 0.18, x - w / 2 - 0.11, y, facadeZ - 0.02);
      addBox(THREE, group, materials.trim, 0.12, h + 0.18, 0.18, x + w / 2 + 0.11, y, facadeZ - 0.02);
      addBox(THREE, group, materials.shutter, 0.23, h * 0.88, 0.14, x - w / 2 - 0.22, y, facadeZ - 0.10);
      addBox(THREE, group, materials.shutter, 0.23, h * 0.88, 0.14, x + w / 2 + 0.22, y, facadeZ - 0.10);
    }
  }

  const doorX = -length * 0.12;
  addBox(THREE, group, materials.wood, 1.02, 2.25, 0.18, doorX, 1.12, facadeZ - 0.12);
  addBox(THREE, group, materials.trim, 1.27, 0.18, 0.23, doorX, 2.32, facadeZ - 0.13);
  addCylinder(THREE, group, materials.iron, 0.055, 0.055, 0.07, doorX + 0.32, 1.13, facadeZ - 0.24, 8, Math.PI / 2, 0, 0);

  if (withBalcony && height > 5.5) {
    const balconyY = Math.min(height - 1.45, 4.25);
    const balconyZ = facadeZ - 0.72;
    addBox(THREE, group, materials.trim, 3.05, 0.18, 1.15, length * 0.22, balconyY - 0.58, balconyZ);
    addBox(THREE, group, materials.iron, 3.05, 0.10, 0.10, length * 0.22, balconyY + 0.05, balconyZ - 0.50);
    for (let i = 0; i <= 8; i++) {
      addBox(THREE, group, materials.iron, 0.055, 0.63, 0.055,
        length * 0.22 - 1.48 + i * 0.37, balconyY - 0.26, balconyZ - 0.50);
    }
    addBox(THREE, group, materials.iron, 0.10, 0.10, 1.04, length * 0.22 - 1.48, balconyY + 0.05, balconyZ);
    addBox(THREE, group, materials.iron, 0.10, 0.10, 1.04, length * 0.22 + 1.48, balconyY + 0.05, balconyZ);
  }

  // A second, quieter set of windows keeps the model readable from the harbour side too.
  const backZ = depth / 2 + 0.06;
  for (const x of windowPositions) {
    addBox(THREE, group, materials.glass, 0.9, 1.1, 0.10, x, 2.45, backZ);
    addBox(THREE, group, materials.shutter, 0.18, 0.95, 0.13, x - 0.58, 2.45, backZ + 0.08);
    addBox(THREE, group, materials.shutter, 0.18, 0.95, 0.13, x + 0.58, 2.45, backZ + 0.08);
  }
}

function collectBatchedModel(group, batches) {
  group.updateMatrixWorld(true);
  group.traverse(object => {
    if (!object.isMesh || !object.geometry || !object.material) return;
    const geometry = object.geometry.clone();
    geometry.applyMatrix4(object.matrixWorld);
    if (!batches.has(object.material)) batches.set(object.material, []);
    batches.get(object.material).push(geometry);
  });
  group.clear();
}

function addDetailedHouse(THREE, item, materials, terrainHeight, batches) {
  const frame = makeBuildingFrame(item.ring);
  const group = new THREE.Group();
  group.position.set(frame.center.x, terrainHeight(frame.center.x, frame.center.z), frame.center.z);
  group.rotation.y = frame.rotation;

  const shape = new THREE.Shape();
  frame.local.forEach((p, index) => {
    if (index === 0) shape.moveTo(p.x, -p.z);
    else shape.lineTo(p.x, -p.z);
  });
  shape.closePath();

  const height = Math.max(5.8, Math.min(9.2, item.height || 6.8));
  const wallGeometry = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    steps: 1,
    curveSegments: 1
  });
  wallGeometry.rotateX(-Math.PI / 2);
  const walls = new THREE.Mesh(wallGeometry, materials.stone);
  walls.castShadow = true;
  walls.receiveShadow = true;
  group.add(walls);

  const roofRise = Math.min(2.8, Math.max(1.75, frame.depth * 0.30));
  addGableRoof(THREE, group, materials, frame.length, frame.depth, height, roofRise, 5);
  addHouseFacade(THREE, group, materials, frame.length, frame.depth, height, frame.length > 7.5);

  // Small chimney and pale stone corner quoins make the silhouette less generic.
  addBox(THREE, group, materials.stoneDark, 0.65, 1.35, 0.68,
    frame.length * 0.30, height + roofRise * 0.62, frame.depth * 0.12);
  addBox(THREE, group, materials.trim, 0.80, 0.16, 0.82,
    frame.length * 0.30, height + roofRise * 0.62 + 0.70, frame.depth * 0.12);

  collectBatchedModel(group, batches);
}

function addTribunjStoneBridge(THREE, element, project, terrainHeight, materials, batches) {
  const points = element.geometry.map(point => project(point.lat, point.lon));
  if (points.length < 2) return false;
  const start = points[0];
  const end = points[points.length - 1];
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const length = Math.hypot(dx, dz);
  if (length < 12 || length > 45) return false;

  const center = { x: (start.x + end.x) / 2, z: (start.z + end.z) / 2 };
  const group = new THREE.Group();
  group.position.set(center.x, terrainHeight(center.x, center.z), center.z);
  group.rotation.y = Math.atan2(-dz, dx);

  const width = 4.6;
  const deckY = 2.55;
  const archCurvePoints = [];
  for (let i = 0; i <= 42; i++) {
    const t = Math.PI * i / 42;
    const x = -length * 0.5 * Math.cos(t);
    const y = deckY - 0.82 - 1.30 * Math.sin(t);
    archCurvePoints.push(new THREE.Vector3(x, y, 0));
  }
  const archCurve = new THREE.CatmullRomCurve3(archCurvePoints);
  const arch = new THREE.Mesh(
    new THREE.TubeGeometry(archCurve, 64, 0.45, 12, false),
    materials.stone
  );
  arch.castShadow = true;
  arch.receiveShadow = true;
  group.add(arch);

  addBox(THREE, group, materials.stone, length, 0.70, width, 0, deckY, 0);
  addBox(THREE, group, materials.stoneDark, 2.6, 2.5, width + 0.35, -length * 0.5 + 0.8, deckY - 1.16, 0);
  addBox(THREE, group, materials.stoneDark, 2.6, 2.5, width + 0.35, length * 0.5 - 0.8, deckY - 1.16, 0);

  for (const side of [-1, 1]) {
    const railZ = side * (width / 2 - 0.25);
    addBox(THREE, group, materials.stone, length - 1.2, 0.88, 0.48, 0, deckY + 0.74, railZ);
    addBox(THREE, group, materials.trim, length - 1.0, 0.18, 0.66, 0, deckY + 1.27, railZ);
    for (let i = -4; i <= 4; i++) {
      const x = i * (length - 4) / 8;
      addBox(THREE, group, materials.stoneDark, 0.22, 0.32, 0.55, x, deckY + 0.55, railZ);
    }
  }

  // Subtle cobble bands across the deck make it read as a walkable old stone bridge.
  const tileCount = Math.max(12, Math.floor(length / 1.05));
  for (let i = 0; i < tileCount; i++) {
    const x = -length / 2 + (i + 0.5) * length / tileCount;
    for (const lane of [-1, 1]) {
      addBox(
        THREE, group, i % 3 === 0 ? materials.stoneDark : materials.trim,
        length / tileCount - 0.08, 0.045, 1.55,
        x, deckY + 0.38, lane * 0.78
      );
    }
  }

  // The bridge keeps its real OSM alignment; its model is assembled in local metres.
  collectBatchedModel(group, batches);
  return true;
}

function addClockFace(THREE, group, materials, x, y, z, side) {
  const face = new THREE.Mesh(
    new THREE.CylinderGeometry(0.74, 0.74, 0.13, 24),
    materials.trim
  );
  face.rotation.x = Math.PI / 2;
  face.position.set(x, y, z + side * 0.08);
  group.add(face);
  const darkFace = new THREE.Mesh(
    new THREE.CylinderGeometry(0.61, 0.61, 0.08, 24),
    materials.clock
  );
  darkFace.rotation.x = Math.PI / 2;
  darkFace.position.set(x, y, z + side * 0.16);
  group.add(darkFace);
  addBox(THREE, group, materials.iron, 0.055, 0.38, 0.06, x, y + 0.11, z + side * 0.23);
  addBox(THREE, group, materials.iron, 0.29, 0.055, 0.06, x + 0.13, y, z + side * 0.23);
}

function addChurchTower(THREE, group, materials, frame, wallHeight) {
  const towerW = Math.min(4.0, Math.max(3.1, frame.depth * 0.42));
  const towerD = towerW;
  const towerX = -frame.length * 0.30;
  const towerZ = 0;

  addBox(THREE, group, materials.stone, towerW, 11.6, towerD, towerX, 5.8, towerZ);
  addBox(THREE, group, materials.trim, towerW + 0.30, 0.42, towerD + 0.30, towerX, 11.5, towerZ);
  addBox(THREE, group, materials.stone, towerW + 0.18, 4.15, towerD + 0.18, towerX, 13.75, towerZ);
  addBox(THREE, group, materials.trim, towerW + 0.44, 0.28, towerD + 0.44, towerX, 15.82, towerZ);

  // Bell openings on the visible faces, with simple stone jambs and dark recesses.
  for (const side of [-1, 1]) {
    const frontZ = towerZ + side * (towerD / 2 + 0.10);
    addBox(THREE, group, materials.dark, 0.92, 1.65, 0.10, towerX, 14.15, frontZ);
    addBox(THREE, group, materials.trim, 1.18, 0.14, 0.16, towerX, 15.02, frontZ + side * 0.03);
    addBox(THREE, group, materials.trim, 0.14, 1.75, 0.16, towerX - 0.58, 14.15, frontZ + side * 0.03);
    addBox(THREE, group, materials.trim, 0.14, 1.75, 0.16, towerX + 0.58, 14.15, frontZ + side * 0.03);

    const bell = new THREE.Mesh(
      new THREE.SphereGeometry(0.30, 12, 8),
      materials.bell
    );
    bell.scale.set(0.78, 1.0, 0.78);
    bell.position.set(towerX, 13.80, frontZ - side * 0.12);
    group.add(bell);

    addClockFace(THREE, group, materials, towerX, 11.2, frontZ, side);
  }

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(towerW * 0.78, 3.45, 4),
    materials.roofDark
  );
  roof.rotation.y = Math.PI / 4;
  roof.position.set(towerX, 17.65, towerZ);
  roof.castShadow = true;
  group.add(roof);

  addBox(THREE, group, materials.iron, 0.16, 1.45, 0.16, towerX, 20.00, towerZ);
  addBox(THREE, group, materials.iron, 0.85, 0.16, 0.16, towerX, 20.18, towerZ);
}

function addChurchModel(THREE, item, materials, terrainHeight, batches) {
  const frame = makeBuildingFrame(item.ring);
  const group = new THREE.Group();
  group.position.set(frame.center.x, terrainHeight(frame.center.x, frame.center.z), frame.center.z);
  group.rotation.y = frame.rotation;

  const shape = new THREE.Shape();
  frame.local.forEach((p, index) => {
    if (index === 0) shape.moveTo(p.x, -p.z);
    else shape.lineTo(p.x, -p.z);
  });
  shape.closePath();

  const bodyHeight = Math.max(7.4, Math.min(9.0, item.height || 8));
  const bodyGeometry = new THREE.ExtrudeGeometry(shape, {
    depth: bodyHeight,
    bevelEnabled: false,
    steps: 1
  });
  bodyGeometry.rotateX(-Math.PI / 2);
  const body = new THREE.Mesh(bodyGeometry, materials.stone);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const roofRise = Math.min(3.4, Math.max(2.3, frame.depth * 0.30));
  addGableRoof(THREE, group, materials, frame.length, frame.depth, bodyHeight, roofRise, 6);

  // Church entrance, rose window and side windows.
  const frontZ = -frame.depth / 2 - 0.12;
  addBox(THREE, group, materials.wood, 1.65, 2.75, 0.22, frame.length * 0.19, 1.38, frontZ);
  addBox(THREE, group, materials.trim, 1.98, 0.23, 0.30, frame.length * 0.19, 2.88, frontZ - 0.04);
  const rose = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.62, 0.16, 24),
    materials.glass
  );
  rose.rotation.x = Math.PI / 2;
  rose.position.set(frame.length * 0.19, 5.2, frontZ - 0.06);
  group.add(rose);

  for (const x of [-frame.length * 0.22, frame.length * 0.22]) {
    addBox(THREE, group, materials.glass, 0.72, 1.65, 0.12, x, 4.3, frontZ);
    addBox(THREE, group, materials.trim, 0.16, 1.9, 0.18, x - 0.42, 4.3, frontZ - 0.04);
    addBox(THREE, group, materials.trim, 0.16, 1.9, 0.18, x + 0.42, 4.3, frontZ - 0.04);
  }

  addChurchTower(THREE, group, materials, frame, bodyHeight);
  collectBatchedModel(group, batches);
}

function makeSurfaceTexture(THREE, style) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  let seed = style === 'stone' ? 1847 : (style === 'roof' ? 6421 : 9107);
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  if (style === 'stone') {
    ctx.fillStyle = '#d7c9ad';
    ctx.fillRect(0, 0, 512, 512);
    const palette = ['#d3c4a6', '#e1d4bc', '#cbbc9f', '#d9cdb6', '#cfc0a1'];
    let y = -8;
    let row = 0;
    while (y < 520) {
      const rowHeight = 48 + random() * 22;
      let x = row % 2 ? -55 : -12;
      while (x < 520) {
        const blockWidth = 72 + random() * 78;
        ctx.fillStyle = palette[Math.floor(random() * palette.length)];
        ctx.fillRect(x + 2, y + 2, blockWidth - 4, rowHeight - 4);
        ctx.strokeStyle = 'rgba(95, 78, 56, 0.24)';
        ctx.lineWidth = 2.4;
        ctx.strokeRect(x + 2, y + 2, blockWidth - 4, rowHeight - 4);
        ctx.strokeStyle = 'rgba(255, 247, 225, 0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 5, y + 4);
        ctx.lineTo(x + blockWidth - 7, y + 4);
        ctx.stroke();
        x += blockWidth;
      }
      y += rowHeight;
      row++;
    }
    for (let i = 0; i < 2600; i++) {
      const value = random() > 0.5 ? 105 : 245;
      ctx.fillStyle = 'rgba(' + value + ',' + value + ',' + value + ',0.10)';
      ctx.fillRect(random() * 512, random() * 512, 1 + random() * 2, 1 + random() * 2);
    }
  } else if (style === 'roof') {
    ctx.fillStyle = '#824333';
    ctx.fillRect(0, 0, 512, 512);
    const palette = ['#914a38', '#a45640', '#b5654a', '#8a4333', '#9d513d'];
    const tileW = 34;
    const tileH = 29;
    for (let row = -1; row < 19; row++) {
      const offset = row % 2 ? tileW / 2 : 0;
      for (let x = -tileW; x < 540; x += tileW) {
        const px = x + offset;
        const py = row * tileH;
        ctx.fillStyle = palette[Math.floor(random() * palette.length)];
        ctx.beginPath();
        ctx.roundRect(px + 1.5, py + 1.5, tileW - 3, tileH - 3, 5);
        ctx.fill();
        ctx.strokeStyle = 'rgba(57, 28, 22, 0.54)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 194, 151, 0.18)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px + 5, py + 4);
        ctx.lineTo(px + tileW - 6, py + 4);
        ctx.stroke();
      }
    }
  } else {
    ctx.fillStyle = '#694a33';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) {
      const y = random() * 512;
      ctx.strokeStyle = random() > 0.5 ? 'rgba(37, 22, 14, 0.22)' : 'rgba(222, 181, 127, 0.18)';
      ctx.lineWidth = 1 + random() * 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(150, y - 5 + random() * 10, 340, y - 5 + random() * 10, 512, y);
      ctx.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(style === 'roof' ? 2.6 : 1.9, style === 'stone' ? 1.5 : 2.2);
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function makeMaterials(THREE) {
  const stoneTexture = makeSurfaceTexture(THREE, 'stone');
  const roofTexture = makeSurfaceTexture(THREE, 'roof');
  const woodTexture = makeSurfaceTexture(THREE, 'wood');
  return {
    stone: new THREE.MeshStandardMaterial({ color: 0xffffff, map: stoneTexture, bumpMap: stoneTexture, bumpScale: 0.035, roughness: 0.98 }),
    stoneDark: new THREE.MeshStandardMaterial({ color: 0xb2a58f, map: stoneTexture, roughness: 1 }),
    trim: new THREE.MeshStandardMaterial({ color: 0xe8ddc8, roughness: 0.92 }),
    roof: new THREE.MeshStandardMaterial({ color: 0xffffff, map: roofTexture, bumpMap: roofTexture, bumpScale: 0.018, roughness: 0.94 }),
    roofLight: new THREE.MeshStandardMaterial({ color: 0xffffff, map: roofTexture, roughness: 0.94 }),
    roofDark: new THREE.MeshStandardMaterial({ color: 0x754032, map: roofTexture, roughness: 0.96 }),
    wood: new THREE.MeshStandardMaterial({ color: 0xffffff, map: woodTexture, roughness: 0.93 }),
    shutter: new THREE.MeshStandardMaterial({ color: 0x536b53, roughness: 0.91 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x294650, roughness: 0.22, metalness: 0.16 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x252928, roughness: 0.76, metalness: 0.28 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x171d1c, roughness: 1 }),
    clock: new THREE.MeshStandardMaterial({ color: 0xe9e0ca, roughness: 0.84 }),
    bell: new THREE.MeshStandardMaterial({ color: 0x98733d, roughness: 0.56, metalness: 0.58 })
  };
}

function mergeAndAdd(THREE, scene, batches, prefix) {
  let meshCount = 0;
  for (const [material, geometries] of batches.entries()) {
    if (!geometries.length) continue;
    const merged = mergeGeometries(geometries, false);
    geometries.forEach(geometry => geometry.dispose());
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = prefix + ' · ' + meshCount;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    meshCount++;
  }
  return meshCount;
}

export function addDalmatianArchitecture({ THREE, scene, elements, project, terrainHeight }) {
  const materials = makeMaterials(THREE);
  const batches = new Map();
  const excludedBuildingIds = new Set();
  const houseCandidates = [];

  const anchors = [
    { name: 'Tribunj', point: project(43.75495, 15.74375), max: 520, limit: 18 },
    { name: 'Vodice', point: project(43.75880, 15.77692), max: 420, limit: 12 },
    { name: 'Srima', point: project(43.74575, 15.80201), max: 330, limit: 6 }
  ];

  for (const element of elements) {
    if (element.type !== 'way' || !element.tags?.building) continue;
    const ring = polygonFromElement(element, project);
    if (!ring) continue;
    const area = polygonArea(ring);
    if (area < 34 || area > 300) continue;

    const frame = makeBuildingFrame(ring);
    const tags = element.tags;
    const type = String(tags.building || '').toLowerCase();
    const isChurch = type === 'church' || tags.amenity === 'place_of_worship';
    if (isChurch) continue;
    if (!['yes', 'house', 'residential', 'apartments', 'detached'].includes(type)) continue;

    let nearest = null;
    let nearestDistance = Infinity;
    for (const anchor of anchors) {
      const d = Math.hypot(frame.center.x - anchor.point.x, frame.center.z - anchor.point.z);
      if (d < nearestDistance) { nearestDistance = d; nearest = anchor; }
    }
    if (!nearest || nearestDistance > nearest.max) continue;
    houseCandidates.push({
      element,
      ring,
      area,
      center: frame.center,
      anchor: nearest.name,
      distance: nearestDistance,
      height: (() => {
        const tagHeight = Number.parseFloat(String(tags.height || '').replace(',', '.'));
        if (Number.isFinite(tagHeight) && tagHeight >= 4 && tagHeight <= 12) return tagHeight;
        const levels = Number.parseInt(tags['building:levels'] || '', 10);
        return Number.isFinite(levels) && levels > 0 ? Math.min(9, levels * 2.9) : 6.8;
      })()
    });
  }

  const chosenHouses = [];
  for (const anchor of anchors) {
    const selection = houseCandidates
      .filter(item => item.anchor === anchor.name)
      .sort((a, b) => a.distance - b.distance || a.element.id - b.element.id)
      .slice(0, anchor.limit);
    chosenHouses.push(...selection);
  }

  for (const item of chosenHouses) {
    addDetailedHouse(THREE, item, materials, terrainHeight, batches);
    excludedBuildingIds.add(item.element.id);
  }

  let bridgeCount = 0;
  const bridgeElement = elements.find(element =>
    element.type === 'way' &&
    element.tags?.bridge === 'yes' &&
    (element.tags?.['bridge:name'] === 'Vanka sela most' ||
      (element.tags?.highway === 'pedestrian' && element.geometry?.length === 2))
  );
  if (bridgeElement && addTribunjStoneBridge(THREE, bridgeElement, project, terrainHeight, materials, batches)) {
    bridgeCount = 1;
  }

  let churchCount = 0;
  const churches = elements
    .filter(element =>
      element.type === 'way' &&
      element.tags?.building === 'church' &&
      element.tags?.amenity === 'place_of_worship'
    )
    .map(element => ({
      element,
      ring: polygonFromElement(element, project)
    }))
    .filter(item => item.ring && polygonArea(item.ring) > 25)
    .slice(0, 12);

  for (const item of churches) {
    const heightTag = Number.parseFloat(String(item.element.tags?.height || '').replace(',', '.'));
    item.height = Number.isFinite(heightTag) && heightTag > 5 && heightTag < 18 ? heightTag : 8;
    addChurchModel(THREE, item, materials, terrainHeight, batches);
    excludedBuildingIds.add(item.element.id);
    churchCount++;
  }

  const mergedMeshes = mergeAndAdd(THREE, scene, batches, 'Dalmatian 3D architecture');
  return {
    excludedBuildingIds,
    houseCount: chosenHouses.length,
    churchCount,
    bridgeCount,
    mergedMeshes
  };
}
