function createCube() {
  const positions = new Float32Array([
    -1, -1,  1,   1, -1,  1,   1,  1,  1,  -1,  1,  1,   // front
     1, -1, -1,  -1, -1, -1,  -1,  1, -1,   1,  1, -1,   // back
    -1,  1,  1,   1,  1,  1,   1,  1, -1,  -1,  1, -1,   // top
    -1, -1, -1,   1, -1, -1,   1, -1,  1,  -1, -1,  1,   // bottom
     1, -1,  1,   1, -1, -1,   1,  1, -1,   1,  1,  1,   // right
    -1, -1, -1,  -1, -1,  1,  -1,  1,  1,  -1,  1, -1    // left
  ]);
  const faceNormals = [[0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0]];
  const normals = new Float32Array(faceNormals.flatMap(n => [...n, ...n, ...n, ...n]));

  // Tangent; bitangent = cross(N, T)
  const faceTangents = [[1, 0, 0], [-1, 0, 0], [1, 0, 0], [1, 0, 0], [0, 0, -1], [0, 0, 1]];
  const tangents = new Float32Array(faceTangents.flatMap(t => [...t, ...t, ...t, ...t]));

  const texCoords = new Float32Array(faceNormals.flatMap(() => [0, 0, 1, 0, 1, 1, 0, 1]));

  const indices = new Uint16Array([
     0,  1,  2,   0,  2,  3,   // front
     4,  5,  6,   4,  6,  7,   // back
     8,  9, 10,   8, 10, 11,   // top
    12, 13, 14,  12, 14, 15,   // bottom
    16, 17, 18,  16, 18, 19,   // right
    20, 21, 22,  20, 22, 23    // left
  ]);
  return { positions, normals, tangents, texCoords, indices };
}

function createPlane(size) {
  const uRepeat = 10;
  const vRepeat = 10;
  const normals = new Float32Array([
    0, 1, 0,
    0, 1, 0,
    0, 1, 0,
    0, 1, 0
  ]);

  const tangents = new Float32Array([
    1, 0, 0,
    1, 0, 0,
    1, 0, 0,
    1, 0, 0
  ]);

  const texCoords = new Float32Array([
    0, 0,
    uRepeat, 0,
    uRepeat, vRepeat,
    0, vRepeat
  ]);
    // 4 corners of a 2x2 plane centered at (0, 0, 0) on the XZ floor
  const vertices = new Float32Array([
    -size, 0, -size,
     size, 0, -size,
     size, 0,  size,
    -size, 0,  size
  ]);

  const indices = new Uint16Array([
    0, 3, 2,
    0, 2, 1 
  ]);

 
  return {
    positions: vertices, normals, tangents, texCoords, indices
  };
}  
function createCylinder(segments = 64, uRepeat = 3) {
  const positions = [], normals = [], tangents = [], texCoords = [], indices = [];

  // Side: theta grows with u, so T points along the circle and B = cross(N, T) points up
  for (let i = 0; i <= segments; i++) {
    const u = i / segments, theta = 2 * Math.PI * u;
    const s = Math.sin(theta), c = Math.cos(theta);
    for (const y of [-1, 1]) {
      positions.push(s, y, c);
      normals.push(s, 0, c);
      tangents.push(c, 0, -s);
      texCoords.push(u * uRepeat, (y + 1) / 2);
    }
  }
  for (let i = 0; i < segments; i++) {
    const k = 2 * i;
    indices.push(k, k + 2, k + 3, k, k + 3, k + 1);
  }

  // Caps: planar mapping of x, z into the texture, T = +x on both
  for (const y of [1, -1]) {
    const center = positions.length / 3;
    positions.push(0, y, 0);
    normals.push(0, y, 0);
    tangents.push(1, 0, 0);
    texCoords.push(0.5, 0.5);
    for (let i = 0; i <= segments; i++) {
      const theta = 2 * Math.PI * i / segments;
      const s = Math.sin(theta), c = Math.cos(theta);
      positions.push(s, y, c);
      normals.push(0, y, 0);
      tangents.push(1, 0, 0);
      texCoords.push(0.5 + 0.5 * s, 0.5 - 0.5 * y * c);  // keeps cross(N, T) along +v
    }
    for (let i = 0; i < segments; i++) {
      const a = center + 1 + i, b = a + 1;
      if (y > 0) indices.push(center, a, b);
      else indices.push(center, b, a);
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    tangents: new Float32Array(tangents),
    texCoords: new Float32Array(texCoords),
    indices: new Uint16Array(indices)
  };
}
function createSphere(segment, radius) {
  const position = [];
  const normals = [];
  const tangents = [];
  const texCoords = [];
  const indices = [];

  const latitudeBands = segment;
  const longitudeBands = segment;

  for (let lat = 0; lat <= latitudeBands; lat++) {
    const theta = lat * Math.PI / latitudeBands;
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);

    for (let lon = 0; lon <= longitudeBands; lon++) {
      const phi = lon * 2 * Math.PI / longitudeBands;
      const sinPhi = Math.sin(phi);
      const cosPhi = Math.cos(phi);

      const x = cosPhi * sinTheta;
      const y = cosTheta;
      const z = sinPhi * sinTheta;

      position.push(radius * x, radius * y, radius * z);
      normals.push(x, y, z);

      // Tangent: direction of increasing U
      tangents.push(-sinPhi, 0, cosPhi);

      const u = lon / longitudeBands;
      const v = lat / latitudeBands;
      texCoords.push(u, v);
    }
  }

  for (let lat = 0; lat < latitudeBands; lat++) {
    for (let lon = 0; lon < longitudeBands; lon++) {
      const first = lat * (longitudeBands + 1) + lon;
      const second = first + longitudeBands + 1;

      indices.push(first, second, first + 1);
      indices.push(second, second + 1, first + 1);
    }
  }

  return {
    positions: new Float32Array(position),
    normals: new Float32Array(normals),
    tangents: new Float32Array(tangents),
    texCoords: new Float32Array(texCoords),
    indices: new Uint16Array(indices)
  };
}

