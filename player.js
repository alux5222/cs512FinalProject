// ===================== Walking through the park (first person) =====================
// Press V (or the walk button) to walk around the park as a person.
//   - the camera is the person's eyes, 1.7 m above the ground
//   - W A S D / arrow keys walk, drag the mouse to look around, hold Shift to run
//   - look down and you see your shoes (with the Lobo logo)
//
// The shoes are a small HIERARCHY, like the trees:
//   person (position + which way they face) -> left / right foot (stepping) -> sole, upper, toe, laces, logo
//
// main.js passes in:
//   parts    - mesh + texture + color for each shoe part (see "Shoe parts" in main.js)
//   drawPart - draws one part with a model matrix

const EYE_HEIGHT = 1.7;      // meters
const WALK_SPEED = 3.0;      // meters per second
const RUN_SPEED = 7.0;       // with Shift
const STRIDE = 0.75;         // meters walked per step
const BODY_RADIUS = 0.35;    // how close the person can get to things
const FOOT_FORWARD = 0.25;   // the middle of the shoes is this far in front of the eyes

// How far you can look down. The camera sees 22.5 degrees below where it looks (half of the
// 45 degree field of view). We stop when the bottom edge of the screen reaches the middle of
// the shoes, so you only ever see the front half of each shoe and never where the legs would be.
const FIELD_OF_VIEW = Math.PI / 4;
const MAX_LOOK_DOWN = Math.atan2(EYE_HEIGHT, FOOT_FORWARD) - FIELD_OF_VIEW / 2;

function createWalker() {
  return {
    x: 0, z: 26,             // start south of the pond, looking at it
    yaw: 0,                  // turning left / right (radians)
    pitch: 0.15,             // looking up (negative) / down (positive)
    stepPhase: 0,            // goes up while walking: drives the feet and the head bob
    stepAmount: 0            // 0 = standing still ... 1 = walking (eases in and out)
  };
}

// which way the person faces, as world directions on the ground (y = 0).
// the camera turns the world by rotateY(yaw), so we undo that turn: the rows of the matrix.
function walkerForward(w) {
  const m = rotateY(w.yaw);
  return [-m[2], 0, -m[10]];
}
function walkerRight(w) {
  const m = rotateY(w.yaw);
  return [m[0], 0, m[8]];
}

// ---------------------------------------------------------------- collisions
// obstacles = { circles: [{x, z, r}], boxes: [{x0, x1, z0, z1}], limit }
// true if the person (a circle of BODY_RADIUS) at (x, z) would bump into something
function isBlocked(x, z, obstacles) {
  if (Math.abs(x) > obstacles.limit || Math.abs(z) > obstacles.limit) return true;   // edge of the park
  for (const c of obstacles.circles) {
    if (Math.hypot(x - c.x, z - c.z) < c.r + BODY_RADIUS) return true;
  }
  for (const b of obstacles.boxes) {
    if (x > b.x0 - BODY_RADIUS && x < b.x1 + BODY_RADIUS &&
        z > b.z0 - BODY_RADIUS && z < b.z1 + BODY_RADIUS) return true;
  }
  return false;
}

// keys = { forward, back, left, right, run } (true while held)
function updateWalker(w, keys, dt, obstacles) {
  // which way to go: forward/back along where we look, left/right sideways
  const f = walkerForward(w), r = walkerRight(w);
  let mx = 0, mz = 0;
  if (keys.forward) { mx += f[0]; mz += f[2]; }
  if (keys.back)    { mx -= f[0]; mz -= f[2]; }
  if (keys.right)   { mx += r[0]; mz += r[2]; }
  if (keys.left)    { mx -= r[0]; mz -= r[2]; }
  const len = Math.hypot(mx, mz);
  const moving = len > 0;

  let walked = 0;
  if (moving) {
    const speed = keys.run ? RUN_SPEED : WALK_SPEED;
    const dx = mx / len * speed * dt, dz = mz / len * speed * dt;
    // try x and z separately, so we slide along a wall instead of getting stuck on it
    if (!isBlocked(w.x + dx, w.z, obstacles)) { w.x += dx; walked += Math.abs(dx); }
    if (!isBlocked(w.x, w.z + dz, obstacles)) { w.z += dz; walked += Math.abs(dz); }
  }

  // one full step cycle (left + right foot) every 2 strides
  w.stepPhase += walked / STRIDE * Math.PI;
  // ease the stepping in and out, so the feet settle down when we stop
  const target = moving && walked > 0 ? 1 : 0;
  w.stepAmount += (target - w.stepAmount) * Math.min(1, dt * 8);
}

