// ===================== Particle systems =====================
// A particle system is a lot of points that each move on their own.
// Every system here is an object with:
//   count     - how many particles
//   positions - x, y, z of every particle (one Float32Array, ready to copy into a buffer)
//   color     - the color of the points
//   size      - how wide one point is (in world units)
// No WebGL here: main.js copies `positions` into a buffer and draws it with gl.POINTS.

// ---------------------------------------------------------------- snow
const SNOW_AREA = 95;     // flakes fall over x and z from -95 to 95 (covers the house)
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