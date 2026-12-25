export async function fetchTerrainData(onProgress = () => {}) {
  onProgress('Copernicus-Höhendaten werden geladen');
  const response = await fetch('./assets/terrain-data.json', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'force-cache',
    headers: { Accept: 'application/json' }
  });
  if (!response.ok) throw new Error('Das Gelände-Höhenraster fehlt (HTTP ' + response.status + ').');
  const data = await response.json();
  if (!Number.isInteger(data.width) || !Number.isInteger(data.height) ||
      !Array.isArray(data.elevation) || data.elevation.length !== data.width * data.height ||
      data.elevation.some(value => !Number.isFinite(value))) {
    throw new Error('Das Gelände-Höhenraster ist fehlerhaft.');
  }
  return data;
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function createTerrainHeightSampler(terrainData, bounds) {
  const width = terrainData.width;
  const height = terrainData.height;
  const values = terrainData.elevation;

  return (x, z) => {
    const u = clamp((x - bounds.minX) / (bounds.maxX - bounds.minX), 0, 1) * (width - 1);
    const v = clamp((z - bounds.minZ) / (bounds.maxZ - bounds.minZ), 0, 1) * (height - 1);
    const x0 = Math.floor(u);
    const z0 = Math.floor(v);
    const x1 = Math.min(width - 1, x0 + 1);
    const z1 = Math.min(height - 1, z0 + 1);
    const fx = u - x0;
    const fz = v - z0;
    const h00 = values[z0 * width + x0];
    const h10 = values[z0 * width + x1];
    const h01 = values[z1 * width + x0];
    const h11 = values[z1 * width + x1];
    const south = h00 + (h10 - h00) * fx;
    const north = h01 + (h11 - h01) * fx;
    return south + (north - south) * fz;
  };
}

export function buildTerrainSurface(THREE, scene, bounds, landRings, heightAt) {
  // Dense render mesh interpolated from the Mapzen/Skadi SRTM source elevation grid.
  const xSegments = 260;
  const zSegments = 220;
  const columns = xSegments + 1;
  const rows = zSegments + 1;
  const vertexCount = columns * rows;
  const positions = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const indices = [];
  const low = new THREE.Color(0x8d9865);
  const middle = new THREE.Color(0x718653);
  const high = new THREE.Color(0x777e5b);
  const rock = new THREE.Color(0xa69b81);
  const landBounds = landRings.map(ring => ({
    ring,
    minX: Math.min(...ring.map(p => p.x)),
    maxX: Math.max(...ring.map(p => p.x)),
    minZ: Math.min(...ring.map(p => p.z)),
    maxZ: Math.max(...ring.map(p => p.z))
  }));

  const isLandPoint = (x, z) => {
    for (const area of landBounds) {
      if (x < area.minX - 1 || x > area.maxX + 1 || z < area.minZ - 1 || z > area.maxZ + 1) continue;
      let inside = false;
      const ring = area.ring;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[i];
        const b = ring[j];
        const crosses = ((a.z > z) !== (b.z > z)) &&
          (x < (b.x - a.x) * (z - a.z) / ((b.z - a.z) || 1e-12) + a.x);
        if (crosses) inside = !inside;
      }
      if (inside) return true;
    }
    return false;
  };

  const spanX = bounds.maxX - bounds.minX;
  const spanZ = bounds.maxZ - bounds.minZ;
  for (let row = 0; row < rows; row++) {
    const z = bounds.minZ + spanZ * row / zSegments;
    for (let column = 0; column < columns; column++) {
      const x = bounds.minX + spanX * column / xSegments;
      const index = row * columns + column;
      const y = heightAt(x, z);
      positions[index * 3] = x;
      positions[index * 3 + 1] = y;
      positions[index * 3 + 2] = z;

      let color;
      if (y < 18) {
        color = low.clone().lerp(middle, clamp(y / 18, 0, 1) * 0.35);
      } else if (y < 100) {
        color = middle.clone().lerp(high, clamp((y - 18) / 82, 0, 1));
      } else {
        color = high.clone().lerp(rock, clamp((y - 100) / 240, 0, 0.8));
      }
      const textureVariation = 0.96 + 0.045 * (
        Math.sin(x * 0.0047) * Math.cos(z * 0.0053) * 0.5 + 0.5
      );
      color.multiplyScalar(textureVariation);
      colors[index * 3] = color.r;
      colors[index * 3 + 1] = color.g;
      colors[index * 3 + 2] = color.b;
    }
  }

  const dx = spanX / xSegments;
  const dz = spanZ / zSegments;
  for (let row = 0; row < zSegments; row++) {
    const z = bounds.minZ + (row + 0.5) * dz;
    for (let column = 0; column < xSegments; column++) {
      const x = bounds.minX + (column + 0.5) * dx;
      const v00 = row * columns + column;
      const v10 = v00 + 1;
      const v01 = v00 + columns;
      const v11 = v01 + 1;
      if (isLandPoint(x - dx / 6, z - dz / 6)) indices.push(v00, v01, v10);
      if (isLandPoint(x + dx / 6, z + dz / 6)) indices.push(v10, v01, v11);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.98,
    side: THREE.DoubleSide
  }));
  mesh.name = 'Mapzen/Skadi SRTM terrain with real elevation';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  scene.add(mesh);
  return mesh;
}