// the eye: 1.7 m up, bobbing a little with every step
function walkerEye(w) {
  const bob = 0.04 * Math.abs(Math.sin(w.stepPhase)) * w.stepAmount;
  return [w.x, EYE_HEIGHT + bob, w.z];
}

// ---------------------------------------------------------------- shoes
function drawShoes(w, parts, drawPart) {
  // level 0: the person, standing on the ground and turned the way they face.
  // the feet are a little in front of the eyes, so you can see them when you look down
  const body = multiply(translate(w.x, 0, w.z), rotateY(-w.yaw));

  for (let side = -1; side <= 1; side += 2) {           // -1 = left foot, +1 = right foot
    // level 1: the foot. while walking, it swings forward and back; it lifts while it swings forward
    const phase = w.stepPhase + (side > 0 ? Math.PI : 0);
    const swing = 0.15 * Math.sin(phase) * w.stepAmount;              // forward (-z) / back
    const lift = 0.06 * Math.max(0, Math.cos(phase)) * w.stepAmount;  // up while moving forward
    const tilt = 0.25 * Math.cos(phase) * w.stepAmount;               // toe up when the foot comes down
    const foot = multiply(body, multiply(translate(side * 0.12, lift, -FOOT_FORWARD - swing),
                                         multiply(rotateY(-side * 0.08), rotateX(-tilt * 0.5))));

    // level 2: the parts of the shoe, placed in the foot's frame (shoe is 0.29 long, toe toward -z)
    //   segment transforms (T * S) only shape each part
    drawPart(parts.sole,  multiply(foot, multiply(translate(0, 0.015, 0), scale(0.055, 0.015, 0.145))));
    drawPart(parts.upper, multiply(foot, multiply(translate(0, 0.06, 0.025), scale(0.05, 0.035, 0.11))));
    drawPart(parts.toe,   multiply(foot, multiply(translate(0, 0.04, -0.09), scale(0.05, 0.035, 0.06))));
    drawPart(parts.heel,  multiply(foot, multiply(translate(0, 0.075, 0.115), scale(0.045, 0.04, 0.03))));

    // laces: three thin white bars across the top
    for (let i = 0; i < 3; i++) {
      drawPart(parts.lace, multiply(foot, multiply(translate(0, 0.097, 0.0 + i * 0.035), scale(0.03, 0.004, 0.006))));
    }

    // the Lobo logo: on top of the shoe in front of the laces (you see it when you look down)
    // and on the outside of the shoe. The decal is a flat square facing up (+y), so for the
    // side we stand it up (rotateX: top of the logo points up) and turn it to face outward (rotateY)
    //   the logo picture is 0.81 times as wide as it is tall, so the square is scaled the same way
    drawPart(parts.logo, multiply(foot, multiply(translate(0, 0.0965, -0.045), scale(0.029, 1, 0.036))));
    drawPart(parts.logo, multiply(foot, multiply(translate(side * 0.0515, 0.06, 0.03),
                                                 multiply(rotateY(side * Math.PI / 2), multiply(rotateX(Math.PI / 2), scale(0.023, 1, 0.028))))));
  }
}

// a flat square (x and z from -1 to 1) facing up, with texture coordinates 0..1 across it.
// the top of the picture points toward -z (the toe of the shoe)
function createDecal() {
  return {
    positions: new Float32Array([-1, 0, 1,   1, 0, 1,   1, 0, -1,   -1, 0, -1]),
    normals:   new Float32Array([0, 1, 0,   0, 1, 0,   0, 1, 0,   0, 1, 0]),
    tangents:  new Float32Array([1, 0, 0,   1, 0, 0,   1, 0, 0,   1, 0, 0]),
    texCoords: new Float32Array([0, 0,   1, 0,   1, 1,   0, 1]),
    indices:   new Uint16Array([0, 1, 2,   0, 2, 3])
  };
}
