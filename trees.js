// ===================== Trees and street lights =====================
// Every tree is a HIERARCHY: each part is placed relative to the part it grows from.
//   Aspen: lower trunk -> upper trunk -> branches + a crown of hundreds of small leaves
//   Fir:   trunk -> bottom cone -> middle cone -> top cone
//   Lamp:  pole -> cap -> glowing bulb
//
// main.js passes in:
//   parts    - mesh + texture + color for each part (see "Tree parts" in main.js)
//   drawPart - draws one part with a model matrix

// ---------------------------------------------------------------- layout
// The ground is flat (y = 0) with a round hole of radius 15 in the middle for the pond
// (createGround(50, 15, ...) in main.js).
const POND_RADIUS = 15;

// Same places as the duck pond picture. That layout was made around a 14 x 9 pond,
// so the positions are stretched to sit in the same spots around a pond of radius 15.
const LAYOUT_SCALE_X = POND_RADIUS / 14;
const LAYOUT_SCALE_Z = POND_RADIUS / 9;
const TREE_SCALE = 1.3;
const ASPEN_SCALE = 1.3;   // aspens only: 1.3 = 30% taller and wider than before
const LAMP_SCALE = 1.6;    // street lamps (they used TREE_SCALE = 1.3 before)

// [x, z, size] in the duck pond layout
const ASPEN_SPOTS = [
  [-26, -7, 1.3], [-19, -18, 1.2], [-29, 5, 1.15], [-6, -21, 1.1],
  [-34, -18, 1.0], [-12, -26, 1.1], [2, -24, 0.9], [10, -27, 1.0], [24, -22, 1.1], [34, -14, 1.0],
  [30, 0, 0.9], [-40, -4, 0.9], [-30, -30, 0.8], [18, -32, 0.8], [40, -28, 0.9], [-22, -34, 0.9],
  [44, -2, 1.0], [-46, -16, 1.0]
];
const FIR_SPOTS = [[26, 11, 1.3], [33, -6, 1.0], [37, 7, 1.1], [-38, 12, 1.0], [-44, -30, 1.2], [46, -20, 1.1]];

// Street lights stand around the pond at these angles
const LAMP_ANGLES = [0.65, 2.1, 3.1, 4.1, 5.05, 5.95];
const LAMP_RADIUS = POND_RADIUS * 1.92;

function createForest() {
  const trees = [];

  function add(type, spots) {
    for (let i = 0; i < spots.length; i++) {
      let x = spots[i][0] * LAYOUT_SCALE_X;
      let z = spots[i][1] * LAYOUT_SCALE_Z;
      if (z < -36) z = -36;      // stay in front of the mountains (they start at z = -38)
      if (x > 46) x = 46;        // stay on the ground (it ends at x = -50 and 50)
      if (x < -46) x = -46;
      trees.push({ type: type, x: x, y: 0, z: z, size: spots[i][2] * TREE_SCALE * (type === "aspen" ? ASPEN_SCALE : 1),
                   crown: i % 3 });   
    }
  }
  add("aspen", ASPEN_SPOTS);
  add("fir", FIR_SPOTS);
  return trees;
}

function createLamps() {
  const lamps = [];
  for (let i = 0; i < LAMP_ANGLES.length; i++) {
    lamps.push({ x: LAMP_RADIUS * Math.cos(LAMP_ANGLES[i]), y: 0, z: LAMP_RADIUS * Math.sin(LAMP_ANGLES[i]) });
  }
  return lamps;
}

// wind = { strength, angle, time } from main.js (leave it out and the trees stand still)
function drawForest(trees, parts, drawPart, wind) {
  for (let i = 0; i < trees.length; i++) {
    if (trees[i].type === "aspen") drawAspen(trees[i], parts, drawPart, wind);
    else drawFir(trees[i], parts, drawPart, wind);
  }
}

// ---------------------------------------------------------------- wind
// The wind bends every JOINT of a tree a little. Because each part is drawn in its parent's
// frame, a bend at a lower joint carries everything above it along (forward kinematics):
//   M_world(child) = M_world(parent) * M_local(child)
// so the top of the tree moves the most, like a real tree.

// rotation that leans +y toward the wind direction by `amount` radians
function windBend(wind, amount) {
  return multiply(rotateY(wind.angle), multiply(rotateZ(-amount), rotateY(-wind.angle)));
}

