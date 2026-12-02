// ===================== Particle systems =====================
// A particle system is a lot of points that each move on their own.
// Every system here is an object with:
//   count     - how many particles
//   positions - x, y, z of every particle (one Float32Array, ready to copy into a buffer)
//   color     - the color of the points
//   size      - how wide one point is (in world units)
// No WebGL here: main.js copies `positions` into a buffer and draws it with gl.POINTS.

// ---------------------------------------------------------------- snow
const SNOW_AREA = 125;    // flakes fall over x and z from -125 to 125 (covers the houses)
const SNOW_TOP = 40;      // and start up to this high

function createSnow(count) {
  const snow = {
    count: count,
    positions: new Float32Array(count * 3),
    speeds: new Float32Array(count),       // each flake falls a bit differently
    color: [1.0, 1.0, 1.0],
    size: 0.15
  };
  for (let i = 0; i < count; i++) resetFlake(snow, i, true);
  return snow;
}

// put flake i somewhere random: anywhere in the air at the start, at the top after that
function resetFlake(snow, i, anyHeight) {
  snow.positions[i * 3] = (Math.random() * 2 - 1) * SNOW_AREA;
  snow.positions[i * 3 + 1] = anyHeight ? Math.random() * SNOW_TOP : SNOW_TOP + Math.random() * 5;
  snow.positions[i * 3 + 2] = (Math.random() * 2 - 1) * SNOW_AREA;
  snow.speeds[i] = 0.7 + Math.random() * 0.6;
}

// move every flake forward by dt seconds.
// roof = {x0, x1, z0, z1, roofTop}: a flake that falls onto it lands on the roof (it never gets inside)
// wind = [x, y, z] velocity of the wind (optional): the flakes are blown along with it
function updateSnow(snow, dt, time, roof, wind) {
  const p = snow.positions;
  const wx = wind ? wind[0] : 0, wz = wind ? wind[2] : 0;
  for (let i = 0; i < snow.count; i++) {
    p[i * 3 + 1] -= 2.5 * snow.speeds[i] * dt;              // fall slowly (snow is light)
    p[i * 3] += (Math.sin(time * 1.5 + i) * 0.4 + wx) * dt;     // drift side to side + wind
    p[i * 3 + 2] += (Math.cos(time * 1.2 + i) * 0.4 + wz) * dt;

    // blown past the edge of the snow area: come back in on the other side
    if (p[i * 3] > SNOW_AREA) p[i * 3] -= 2 * SNOW_AREA;
    if (p[i * 3] < -SNOW_AREA) p[i * 3] += 2 * SNOW_AREA;
    if (p[i * 3 + 2] > SNOW_AREA) p[i * 3 + 2] -= 2 * SNOW_AREA;
    if (p[i * 3 + 2] < -SNOW_AREA) p[i * 3 + 2] += 2 * SNOW_AREA;

    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
    const onRoof = roof && x > roof.x0 && x < roof.x1 && z > roof.z0 && z < roof.z1 && y < roof.roofTop;
    if (y < 0 || onRoof) resetFlake(snow, i, false);      // hit the ground or the roof: back to the top
  }
}
// ---------------------------------------------------------------- falling leaves (fall)
// Every aspen leaf that drops off a tree (see uLeaves in main.js) becomes one of these:
// it flutters down, gets blown along by the wind, lies on the ground for a while, then disappears.
// The particles are reused in a circle (the oldest one is taken when a new leaf falls).
const LEAF_LIE_SECONDS = 8;     // how long a leaf lies on the ground

function createFallingLeaves(count) {
  const leaves = {
    count: count,
    positions: new Float32Array(count * 3),
    drift: new Float32Array(count),       // how much the wind moves this leaf (0.5 .. 1)
    speeds: new Float32Array(count),      // how fast it falls
    ages: new Float32Array(count),        // seconds on the ground (-1 = still falling)
    next: 0,                              // the particle the next falling leaf will use
    color: [0.95, 0.72, 0.15],
    size: 0.2
  };
  for (let i = 0; i < count; i++) {
    leaves.positions[i * 3 + 1] = -100;   // not in use: hidden under the ground
    leaves.ages[i] = LEAF_LIE_SECONDS;
  }
  return leaves;
}

// a leaf lets go at (x, y, z)
function dropLeaf(leaves, x, y, z) {
  const i = leaves.next;
  leaves.next = (leaves.next + 1) % leaves.count;
  leaves.positions[i * 3] = x;
  leaves.positions[i * 3 + 1] = y;
  leaves.positions[i * 3 + 2] = z;
  leaves.drift[i] = 0.5 + Math.random() * 0.5;
  leaves.speeds[i] = 0.6 + Math.random() * 0.5;   // leaves are light: they fall slowly
  leaves.ages[i] = -1;
}

// wind = [x, y, z] velocity of the wind
function updateFallingLeaves(leaves, dt, time, wind) {
  const p = leaves.positions;
  for (let i = 0; i < leaves.count; i++) {
    if (leaves.ages[i] >= LEAF_LIE_SECONDS) continue;          // not in use
    if (leaves.ages[i] >= 0) {                                  // lying on the ground
      leaves.ages[i] += dt;
      if (leaves.ages[i] >= LEAF_LIE_SECONDS) p[i * 3 + 1] = -100;
      continue;
    }
    // falling: down slowly, carried by the wind, and fluttering side to side
    p[i * 3 + 1] -= leaves.speeds[i] * dt;
    p[i * 3]     += (wind[0] * leaves.drift[i] + Math.sin(time * 2.3 + i) * 0.6) * dt;
    p[i * 3 + 2] += (wind[2] * leaves.drift[i] + Math.cos(time * 1.9 + i) * 0.6) * dt;
    if (p[i * 3 + 1] <= 0.03) { p[i * 3 + 1] = 0.03; leaves.ages[i] = 0; }   // landed
  }
}