function createOctagon() {
  const positions = [];
  const normals = [];
  const indices = [];
  const tangents = [];
  const texCoords = [];

  const ring = [
    [0, 1], [0.70710678, 0.70710678],
    [1, 0], [0.70710678, -0.70710678],
    [0, -1], [-0.70710678, -0.70710678],
    [-1, 0], [-0.70710678, 0.70710678]
  ];

  function addFace(vertices, normal, tangent, uvs) {
    const start = positions.length / 3;

    for (let i = 0; i < vertices.length; i++) {
      positions.push(...vertices[i]);
      normals.push(...normal);
      tangents.push(...tangent);
      texCoords.push(...uvs[i]);
    }

    for (let i = 1; i < vertices.length - 1; i++) {
      indices.push(start, start + i, start + i + 1);
    }
  }

  // Front face
  for (let i = 0; i < 8; i++) {
    const next = (i + 1) % 8;

    const vertices = [
      [0, 0, 0.5],
      [ring[next][0], ring[next][1], 0.5],
      [ring[i][0], ring[i][1], 0.5]
    ];

    addFace(
      vertices,
      [0, 0, 1],
      [1, 0, 0],
      vertices.map(v => [(v[0] + 1) / 2, (v[1] + 1) / 2])
    );
  }

  // Back face
  for (let i = 0; i < 8; i++) {
    const next = (i + 1) % 8;

    const vertices = [
      [0, 0, -0.5],
      [ring[i][0], ring[i][1], -0.5],
      [ring[next][0], ring[next][1], -0.5]
    ];

    addFace(
      vertices,
      [0, 0, -1],
      [-1, 0, 0],
      vertices.map(v => [(1 - v[0]) / 2, (v[1] + 1) / 2])
    );
  }

  // Eight side faces
  for (let i = 0; i < 8; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % 8];

    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const length = Math.hypot(ex, ey);

    // Outward-facing normal
    const nx = -ey / length;
    const ny = ex / length;

    const tx = ex / length;
    const ty = ey / length;

    const vertices = [
      [a[0], a[1], 0.5],
      [b[0], b[1], 0.5],
      [b[0], b[1], -0.5],
      [a[0], a[1], -0.5]
    ];

    addFace(
      vertices,
      [nx, ny, 0],
      [tx, ty, 0],
      [
        [0, 0],
        [length, 0],
        [length, 1],
        [0, 1]
      ]
    );
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    tangents: new Float32Array(tangents),
    texCoords: new Float32Array(texCoords),
    indices: new Uint16Array(indices)
  };
}
function createTorus(R, r, segMajor, segMinor) {
  //  vertex per (i, j) grid point → segMajor × segMinor vertices
  const positions = [];
  // Unit vector from tube center to surface point — needed for lighting
  const colors = [];
  // Each grid cell is a quad split into 2 triangles. The modulo wraps around so the ring closes seamlessly.
  const indices = [];
  const normals = [];
  const tangents = [];
  const texCoords = [];

  // i moves around the large/main circle of the torus.
  // j moves around the smaller tube of the torus.
  // Together, i and j create a 2D grid of points
  // that is wrapped into the shape of a torus.
  for (let i = 0; i < segMajor; i++) {
    for (let j = 0; j < segMinor; j++) {
       // u = angle around the large/main ring.
       // v = angle around the smaller tube.
       // Math.PI * 2 = 360-degree.
      const u = (i / segMajor) * Math.PI * 2;  
      const v = (j / segMinor) * Math.PI * 2; 
      
      // cu and su describe the position around the circle torus.
       // cv and sv describe the position around the radiouse.
      const cu = Math.cos(u), su = Math.sin(u);
      const cv = Math.cos(v), sv = Math.sin(v);

      // The torus equation:
      // x = (R + r*cos(v)) * cos(u)
      // y = r*sin(v)
      // z = (R + r*cos(v)) * sin(u)
      // Position
      positions.push(
        (R + r * cv) * cu,
        r * sv,
        (R + r * cv) * su
      );

      // Normal
      normals.push(
        cv * cu,
        sv,
        cv * su
      );

      // Tangent: direction of increasing U
      tangents.push(
        -su,
        0,
        cu
      );

      // Texture coordinates
      const texU = i / segMajor;
      const texV = j / segMinor;

      texCoords.push(texU, texV);

      // Normal points outward from tube center to surface
      // Tube center at ring distance R from origin:
      const wave1 = Math.sin(u * 5.0 + v * 3.0);
      const wave2 = Math.cos(u * 11.0 - v * 7.0) * 0.5;
      
      // Normalized heat intensity from 0.0 (charcoal) to 1.0 (white hot)
      let heat = 0.5 + 0.5 * ((wave1 + wave2) / 1.5);
      
      // Boost heat on the inner ring of the torus for a dense core
      heat = Math.min(1.0, heat * 1.15);

      // Color mapping curve:
      // Red rises fast (dominant warm base)
      const red = Math.min(1.0, heat * 1.8); 
      // Green rises exponentially (creates deep orange -> bright yellow)
      const green = Math.pow(heat, 2.8); 
      // Blue spikes only at peak temperatures (white-hot core)
      const blue = Math.pow(heat, 7.0); 

      colors.push(red, green, blue);
    }
  }

  // Indices: each quad becomes two very small triangles
  for (let i = 0; i < segMajor; i++) {
    for (let j = 0; j < segMinor; j++) {
      // a,b,c are the vertex that make the triangles
      const a = i * segMinor + j;
      const b = i * segMinor + (j + 1) % segMinor;
      const c = ((i + 1) % segMajor) * segMinor + j;
      // d is the diagonal vertex of the quad
      const d = ((i + 1) % segMajor) * segMinor + (j + 1) % segMinor;

      // 1st triangle
      indices.push(a, b, c);
      // 2nd triangle
      indices.push(b, d, c);
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    tangents: new Float32Array(tangents),
    texCoords: new Float32Array(texCoords),
    colors: new Float32Array(colors),
    indices: new Uint16Array(indices)
  };
}
function createDisk(radius = 15, segments = 64) {
    const positions = [0, 0, 0];
    const normals = [0, 1, 0];
    const tangents = [1, 0, 0];
    const texCoords = [0.5, 0.5];
    const indices = [];
    for (let i = 0; i <= segments; i++) {
        const angle = (i / segments) * Math.PI * 2;
        const x = Math.cos(angle);
        const z = Math.sin(angle);
        positions.push(x * radius, 0, z * radius);
        normals.push(0, 1, 0);
        tangents.push(1, 0, 0);
        texCoords.push((x + 1) / 2, (1 - z) / 2);
    }
    for (let i = 1; i <= segments; i++) {
        indices.push(0, i + 1, i);
    }
    return {
        positions: new Float32Array(positions),
        normals: new Float32Array(normals),
        tangents: new Float32Array(tangents),
        texCoords: new Float32Array(texCoords),
        indices: new Uint16Array(indices)
    };
}

function createPondRocks(width = 6, depth = 4, rockCount = 100) {

    const positions = [];
    const normals = [];
    const tangents = [];
    const texCoords = [];
    const indices = [];

    const rockSegments = 12;
    const rockRings = 6;

    const random = (min, max) =>
        min + Math.random() * (max - min);

    for (let rock = 0; rock < rockCount; rock++) {

        // Position around the pond
        const angle =
            (rock / rockCount) * Math.PI * 2 +
            random(-0.025, 0.025);

        const offset = random(0.2, 0.55);

        const centerX = (width + offset) * Math.cos(angle);
        const centerZ = (depth + offset) * Math.sin(angle);

        // Vary rock proportions
        const rx = random(0.35, 0.95);
        const ry = random(0.25, 0.25);
        const rz = random(0.35, 0.97);

        const rotation = random(0, Math.PI * 2);

        // Each rock gets its own shape
        const shapeSeed = random(0, 100);

        const baseIndex = positions.length / 3;
        const vertices = [];

        // Generate rock geometry
        for (let ring = 0; ring <= rockRings; ring++) {

            const v = ring / rockRings;
            const phi = v * Math.PI;

            for (let i = 0; i <= rockSegments; i++) {

                const u = i / rockSegments;
                const theta = u * Math.PI * 2;

                // Organic angular distortion
                const irregularity =
                    1.0
                    + 0.16 * Math.sin(theta * 3.0 + shapeSeed)
                    + 0.10 * Math.cos(theta * 5.0 + shapeSeed * 0.7)
                    + 0.07 * Math.sin(theta * 7.0 + shapeSeed * 1.3);

                // Make the bottom wider and flatter
                const verticalShape = Math.sin(phi);

                let x =
                    Math.cos(theta) *
                    rx *
                    irregularity *
                    verticalShape;

                let z =
                    Math.sin(theta) *
                    rz *
                    irregularity *
                    verticalShape;

                // Flatten the lower part of the rock
                let y = Math.cos(phi) * ry;

                // Give the top a rough, broken appearance
                const topVariation =
                    Math.sin(theta * 3.0 + shapeSeed) * 0.08 +
                    Math.cos(theta * 5.0 + shapeSeed) * 0.05;

                y += topVariation * verticalShape;

                // Slightly flatten the bottom
                if (y < -ry * 0.45) {
                    y = -ry * 0.45;
                }

                // Add small surface irregularities
                x += Math.sin(phi * 3.0 + shapeSeed) * 0.025;
                z += Math.cos(phi * 4.0 + shapeSeed) * 0.025;

                // Rotate rock
                const px =
                    centerX +
                    x * Math.cos(rotation) -
                    z * Math.sin(rotation);

                // Embed rocks slightly into the ground
                const py = y + ry * 0.35;

                const pz =
                    centerZ +
                    x * Math.sin(rotation) +
                    z * Math.cos(rotation);

                vertices.push([px, py, pz]);

                positions.push(px, py, pz);

                // Texture coordinates
                texCoords.push(
                    u * 4.0,
                    v * 3.0
                );
            }
        }

        // Triangle indices
        for (let ring = 0; ring < rockRings; ring++) {

            for (let i = 0; i < rockSegments; i++) {

                const a =
                    baseIndex +
                    ring * (rockSegments + 1) + i;

                const b = a + 1;
                const c = a + rockSegments + 1;
                const d = c + 1;

                indices.push(a, c, b);
                indices.push(b, c, d);
            }
        }

        // Calculate normals and tangents
        for (let ring = 0; ring <= rockRings; ring++) {

            for (let i = 0; i <= rockSegments; i++) {

                const left =
                    vertices[ring * (rockSegments + 1) +
                    Math.max(0, i - 1)];

                const right =
                    vertices[ring * (rockSegments + 1) +
                    Math.min(rockSegments, i + 1)];

                const upper =
                    vertices[Math.max(0, ring - 1) *
                    (rockSegments + 1) + i];

                const lower =
                    vertices[Math.min(rockRings, ring + 1) *
                    (rockSegments + 1) + i];

                const dx = [
                    right[0] - left[0],
                    right[1] - left[1],
                    right[2] - left[2]
                ];

                const dz = [
                    lower[0] - upper[0],
                    lower[1] - upper[1],
                    lower[2] - upper[2]
                ];

                let nx = dz[1] * dx[2] - dz[2] * dx[1];
                let ny = dz[2] * dx[0] - dz[0] * dx[2];
                let nz = dz[0] * dx[1] - dz[1] * dx[0];

                const len = Math.hypot(nx, ny, nz) || 1;

                normals.push(
                    nx / len,
                    ny / len,
                    nz / len
                );

                const tangentLen = Math.hypot(...dx) || 1;

                tangents.push(
                    dx[0] / tangentLen,
                    dx[1] / tangentLen,
                    dx[2] / tangentLen
                );
            }
        }
    }

    return {
        positions: new Float32Array(positions),
        normals: new Float32Array(normals),
        tangents: new Float32Array(tangents),
        texCoords: new Float32Array(texCoords),
        indices: new Uint16Array(indices)
    };
}
function createPond(segments = 128, width = 6, depth = 4) {
    const positions = [];
    const normals = [];
    const tangents = [];
    const texCoords = [];
    const indices = [];
    const rings = 12;
    // Generate concentric rings from the center to shoreline
    for (let ring = 0; ring <= rings; ring++) {
        const r = ring / rings;
        for (let i = 0; i <= segments; i++) {
            const angle = (i / segments) * Math.PI * 2;
            // Smooth, irregular shoreline
            // const irregularity =
            //     1.0 +
            //     0.10 * Math.sin(3.0 * angle) +
            //     0.06 * Math.cos(2.0 * angle) +
            //     0.035 * Math.sin(5.0 * angle) +
            //     0.025 * Math.cos(7.0 * angle);

            // const radius = r * irregularity;

            // const x = width * radius * Math.cos(angle);
            // const z = depth * radius * Math.sin(angle);
            const radius = r;
            const x = width * radius * Math.cos(angle);
            const z = depth * radius * Math.sin(angle);
            // Very subtle water surface movement
            const y = 0.025 * Math.sin(x * 1.2) * Math.cos(z * 1.4);
            positions.push(x, y, z);
            // Approximate upward-facing surface normal
            normals.push(0, 1, 0);
            tangents.push(1, 0, 0);
            // Texture coordinates
            texCoords.push(0.5 + x / (width * 2),0.5 - z / (depth * 2));
            if (ring > 0 && i > 0) {
                const current = ring * (segments + 1) + i;
                const previous = current - (segments + 1);
                indices.push(
                    previous - 1,
                    current - 1,
                    previous,

                    previous,
                    current - 1,
                    current
                );
            }
        }
    }
    return {
        positions: new Float32Array(positions),
        normals: new Float32Array(normals),
        tangents: new Float32Array(tangents),
        texCoords: new Float32Array(texCoords),
        indices: new Uint16Array(indices)
    };
}
function createMountain(width = 50, depth = 12, segments = 100) {

    const positions = [];
    const normals = [];
    const tangents = [];
    const texCoords = [];
    const indices = [];

    // Deterministic terrain noise
    function noise(x, z) {
        return (
            Math.sin(x * 0.35 + z * 0.2) *
            Math.cos(z * 0.45 - x * 0.15) * 0.5 +
            Math.sin(x * 0.8 + z * 0.6) * 0.25 +
            Math.cos(x * 1.4 - z * 0.8) * 0.15
        );
    }

    // Shape of the Sandia Mountains as seen from the UNM duck pond (looking north-east):
    //  - one long ridge (x runs north on the left -> south on the right)
    //  - the highest part is Sandia Crest on the left, the top is long and fairly flat
    //    (a limestone cap), and it slopes down to the right to Tijeras Canyon (a low notch),
    //    with the lower, rounder Manzanita mountains after it
    //  - the face toward the city (the front) is steep with rocky granite ribs,
    //    the back side is a gentle slope
    function smoothstep(a, b, v) {
        const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
        return t * t * (3 - 2 * t);
    }

    // height of the ridge top along x
    function ridgeLine(x) {
        // main block: rises quickly at the north end, ends at Tijeras Canyon (x ~ 75)
        const block = smoothstep(-150, -115, x) * (1 - smoothstep(55, 85, x));
        // the top: highest at the crest (x ~ -60), slowly lower toward the south
        const top = 13.5 - 0.022 * (x + 60) + 1.6 * Math.exp(-Math.pow((x + 60) / 18, 2))   // Sandia Crest
                  + 0.8 * Math.exp(-Math.pow((x + 95) / 12, 2))                                // North Sandia Peak
                  + 0.6 * Math.exp(-Math.pow((x - 30) / 14, 2));                               // South Sandia Peak
        const sandias = block * top;
        // Manzanitas: low and round, south of the canyon
        const manzanitas = 6.0 * smoothstep(85, 110, x) * (0.8 + 0.2 * Math.sin(x * 0.06));
        // low foothills north of the crest
        const north = 3.0 * (1 - smoothstep(-150, -120, x));
        return Math.max(sandias, manzanitas, north);
    }

    // cross section: 0 at the back (z = 0) and the front (z = depth), 1 at the ridge top.
    // the top sits close to the front, so the front (west) face is steep and the back is gentle.
    function crossSection(z) {
        const u = z / depth;
        const c = 0.62;
        if (u < c) return Math.sin(Math.PI / 2 * u / c);
        return Math.pow(Math.cos(Math.PI / 2 * (u - c) / (1 - c)), 1.3);
    }

    function getHeight(x, z) {
        const ridge = ridgeLine(x);
        const across = crossSection(z);
        let h = ridge * across;

        // flat-ish top: squash the last bit near the ridge line (the limestone cap)
        const cap = ridge * 0.93;
        if (h > cap) h = cap + (h - cap) * 0.35;

        // granite ribs and gullies running down the steep front face
        const u = z / depth;
        const front = smoothstep(0.55, 0.85, u) * (1 - smoothstep(0.92, 1.0, u));
        const ribs = (Math.abs(Math.sin(x * 0.45 + Math.sin(x * 0.13) * 2.0)) - 0.5) * 1.8;

        // a little rocky noise everywhere
        const rockyDetail = noise(x, z) * 1.2;

        return Math.max(0, h + (ribs * front + rockyDetail) * across * Math.min(ridge / 8, 1));
    }
    // Generate vertices
    for (let i = 0; i <= segments; i++) {
        for (let j = 0; j <= segments; j++) {
            const x = (j / segments - 0.5) * width;
            const z = (i / segments) * depth;
            const y = getHeight(x, z);
            positions.push(x, y, z);
            // Calculate consistent surface normals
            const e = 0.05;
            const dx = (getHeight(x + e, z) - getHeight(x - e, z)) / (2 * e);
            const dz = (getHeight(x, z + e) - getHeight(x, z - e)) / (2 * e);
            const length = Math.hypot(dx, 1, dz);
            normals.push(-dx / length,1 / length,  -dz / length);
            // Tangent
            const tangentLength = Math.hypot(1, dx);
            tangents.push(1 / tangentLength,dx / tangentLength,0);
            // Texture coordinates
            texCoords.push(
                j / segments * 6,
                i / segments * 3
            );
        }
    }

    // Generate triangles
    for (let i = 0; i < segments; i++) {

        for (let j = 0; j < segments; j++) {

            const a = i * (segments + 1) + j;
            const b = a + 1;
            const c = a + segments + 1;
            const d = c + 1;

            indices.push(a, c, b);
            indices.push(b, c, d);
        }
    }

    return {
        positions: new Float32Array(positions),
        normals: new Float32Array(normals),
        tangents: new Float32Array(tangents),
        texCoords: new Float32Array(texCoords),
        indices: new Uint16Array(indices)
    };
}

// Cone (for fir trees): base radius 1 at y = 0, tip at y = 1
function createCone(segments = 32, uRepeat = 2) {
  const positions = [], normals = [], tangents = [], texCoords = [], indices = [];

  // Side: one vertex at the base and one at the tip for every step around the circle
  for (let i = 0; i <= segments; i++) {
    const u = i / segments, theta = 2 * Math.PI * u;
    const s = Math.sin(theta), c = Math.cos(theta);
    // slope normal: radius 1, height 1, so it points 45 degrees up
    const n = [s / Math.SQRT2, 1 / Math.SQRT2, c / Math.SQRT2];

    positions.push(s, 0, c);          // base
    normals.push(n[0], n[1], n[2]);
    tangents.push(c, 0, -s);
    texCoords.push(u * uRepeat, 0);

    positions.push(0, 1, 0);          // tip
    normals.push(n[0], n[1], n[2]);
    tangents.push(c, 0, -s);
    texCoords.push(u * uRepeat, 1);
  }
  for (let i = 0; i < segments; i++) {
    const k = 2 * i;
    indices.push(k, k + 2, k + 3, k, k + 3, k + 1);
  }

  // Bottom cap (facing down)
  const center = positions.length / 3;
  positions.push(0, 0, 0);
  normals.push(0, -1, 0);
  tangents.push(1, 0, 0);
  texCoords.push(0.5, 0.5);
  for (let i = 0; i <= segments; i++) {
    const theta = 2 * Math.PI * i / segments;
    const s = Math.sin(theta), c = Math.cos(theta);
    positions.push(s, 0, c);
    normals.push(0, -1, 0);
    tangents.push(1, 0, 0);
    texCoords.push(0.5 + 0.5 * s, 0.5 + 0.5 * c);
  }
  for (let i = 0; i < segments; i++) {
    indices.push(center, center + 2 + i, center + 1 + i);
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    tangents: new Float32Array(tangents),
    texCoords: new Float32Array(texCoords),
    indices: new Uint16Array(indices)
  };
}

// Aspen crown: many small flat oval leaves scattered in an egg shape, all in ONE mesh
// (one draw call for the whole crown instead of one per leaf).
// Every vertex of a leaf gets the same random number in texCoord.x; the shader uses it to
// give each leaf its own shade of green (and, in the fall, its own time to turn yellow).
function createLeafCluster(leafCount, rx, ry, rz) {
  const positions = [], normals = [], tangents = [], texCoords = [], indices = [];
  const sides = 12;         // each leaf is a 12-sided oval

  for (let n = 0; n < leafCount; n++) {
    // a random point inside the egg, not too close to the middle (leaves grow on the outside)
    let x, y, z, d;
    do {
      x = Math.random() * 2 - 1;
      y = Math.random() * 2 - 1;
      z = Math.random() * 2 - 1;
      d = x * x + y * y + z * z;
    } while (d > 1 || d < 0.3);
    const cx = x * rx, cy = y * ry, cz = z * rz;

    // a random direction for the leaf to face
    let nx = Math.random() * 2 - 1, ny = Math.random() * 2 - 1, nz = Math.random() * 2 - 1;
    let len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    nx /= len; ny /= len; nz /= len;

    // two directions flat on the leaf: u (along the leaf) = normal x up, v = normal x u
    let ux = nz, uy = 0, uz = -nx;                // cross(normal, up)
    len = Math.sqrt(ux * ux + uz * uz);
    if (len < 0.01) { ux = 1; uz = 0; len = 1; }  // leaf facing straight up or down
    ux /= len; uz /= len;
    const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;

    const size = 0.8 + Math.random() * 0.4;
    const leafLength = 0.15 * size, leafWidth = 0.1 * size;
    const shade = Math.random();

    // fan of triangles: center, then the points around the oval
    const start = positions.length / 3;
    positions.push(cx, cy, cz);
    normals.push(nx, ny, nz);
    tangents.push(ux, uy, uz);
    texCoords.push(shade, 0.5);
    for (let i = 0; i <= sides; i++) {
      const t = 2 * Math.PI * i / sides;
      const a = Math.cos(t) * leafLength, b = Math.sin(t) * leafWidth;
      positions.push(cx + a * ux + b * vx, cy + a * uy + b * vy, cz + a * uz + b * vz);
      normals.push(nx, ny, nz);
      tangents.push(ux, uy, uz);
      texCoords.push(shade, 0.5);
      if (i > 0) indices.push(start, start + i, start + i + 1);
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    tangents: new Float32Array(tangents),
    texCoords: new Float32Array(texCoords),
    indices: new Uint16Array(indices)
  };
}
function createMountainFoothills(width = 300, depth = 70, segments = 200) {
    const positions = [];
    const normals = [];
    const tangents = [];
    const texCoords = [];
    const indices = [];
    function height(x, z) {
        // Mountain position in world coordinates
        const mountainZ = -170;
        // Distance from the mountain
        const distance = Math.abs(z + 15);

        // Smoothly fade toward the outer edges
        const t = Math.max(0, Math.min(1,
            1.0 - distance / (depth * 0.5)
        ));

        const blend = t * t * (3.0 - 2.0 * t);

        // Main gradual elevation
        const base = 3.5 * blend;

        // Natural rolling bumps
        const bumps = blend * (
            0.55 * Math.sin(x * 0.055 + z * 0.08) +
            0.35 * Math.cos(x * 0.09 - z * 0.12) +
            0.20 * Math.sin(x * 0.16 + z * 0.18)
        );

        // Slightly larger hills closer to the mountain
        const extraRise = 2.0 * blend * blend;

        return base + bumps + extraRise;
    }
    for (let iz = 0; iz <= segments; iz++) {
        for (let ix = 0; ix <= segments; ix++) {

            const x = (ix / segments - 0.5) * width;
            const z = (iz / segments - 0.5) * depth;

            const y = height(x, z);

            positions.push(x, y, z);

            const e = 0.1;
            const dx = (height(x + e, z) - height(x - e, z)) / (2 * e);
            const dz = (height(x, z + e) - height(x, z - e)) / (2 * e);

            const len = Math.hypot(dx, 1, dz);

            normals.push(-dx / len, 1 / len, -dz / len);
            tangents.push(1, dx, 0);
            texCoords.push(ix / segments * 20, iz / segments * 5);
        }
    }

    for (let iz = 0; iz < segments; iz++) {
        for (let ix = 0; ix < segments; ix++) {

            const i = iz * (segments + 1) + ix;
            const next = i + segments + 1;

            indices.push(
                i, next, i + 1,
                i + 1, next, next + 1
            );
        }
    }

    return {
        positions: new Float32Array(positions),
        normals: new Float32Array(normals),
        tangents: new Float32Array(tangents),
        texCoords: new Float32Array(texCoords),
        indices: new Uint16Array(indices)
    };
}

function terrainHeight(x, z) {
    // Flat area underneath the pond
    const pondRadius = 8;
    if (Math.sqrt(x * x + z * z) < pondRadius) {
        return 0;
    }
    // Natural rolling terrain
    let h =
        0.7 * Math.sin(x * 0.08) * Math.cos(z * 0.07) +
        0.5 * Math.sin(x * 0.16 + z * 0.1) +
        0.7 * Math.cos(z * 0.2);
    // Raise terrain gradually towards the mountains
    const mountainDistance = Math.abs(z + 60);
    const mountainBase = 1.0 * Math.exp(-(mountainDistance * mountainDistance) / 500);
    h += mountainBase;

    return h;
}
function createTerrain(size, resolution) {

    const positions = [];
    const normals = [];
    const tangents = [];
    const texCoords = [];
    const indices = [];
    const height = terrainHeight;

    const step = size / resolution;

    for (let z = 0; z <= resolution; z++) {
        for (let x = 0; x <= resolution; x++) {

            const px = -size / 2 + x * step;
            const pz = -size / 2 + z * step;

            const py = height(px, pz);

            positions.push(px, py, pz);

            // Calculate terrain normals
            const hL = height(px - 0.1, pz);
            const hR = height(px + 0.1, pz);
            const hD = height(px, pz - 0.1);
            const hU = height(px, pz + 0.1);

            const nx = hL - hR;
            const ny = 0.2;
            const nz = hD - hU;

            const length = Math.sqrt(
                nx * nx + ny * ny + nz * nz
            );

            normals.push(
                nx / length,
                ny / length,
                nz / length
            );

            tangents.push(1, 0, 0);

            texCoords.push(
                x / resolution * 10,
                z / resolution * 10
            );
        }
    }

    for (let z = 0; z < resolution; z++) {
        for (let x = 0; x < resolution; x++) {

            const i = z * (resolution + 1) + x;

            indices.push(
                i,
                i + resolution + 1,
                i + 1,

                i + 1,
                i + resolution + 1,
                i + resolution + 2
            );
        }
    }

    return {
        positions: new Float32Array(positions),
        normals: new Float32Array(normals),
        tangents: new Float32Array(tangents),
        texCoords: new Float32Array(texCoords),
        indices: new Uint16Array(indices)
    };
}
function createGround(size, pondRadius, segments, tiles){
    const y = 0;
    const n = Math.ceil(segments/4)*4;
    const positions = [];
    const normals = [];
    const tangents = [];
    const texCoords = [];
    const indices = [];
    
function addVertex(x, z) {

    // Default ground height
    let y = 0;

    // Distance from the mountain base
    const mountainDistance = Math.abs(z + 155);

    // Localized blending area
    const blend = Math.exp(
        -(mountainDistance * mountainDistance) / 500
    );

    // Gentle elevation near the mountain
    const mountainRise = 2.5 * blend;

    // Natural uneven foothills
    const bumps = blend * (
        0.35 * Math.sin(x * 0.12 + z * 0.10) +
        0.25 * Math.cos(x * 0.18 - z * 0.15) +
        0.15 * Math.sin(x * 0.30 + z * 0.20)
    );

    y += mountainRise + bumps;

    positions.push(x, y, z);

    // Calculate normals for the uneven ground
    const e = 0.1;

    function getHeight(px, pz) {
        const d = Math.abs(pz + 155);
        const f = Math.exp(-(d * d) / 500);

        return f * (
            2.5 +
            0.35 * Math.sin(px * 0.12 + pz * 0.10) +
            0.25 * Math.cos(px * 0.18 - pz * 0.15) +
            0.15 * Math.sin(px * 0.30 + pz * 0.20)
        );
    }

    const dx = (getHeight(x + e, z) - getHeight(x - e, z)) / (2 * e);
    const dz = (getHeight(x, z + e) - getHeight(x, z - e)) / (2 * e);

    const len = Math.hypot(dx, 1, dz);

    normals.push(-dx / len, 1 / len, -dz / len);

    tangents.push(1, dx, 0);

    texCoords.push(
        ((x + size) / (2 * size)) * tiles,
        ((z + size) / (2 * size)) * tiles
    );
}

    for(let i=0; i<n; i++){
        const a = Math.PI/4 + (i*2*Math.PI)/n;
        addVertex(pondRadius*Math.cos(a), pondRadius*Math.sin(a));
    }
    for(let i=0; i<n; i++){
        const a = Math.PI/4 + (i*2*Math.PI)/n;
        const c = Math.cos(a);
        const s = Math.sin(a);
        const m = Math.max(Math.abs(c), Math.abs(s));
        addVertex((size*c)/m, (size*s)/m);
    }
    for(let i=0; i<n; i++){
        const j = (i+1)%n;
        const innerI = i;
        const innerJ = j;
        const outerI = n + i;
        const outerJ = n + j;
        indices.push(innerI, outerJ, outerI);
        indices.push(innerI, innerJ, outerJ);
    }

    return {
        positions: new Float32Array(positions),
        normals: new Float32Array(normals),
        tangents: new Float32Array(tangents),
        texCoords: new Float32Array(texCoords),
        indices: new Uint16Array(indices)
    };
}

function createCircularPavement(innerRadius, outerRadius, segments, uvScale)
{
    const y = 0;
    const n = Math.ceil(segments/4)*4;

    const positions = [];
    const normals = [];
    const tangents = [];
    const texCoords = [];
    const indices = [];

    function addVertex(x, z)
    {
        positions.push(x, y, z);
        normals.push(0, 1, 0);
        tangents.push(1, 0, 0);
        texCoords.push(x*uvScale, z*uvScale);
    }

    for(let i=0; i<n; i++)
    {
        const a = Math.PI/4 + (i*2*Math.PI)/n;
        addVertex(innerRadius*Math.cos(a), innerRadius*Math.sin(a));
    }

    for(let i=0; i<n; i++)
    {
        const a = Math.PI/4 + (i*2*Math.PI)/n;
        addVertex(outerRadius*Math.cos(a), outerRadius*Math.sin(a));
    }

    for(let i=0; i<n; i++)
    {
        const j = (i+1)%n;
        const innerI = i;
        const innerJ = j;
        const outerI = n + i;
        const outerJ = n + j;
        indices.push(innerI, outerJ, outerI);
        indices.push(innerI, innerJ, outerJ);
    }

    return {
        positions: new Float32Array(positions),
        normals: new Float32Array(normals),
        tangents: new Float32Array(tangents),
        texCoords: new Float32Array(texCoords),
        indices: new Uint16Array(indices)
    };
}

function addBox(mesh, x0, y0, z0, x1, y1, z1, uvScale)
{
  const faces = [
    { n:[0, 1, 0], t:[1, 0, 0], uv:(x,y,z)=>[x, -z], c:[[x0,y1,z1], [x1,y1,z1], [x1,y1,z0], [x0,y1,z0]]},//top
    { n:[0, -1, 0], t:[1, 0, 0], uv:(x,y,z)=>[x, z], c:[[x0,y0,z0], [x1,y0,z0], [x1,y0,z1], [x0,y0,z1]]},//bottom
    { n:[0, 0, 1], t:[1, 0, 0], uv:(x,y,z)=>[x, y], c:[[x0,y0,z1], [x1,y0,z1], [x1,y1,z1], [x0,y1,z1]]},//front
    { n:[0, 0, -1], t:[-1, 0, 0], uv:(x,y,z)=>[-x, y], c:[[x1,y0,z0], [x0,y0,z0], [x0,y1,z0], [x1,y1,z0]]},//back
    { n:[1, 0, 0], t:[0, 0, -1], uv:(x,y,z)=>[-z, y], c:[[x1,y0,z1], [x1,y0,z0], [x1,y1,z0], [x1,y1,z1]]},//right
    { n:[-1, 0, 0], t:[0, 0, 1], uv:(x,y,z)=>[z, y], c:[[x0,y0,z0], [x0,y0,z1], [x0,y1,z1], [x0,y1,z0]]}//left
  ];

  for(const f of faces)
  {
    const base = mesh.positions.length/3;
    for(const [x,y,z] of f.c)
    {
      mesh.positions.push(x,y,z);
      mesh.normals.push(...f.n);
      mesh.tangents.push(...f.t);
      const [u,v] = f.uv(x,y,z);
      mesh.texCoords.push(u * uvScale, v * uvScale);
    }
    mesh.indices.push(base, base+1, base+2, base, base+2, base+3);
  }
}

function newMesh()
{
  return {  positions: [], normals: [], tangents: [], texCoords: [], indices: []  };
}

function finishMesh(mesh)
{
  return {
        positions: new Float32Array(mesh.positions),
        normals: new Float32Array(mesh.normals),
        tangents: new Float32Array(mesh.tangents),
        texCoords: new Float32Array(mesh.texCoords),
        indices: new Uint16Array(mesh.indices)
    };
}

function addWall(mesh, windows, alongX, a0, a1, c0, c1, y0, y1, count, winW, winH, sill, uvScale)
{
  function Box(a, b, ya, yb)
  {
    if(alongX)
      addBox(mesh, a, ya, c0, b, yb, c1, uvScale);
    else
      addBox(mesh, c0, ya, a, c1, yb, b, uvScale);
  }

  if(count == 0)
  {
    Box(a0, a1, y0, y1);
    return;
  }

  const pillar = ((a1-a0) - count * winW)/(count+1);
  if(pillar <= 0)
    throw new Error("Windows are too wide for this wall");

  Box(a0, a1, y0, y0+sill);
  Box(a0, a1, y0+sill+winH, y1);

  for(let i=0; i<=count; i++)
  {
    const start = a0 + i * (winW + pillar);
    Box(start, start+pillar, y0+sill, y0+sill+winH);
  }

  for(let i=0; i<count; i++)
  {
    const start = a0 + pillar + i * (winW + pillar);
    windows.push({alongX, a0: start, a1: start + winW, c0, c1, y0:y0+sill, y1: y0+sill+winH});
  }
}

function createWindowGlass(windows, thickness, grow)
{
  const mesh = newMesh();
  const h = thickness/2;
  for(const w of windows)
  {
    const mid = (w.c0+w.c1)/2;
    if(w.alongX)
      addBox(mesh, w.a0-grow, w.y0-grow, mid-h, w.a1+grow, w.y1+grow, mid+h, 1);
    else
      addBox(mesh, mid-h, w.y0-grow, w.a0-grow, mid+h, w.y1+grow, w.a1+grow, 1);
  }
  return finishMesh(mesh);
}

function createBuilding(o){
  const hw = o.width/2;
  const hd = o.depth/2;
  const wallBottom = o.floorT;
  const wallTop  = o.floorT + o.wallHeight;
  const roofTop = wallTop + o.roofT;

  const walls = newMesh(), floor = newMesh(), roof = newMesh();
  const chimney = newMesh(), flue = newMesh();
  const windows = [];
  const chimneyTops = [];

  //front and back
  addWall(walls, windows, true, -hw, hw, hd-o.wallT, hd, wallBottom, wallTop, 
    o.windowsFront, o.windowW, o.windowH, o.sillH, o.uvScale);
  addWall(walls, windows, true, -hw, hw, -hd, -hd+o.wallT, wallBottom, wallTop, 
    o.windowsBack, o.windowW, o.windowH, o.sillH, o.uvScale);

  //side
  addWall(walls, windows, false, -hd+o.wallT, hd-o.wallT, -hw, -hw+o.wallT, wallBottom, wallTop, 
    o.windowsLeft, o.windowW, o.windowH, o.sillH, o.uvScale);
  addWall(walls, windows, false, -hd+o.wallT, hd-o.wallT, hw-o.wallT, hw, wallBottom, wallTop, 
    o.windowsRight, o.windowW, o.windowH, o.sillH, o.uvScale);

  //floor
  addBox(floor, -hw, 0, -hd, hw, o.floorT, hd, o.uvScale);

  //roof
  addBox(roof, -hw-o.overhang, wallTop, -hd-o.overhang, hw+o.overhang, wallTop+o.roofT, hd+o.overhang, o.uvScale);

  //chimney
  for(const c of (o.chimneys || []))
  {
    const x0 = c.x - c.w/2, x1 = c.x + c.w/2;
    const z0 = c.z - c.d/2, z1 = c.z + c.d/2;
    const top = roofTop + c.h;

    addBox(chimney, x0, wallTop, z0, x1, top, z1, o.uvScale);
    addBox(chimney, x0-0.15, top, z0-0.15, x1+0.15, top+0.25, z1+0.15, o.uvScale);
    addBox(flue, x0+0.15, top+0.25, z0+0.15, x1-0.15, top+0.27, z1-0.15, 1);

    chimneyTops.push([c.x, top+0.27, c.z]);
  }

  return {walls:finishMesh(walls), floor:finishMesh(floor), roof:finishMesh(roof), chimney:finishMesh(chimney), flue: finishMesh(flue), chimneyTops, windows, width:o.width, depth:o.depth};
}

function createDuck(duckParts, location)
{
  const wing = s=> ({
    name: s>0? "wingL":"wingR",
    part: duckParts.wing,
    joint: [0.5*s, 0.12, 0.3],
    offset: [0.03*s, -0.02, -0.42],
    tilt: [90, 0, 0],
    scale: [0.07, 0.62, 0.28],
  });

  const leg = s=>({
    name: s>0? "legL":"legR",
    part: duckParts.leg,
    joint: [0.25*s, -0.33, -0.15],
    offset: [0.0, -0.12, 0.0],
    scale: [0.06, 0.12, 0.06],
    children: [{
      name: s>0? "shinL":"shinR",
      part: duckParts.leg,
      joint: [0.0, -0.22, 0.0],
      offset: [0.0, -0.10, 0.0],
      scale: [0.045, 0.10, 0.045],
      children:[{
        name: s>0? "footL":"footR",
        part: duckParts.foot,
        joint: [0.0, -0.19, 0.0],
        offset: [0.0, 0.0, 0.26],
        tilt: [-90, 0, 0],
        scale: [0.17, 0.26, 0.012],
      }],
    }],
  });

  const eye = s=> ({
    name: s>0? "eyeL":"eyeR",
    part: duckParts.eye,
    joint: [0.21*s, 0.075, 0.20],
    angles: [0, 75*s, 0],
    scale: [0.065, 0.065, 0.065],
  });

  return {
    position: location,
    heading: 0,
    scale: 0.6,
    body: {
      name: "body",
      part: duckParts.body,
      tilt: [90, 0, 0],
      scale: [0.55, 0.85, 0.45],
      children : [
        {
          name: "neck",
          part: duckParts.neck,
          joint: [0.0, 0.28, 0.62],
          angles: [25, 0.0, 0.0],
          offset: [0, 0.38, 0],
          scale: [0.17, 0.38, 0.17],
          children: [
            {
              name: "ring",
              part: duckParts.ring,
              joint: [0, 0.5, 0],
              scale: [0.19, 0.19, 0.19],
            },
            {
              name: "head",
              part: duckParts.head,
              joint: [0.0, 0.74, 0.0],
              angles: [-25, 0.0, 0.0],
              offset: [0, 0.1, 0.06],
              scale: [0.28, 0.27, 0.33],
              children: [
                {
                  name: "upperBill",
                  part: duckParts.bill,
                  joint: [0.0, -0.02, 0.27],
                  offset: [0, 0, 0.15],
                  scale: [0.14, 0.04, 0.24],
                },
                {
                  name: "lowerBill",
                  part: duckParts.bill,
                  joint: [0.0, -0.07, 0.27],
                  offset: [0, 0, 0.13],
                  scale: [0.11, 0.03, 0.20],
                },
                eye(1), eye(-1),
              ],
            },
          ],
        },
        {
          name: "tail",
          part: duckParts.tail,
          joint: [0, 0.1, -0.78],
          tilt: [-65, 0, 0],
          scale: [0.26, 0.45, 0.1],
        },
        wing(1), wing(-1), leg(1), leg(-1),
      ],
    },
  };
}

function createStars(count = 1500, radius = 130) {
    const positions = [];
    const sizes = [];
    const phases = [];

    for (let i = 0; i < count; i++) {

        const angle = Math.random() * Math.PI * 2;
        const y = Math.random();
        const horizontal = Math.sqrt(1 - y * y);
        const x = horizontal * Math.cos(angle);
        const z = horizontal * Math.sin(angle);

        positions.push(
            radius * x,
            radius * y,
            radius * z
        );

        sizes.push(2.0 + Math.random() * 5.0);

        phases.push(Math.random() * Math.PI * 2);
    }

    return {
        positions: new Float32Array(positions),
        sizes: new Float32Array(sizes),
        phases: new Float32Array(phases),
        count: count
    };
}

function rotationFromRows(s, u, b)
{
  return [s[0], u[0], b[0], 0,
          s[1], u[1], b[1], 0,
          s[2], u[2], b[2], 0,
          0, 0, 0, 1];
}

const FACE_ROTATIONS = [
  rotationFromRows([0,0,-1], [0, -1, 0], [-1, 0, 0]),
  rotationFromRows([0,0,1], [0, -1, 0], [1, 0, 0]),
  rotationFromRows([1,0,0], [0, 0, 1], [0, -1, 0]),
  rotationFromRows([1,0,0], [0, 0, -1], [0, 1, 0]),
  rotationFromRows([1,0,0], [0, -1, 0], [0, 0, -1]),
  rotationFromRows([-1,0,0], [0, -1, 0], [0, 0, 1]),
];

function cubeProjection(near, far)
{
  const a = -(far+near)/(far-near);
  const b = -2*far*near/(far-near);
  return [1,0,0,0, 0,1,0,0, 0,0,a,-1, 0,0,b,0];
}

const REFLECTION_PROJECTION = cubeProjection(0.1, 3000);
const IDENTITY = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];

const reflectionCenter = [ 0, 8, 0];

// A ring of hills all the way around the scene, so the edge of the flat ground is never seen.
// Seen from above it is a wide band between radius `inner` and `outer`:
//   it rises from the ground at `inner` to the hill tops around `peak`, then stays high to `outer`.
// The hill height changes around the circle (bumpy hills), and toward the west (+z side, see the
// compass in main.js) it flattens out into a long flat-topped mesa, like Albuquerque's West Mesa.
function createHillRing(inner, peak, outer, angleSegments, radiusSegments) {
    const positions = [], normals = [], tangents = [], texCoords = [], indices = [];

    function smooth(a, b, v) {
        const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
        return t * t * (3 - 2 * t);
    }

    function getHeight(x, z) {
        const r = Math.hypot(x, z);
        const a = Math.atan2(z, x);
        // how tall the hills are in this direction
        let top = 20 + 6 * Math.sin(3 * a + 0.5) + 4 * Math.sin(7 * a + 1.3) + 2 * Math.sin(13 * a);
        // west: a flat-topped mesa
        const west = Math.pow(Math.max(0, (-0.42 * x + 0.91 * z) / r), 3);
        top = top * (1 - west) + 15 * west;
        // across the ring: up from the ground, then a gentle back slope
        const across = smooth(inner, peak, r) * (1 - 0.25 * smooth(peak + 20, outer, r));
        // rocky bumps
        const bumps = Math.sin(x * 0.11 + z * 0.07) * Math.cos(z * 0.09 - x * 0.05) * 3 * (1 - 0.7 * west);
        return Math.max(0, (top + bumps) * across);
    }

    for (let i = 0; i <= radiusSegments; i++) {
        const r = inner + (outer - inner) * i / radiusSegments;
        for (let j = 0; j <= angleSegments; j++) {
            const a = 2 * Math.PI * j / angleSegments;
            const x = r * Math.cos(a), z = r * Math.sin(a);
            const y = getHeight(x, z);
            positions.push(x, y, z);
            // normal from the slope (same way as createMountain)
            const e = 0.1;
            const dx = (getHeight(x + e, z) - getHeight(x - e, z)) / (2 * e);
            const dz = (getHeight(x, z + e) - getHeight(x, z - e)) / (2 * e);
            const len = Math.hypot(dx, 1, dz);
            normals.push(-dx / len, 1 / len, -dz / len);
            tangents.push(-Math.sin(a), 0, Math.cos(a));       // around the circle
            texCoords.push(j / angleSegments * 60, i / radiusSegments * 4);
        }
    }
    for (let i = 0; i < radiusSegments; i++) {
        for (let j = 0; j < angleSegments; j++) {
            const a = i * (angleSegments + 1) + j, b = a + 1;
            const c = a + angleSegments + 1, d = c + 1;
            indices.push(a, b, c, b, d, c);
        }
    }
    return {
        positions: new Float32Array(positions),
        normals: new Float32Array(normals),
        tangents: new Float32Array(tangents),
        texCoords: new Float32Array(texCoords),
        indices: new Uint16Array(indices)
    };
}