// how far one joint bends right now: a steady lean + a sway that comes and goes in gusts.
// lag delays the sway for parts higher up, so the motion travels up the tree.
function jointAngle(wind, tree, lean, sway, speed, lag) {
  if (!wind || wind.strength <= 0) return 0;
  const phase = tree.x * 0.37 + tree.z * 0.23;                 // every tree moves a bit differently
  const gust = 0.5 + 0.5 * Math.sin(wind.time * 0.5 + phase * 0.3);   // gusts come and go
  return wind.strength * (lean + sway * gust * Math.sin(wind.time * speed + phase - lag));
}

function drawLamps(lamps, parts, drawPart) {
  for (let i = 0; i < lamps.length; i++) drawLamp(lamps[i], parts, drawPart);
}

// ---------------------------------------------------------------- aspen
function drawAspen(tree, parts, drawPart, wind) {
  const base = multiply(translate(tree.x, tree.y, tree.z), scale(tree.size, tree.size, tree.size));
  const still = !wind || wind.strength <= 0;

  // joint 0 (ground): the whole tree leans a little in the wind
  //   coordinate transform for the lower trunk = T(base) * R(joint 0)
  const lower = still ? base : multiply(base, windBend(wind, jointAngle(wind, tree, 0.06, 0.07, 1.8, 0)));

  // level 0: lower trunk, y = 0 to 3.6 (the cylinder goes from -1 to 1, so scale and lift it)
  //   segment transform (only for drawing this part, not passed to the children) = T * S
  drawPart(parts.aspenTrunk, multiply(lower, multiply(translate(0, 1.8, 0), scale(0.16, 1.8, 0.16))));

  // joint 1 (top of the lower trunk): the thinner upper trunk bends more, a moment later
  //   coordinate transform = M(lower) * T(0, 3.6, 0) * R(joint 1)
  let upper = multiply(lower, translate(0, 3.6, 0));
  if (!still) upper = multiply(upper, windBend(wind, jointAngle(wind, tree, 0.10, 0.12, 1.8, 0.5)));

  // level 1: upper trunk, thinner, y = 3.6 to 6.2
  drawPart(parts.aspenTrunk, multiply(upper, multiply(translate(0, 1.3, 0), scale(0.1, 1.3, 0.1))));

  // branches: thin sticks going up and out, turning around the trunk as they go up.
  // each branch has its own joint where it meets the trunk and flutters faster than the trunk.
  for (let i = 0; i < 11; i++) {
    const height = 1.7 + i * 0.38;                               // where on the trunk
    const frame = height < 3.6 ? lower : upper;                  // attach to the lower or upper trunk
    const y = height < 3.6 ? height : height - 3.6;
    let joint = translate(0, y, 0);
    if (!still) joint = multiply(joint, windBend(wind, jointAngle(wind, tree, 0.10, 0.30, 3.5, 1.0 + i * 0.7)));
    const branch = multiply(frame, multiply(joint,
      multiply(rotateY(i * 2.4), rotateZ(0.6 + 0.15 * Math.sin(i * 3.1)))));   // lean 35-45 degrees out
    const length = 0.5 + 0.15 * Math.sin(i * 1.3);
    drawPart(parts.aspenBranch, multiply(branch, multiply(translate(0, length, 0), scale(0.035, length, 0.035))));
  }

  // level 2: the crown of leaves, centered on the upper trunk.
  // joint 2: the crown rides on the upper trunk and adds its own small, quick shake
  let crown = multiply(upper, translate(0, 0.4, 0));
  if (!still) crown = multiply(crown, windBend(wind, jointAngle(wind, tree, 0.05, 0.10, 2.8, 0.9)));
  drawPart(parts.aspenCrowns[tree.crown], crown);
}

// ---------------------------------------------------------------- fir
function drawFir(tree, parts, drawPart, wind) {
  const base = multiply(translate(tree.x, tree.y, tree.z), scale(tree.size, tree.size, tree.size));
  const still = !wind || wind.strength <= 0;

  // a fir is stiff: a small bend at every joint, but it adds up toward the top
  function bend(frame, lean, sway, lag) {
    return still ? frame : multiply(frame, windBend(wind, jointAngle(wind, tree, lean, sway, 1.5, lag)));
  }

  // joint 0 (ground) and trunk: y = 0 to 1.8
  const trunk = bend(base, 0.03, 0.03, 0);
  drawPart(parts.firTrunk, multiply(trunk, multiply(translate(0, 0.9, 0), scale(0.25, 0.9, 0.25))));

  // level 1-3: three cones, each sitting on the one below (the cone goes from y = 0 to 1)
  // each cone has a joint where it sits on the one below
  let tier = bend(multiply(trunk, translate(0, 0.9, 0)), 0.03, 0.04, 0.3);
  drawPart(parts.firNeedles, multiply(tier, scale(2.0, 2.8, 2.0)));
  tier = bend(multiply(tier, translate(0, 1.6, 0)), 0.05, 0.06, 0.6);
  drawPart(parts.firNeedles, multiply(tier, scale(1.6, 2.4, 1.6)));
  tier = bend(multiply(tier, translate(0, 1.5, 0)), 0.07, 0.09, 0.9);
  drawPart(parts.firNeedles, multiply(tier, scale(1.1, 2.0, 1.1)));
}