export function createAnimatedOcean(THREE, scene, bounds) {
  const vertexShader = 'uniform float uTime;\\n' +
    'varying vec3 vWorldPosition;\\n' +
    'varying vec3 vWorldNormal;\\n' +
    'void main() {\\n' +
    '  vec3 p = position;\\n' +
    '  float phaseA = p.x * 0.0065 + p.y * 0.0045 + uTime * 0.62;\\n' +
    '  float phaseB = p.x * 0.0030 - p.y * 0.0090 - uTime * 0.43;\\n' +
    '  float phaseC = p.y * 0.0180 + uTime * 0.88;\\n' +
    '  float wave = sin(phaseA) * 0.20 + cos(phaseB) * 0.13 + sin(phaseC) * 0.045;\\n' +
    '  float derivativeX = cos(phaseA) * 0.00130 - sin(phaseB) * 0.00039;\\n' +
    '  float derivativeY = cos(phaseA) * 0.00090 + sin(phaseB) * 0.00117 + cos(phaseC) * 0.00081;\\n' +
    '  p.z += wave;\\n' +
    '  vec4 worldPosition = modelMatrix * vec4(p, 1.0);\\n' +
    '  vWorldPosition = worldPosition.xyz;\\n' +
    '  vWorldNormal = normalize(mat3(modelMatrix) * vec3(-derivativeX, -derivativeY, 1.0));\\n' +
    '  gl_Position = projectionMatrix * viewMatrix * worldPosition;\\n' +
    '}';

  const fragmentShader = 'uniform float uTime;\\n' +
    'uniform vec3 uSunDirection;\\n' +
    'varying vec3 vWorldPosition;\\n' +
    'varying vec3 vWorldNormal;\\n' +
    '#include <fog_pars_fragment>\\n' +
    'void main() {\\n' +
    '  vec3 normal = normalize(vWorldNormal);\\n' +
    '  vec3 viewDirection = normalize(cameraPosition - vWorldPosition);\\n' +
    '  float fresnel = pow(1.0 - max(dot(normal, viewDirection), 0.0), 3.0);\\n' +
    '  float broadWave = sin(vWorldPosition.x * 0.004 + vWorldPosition.z * 0.006 + uTime * 0.45);\\n' +
    '  float fineWave = sin(vWorldPosition.x * 0.022 - vWorldPosition.z * 0.019 + uTime * 1.5);\\n' +
    '  float shimmer = 0.5 + 0.5 * broadWave;\\n' +
    '  vec3 deepWater = vec3(0.012, 0.105, 0.145);\\n' +
    '  vec3 sunlitWater = vec3(0.035, 0.30, 0.33);\\n' +
    '  vec3 color = mix(deepWater, sunlitWater, 0.30 + shimmer * 0.28);\\n' +
    '  color += vec3(0.012, 0.045, 0.048) * fineWave;\\n' +
    '  float reflectedSun = pow(max(dot(reflect(-uSunDirection, normal), viewDirection), 0.0), 56.0);\\n' +
    '  float glimmer = smoothstep(0.88, 0.995, sin(vWorldPosition.x * 0.018 + vWorldPosition.z * 0.024 + uTime * 1.1));\\n' +
    '  color += vec3(0.48, 0.72, 0.69) * (reflectedSun * 0.44 + glimmer * 0.045);\\n' +
    '  color = mix(color, vec3(0.42, 0.76, 0.73), fresnel * 0.45);\\n' +
    '  gl_FragColor = vec4(color, 1.0);\\n' +
    '  #include <tonemapping_fragment>\\n' +
    '  #include <colorspace_fragment>\\n' +
    '  #include <fog_fragment>\\n' +
    '}';

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDirection: { value: new THREE.Vector3(-0.38, 0.84, 0.38).normalize() }
    },
    vertexShader,
    fragmentShader,
    side: THREE.DoubleSide,
    transparent: false,
    depthWrite: true,
    fog: true
  });
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(
      (bounds.maxX - bounds.minX) + 5000,
      (bounds.maxZ - bounds.minZ) + 5000,
      220,
      190
    ),
    material
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.set((bounds.minX + bounds.maxX) / 2, 0.02, (bounds.minZ + bounds.maxZ) / 2);
  sea.name = 'Animated Adriatic Sea — wave surface';
  sea.renderOrder = 0;
  scene.add(sea);

  return {
    mesh: sea,
    update: time => { material.uniforms.uTime.value = time; }
  };
}

export function addCoastlineEdges(THREE, scene, landRings, heightAt) {
  const coastMaterial = new THREE.LineBasicMaterial({
    color: 0xd5c49a,
    transparent: true,
    opacity: 0.90
  });
  const foamMaterial = new THREE.LineBasicMaterial({
    color: 0xa6e4df,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending
  });

  for (const ring of landRings) {
    const points = ring.map(p => new THREE.Vector3(p.x, heightAt(p.x, p.z) + 0.12, p.z));
    points.push(points[0]);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), coastMaterial);
    line.name = 'OpenStreetMap rocky coastline edge';
    scene.add(line);

    const foamPoints = ring.map(p => new THREE.Vector3(p.x, heightAt(p.x, p.z) + 0.16, p.z));
    foamPoints.push(foamPoints[0]);
    const foam = new THREE.Line(new THREE.BufferGeometry().setFromPoints(foamPoints), foamMaterial);
    foam.name = 'Adriatic shoreline foam highlight';
    scene.add(foam);
  }
}