// ---------------------------------------------------------------- street light
function drawLamp(lamp, parts, drawPart) {
  const base = multiply(translate(lamp.x, lamp.y, lamp.z), scale(LAMP_SCALE, LAMP_SCALE, LAMP_SCALE));
  drawPart(parts.lampPole, multiply(base, multiply(translate(0, 1.6, 0), scale(0.07, 1.6, 0.07))));   // pole
  drawPart(parts.lampPole, multiply(base, multiply(translate(0, 3.25, 0), scale(0.18, 0.05, 0.18)))); // cap
  drawPart(parts.lampGlow, multiply(base, multiply(translate(0, 3.45, 0), scale(0.2, 0.2, 0.2))));     // bulb
}

// ---------------------------------------------------------------- spring flowers
// Small white daisy-like flowers (like the spring button icon) scattered on the grass.
// In spring they grow one by one, at random: each one has its own moment (start) when it starts.
// Each flower is a little hierarchy too:
//   ground -> stem -> two leaves on the stem
//                  -> flower head -> yellow center + 6 white petals around it
function createDandelions(count, trees) {
  const flowers = [];
  while (flowers.length < count) {
    const angle = Math.random() * Math.PI * 2;
    const r = 25 + Math.random() * 40;                  // on the grass, around the paved ring
    const x = r * Math.cos(angle), z = r * Math.sin(angle);
    if (Math.abs(x) > 65 || z < -54 || z > 64) continue; // stay in the park (not in the houses or mountains)
    let nearTree = false;
    for (const t of trees) if (Math.hypot(x - t.x, z - t.z) < 1.5) nearTree = true;
    if (nearTree) continue;
    flowers.push({ x: x, z: z, size: 0.8 + Math.random() * 0.5,
                   start: Math.random() * 0.75,         // when it starts to grow (0 .. 0.75 of spring)
                   turn: Math.random() * Math.PI * 2 });
  }
  return flowers;
}

function smoothStep(a, b, v) {
  const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}

const PETALS = 6;

// bloom: 0 = no flowers ... 1 = every flower fully grown
function drawDandelions(flowers, parts, drawPart, bloom, wind) {
  if (bloom <= 0) return;
  for (const f of flowers) {
    const grow = smoothStep(f.start, f.start + 0.2, bloom);         // the stem grows up first...
    if (grow <= 0) continue;
    const open = smoothStep(f.start + 0.12, f.start + 0.25, bloom); // ...then the petals open

    // level 0: the plant on the ground, swaying in the wind (same joint bend as the trees)
    let base = multiply(translate(f.x, 0, f.z), multiply(rotateY(f.turn), scale(f.size, f.size, f.size)));
    if (wind && wind.strength > 0) base = multiply(base, windBend(wind, jointAngle(wind, f, 0.15, 0.2, 3.0, 0)));

    // level 1: the stem, 0.4 m tall when fully grown (a bit big, so you can see them from afar)
    const height = 0.4 * grow;
    drawPart(parts.stem, multiply(base, multiply(translate(0, height / 2, 0), scale(0.012, height / 2, 0.012))));

    // level 2a: two leaves on the stem, one on each side, pointing up and out (like the icon)
    for (let side = -1; side <= 1; side += 2) {
      const joint = multiply(base, multiply(translate(0, height * 0.3, 0), rotateZ(-side * 0.9)));
      drawPart(parts.leaf, multiply(joint, multiply(translate(0, 0.07 * grow, 0), scale(0.035 * grow, 0.07 * grow, 0.012))));
    }

    // level 2b: the flower head on top of the stem, facing up and a little to the side
    if (open > 0) {
      const head = multiply(base, multiply(translate(0, height, 0), rotateX(0.35)));
      // yellow center
      drawPart(parts.head, multiply(head, scale(0.035, 0.02, 0.035)));
      // level 3: white petals around the center; each one is placed in the head's frame
      for (let i = 0; i < PETALS; i++) {
        const petal = multiply(head, multiply(rotateY(i * 2 * Math.PI / PETALS),
                                              multiply(translate(0.065 * open, 0, 0), rotateZ(0.15))));
        drawPart(parts.petal, multiply(petal, scale(0.045 * open, 0.008, 0.028 * open)));
      }
    }
  }
}