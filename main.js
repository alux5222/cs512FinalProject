// WebGL setup
const canvas = document.getElementById("glcanvas");
const gl = canvas.getContext("webgl2");

function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
}
const ATTRIBUTES = { aPosition: 0, aNormal: 1, aTexCoord: 2, aTangent: 3 };
function createProgram(vsSource, fsSource) {
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSource));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSource));
    for (const name in ATTRIBUTES) gl.bindAttribLocation(prog, ATTRIBUTES[name], name);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    return prog;
}
const program = createProgram(VERTEX_SHADER, FRAGMENT_SHADER);
const starProgram = createProgram(STAR_VERTEX_SHADER, STAR_FRAGMENT_SHADER);
const shadowProgram = createProgram(SHADOW_VERTEX_SHADER, SHADOW_FRAGMENT_SHADER);
const skyProgram = createProgram(SKY_VERTEX_SHADER, SKY_FRAGMENT_SHADER);
const duckEyeProgram = createProgram(DUCK_EYE_VERTEX_SHADER, DUCK_EYE_FRAGMENT_SHADER);
const glassProgram = createProgram(GLASS_VERTEX_SHADER, GLASS_FRAGMENT_SHADER);
const smokeProgram = createProgram(SMOKE_VERTEX_SHADER, SMOKE_FRAGMENT_SHADER);
const particleProgram = createProgram(PARTICLE_VERTEX_SHADER, PARTICLE_FRAGMENT_SHADER);
const particleUniforms = {
    uModelView: gl.getUniformLocation(particleProgram, "uModelView"),
    uProjection: gl.getUniformLocation(particleProgram, "uProjection"),
    uPointSize: gl.getUniformLocation(particleProgram, "uPointSize"),
    uColor: gl.getUniformLocation(particleProgram, "uColor"),
    uBrightness: gl.getUniformLocation(particleProgram, "uBrightness")
};

gl.useProgram(program);
const uModelView = gl.getUniformLocation(program, "uModelView");
const uProjection = gl.getUniformLocation(program, "uProjection");
const uLightDir = gl.getUniformLocation(program, "uLightDir");
const uMapping = gl.getUniformLocation(program, "uMapping");
const uLightIntensity = gl.getUniformLocation(program, "uLightIntensity");
const uLightColor = gl.getUniformLocation(program, "uLightColor");
const uColor = gl.getUniformLocation(program, "uColor");
const uSpecular = gl.getUniformLocation(program, "uSpecular");
const uLampPos = gl.getUniformLocation(program, "uLampPos");
const uLampColor = gl.getUniformLocation(program, "uLampColor");
const uLampStrength = gl.getUniformLocation(program, "uLampStrength");
const uTime = gl.getUniformLocation(program, "uTime");
const uWaterColor = gl.getUniformLocation(program, "uWaterColor");
const starUniforms = { uModelView: gl.getUniformLocation(starProgram, "uModelView"), uProjection: gl.getUniformLocation(starProgram, "uProjection"), uTime: gl.getUniformLocation(starProgram, "uTime"), uVisibility: gl.getUniformLocation(starProgram, "uVisibility") };
const shadowUniforms = { uLightSpaceMatrix: gl.getUniformLocation(shadowProgram, "uLightSpaceMatrix"), uModel: gl.getUniformLocation(shadowProgram, "uModel") };
const uSnow = gl.getUniformLocation(program, "uSnow");
const uUpDir = gl.getUniformLocation(program, "uUpDir");
const uLeaves = gl.getUniformLocation(program, "uLeaves");
const uAutumn = gl.getUniformLocation(program, "uAutumn");
const uShelter = gl.getUniformLocation(program, "uShelter");
const uShelterY = gl.getUniformLocation(program, "uShelterY");
const uIce = gl.getUniformLocation(program, "uIce");
const uFountain = gl.getUniformLocation(program, "uFountain");

const uModel = gl.getUniformLocation(program, "uModel");
const uLightSpaceMatrix = gl.getUniformLocation(program, "uLightSpaceMatrix");
const uShadowMap = gl.getUniformLocation(program, "uShadowMap");
const uShadowStrength = gl.getUniformLocation(program, "uShadowStrength");

// const starUniforms = {
//   uModelView: gl.getUniformLocation(starProgram, "uModelView"),
//   uProjection: gl.getUniformLocation(starProgram, "uProjection"),
//   uTime: gl.getUniformLocation(starProgram, "uTime"),
//   uVisibility: gl.getUniformLocation(starProgram, "uVisibility")
// };

// const shadowUniforms = {
//   uLightSpaceMatrix: gl.getUniformLocation(shadowProgram, "uLightSpaceMatrix"),
//   uModel: gl.getUniformLocation(shadowProgram, "uModel")
// };

const skyUniforms = {
    uModelView: gl.getUniformLocation(skyProgram, "uModelView"),
    uProjection: gl.getUniformLocation(skyProgram, "uProjection"),
    uDaylight: gl.getUniformLocation(skyProgram, "uDaylight"),
    uSunDirection: gl.getUniformLocation(skyProgram, "uSunDirection"),

    // Cloud uniforms
    uTime: gl.getUniformLocation(skyProgram, "uTime"),
    uCloudCoverage: gl.getUniformLocation(skyProgram, "uCloudCoverage"),
    uCloudSpeed: gl.getUniformLocation(skyProgram, "uCloudSpeed"),
    uCloudDirection: gl.getUniformLocation(skyProgram, "uCloudDirection"),
    uWindDirection: gl.getUniformLocation(skyProgram, "uWindDirection"),

    // Winter uniform
    uWinter: gl.getUniformLocation(skyProgram, "uWinter")
};

const duckEyeUniforms = {
    uModelView: gl.getUniformLocation(duckEyeProgram, "uModelView"),
    uProjection: gl.getUniformLocation(duckEyeProgram, "uProjection"),
    uCameraTurn: gl.getUniformLocation(duckEyeProgram, "uCameraTurn"),
    uEnvMap: gl.getUniformLocation(duckEyeProgram, "uEnvMap"),
    uDaylight: gl.getUniformLocation(duckEyeProgram, "uDaylight"),
    uLightDir: gl.getUniformLocation(duckEyeProgram, "uLightDir"),
    uLightStrength: gl.getUniformLocation(duckEyeProgram, "uLightStrength"),
    uLightColor: gl.getUniformLocation(duckEyeProgram, "uLightColor"),
};

const glassUniforms = {
    uModelView: gl.getUniformLocation(glassProgram, "uModelView"),
    uProjection: gl.getUniformLocation(glassProgram, "uProjection"),
    uCameraTurn: gl.getUniformLocation(glassProgram, "uCameraTurn"),
    uEnvMap: gl.getUniformLocation(glassProgram, "uEnvMap"),
    uDaylight: gl.getUniformLocation(glassProgram, "uDaylight"),
};

const smokeUniforms = {
    uView: gl.getUniformLocation(smokeProgram, "uView"),
    uProjection: gl.getUniformLocation(smokeProgram, "uProjection"),
    uLightColor: gl.getUniformLocation(smokeProgram, "uLightColor"),
    uLightStrength: gl.getUniformLocation(smokeProgram, "uLightStrength"),
};
gl.uniform1i(gl.getUniformLocation(program, "uTexture"), 0);
gl.uniform1f(uLightIntensity, 1.0);
gl.uniform1f(uSpecular, 1.0);
const fountainProgram = createProgram(FOUNTAIN_VERTEX_SHADER, FOUNTAIN_FRAGMENT_SHADER);
const fountainStreamProgram = createProgram(
    FOUNTAIN_STREAM_VERTEX_SHADER,
    FOUNTAIN_STREAM_FRAGMENT_SHADER
);
const fountainStreamUniforms = {
    uModelView: gl.getUniformLocation(fountainStreamProgram, "uModelView"),
    uProjection: gl.getUniformLocation(fountainStreamProgram, "uProjection"),
    uTime: gl.getUniformLocation(fountainStreamProgram, "uTime"),
    uStrength: gl.getUniformLocation(fountainStreamProgram, "uStrength")
};
const fountainUniforms = {
    uModelView: gl.getUniformLocation(fountainProgram, "uModelView"),
    uProjection: gl.getUniformLocation(fountainProgram, "uProjection"),
    uTime: gl.getUniformLocation(fountainProgram, "uTime"),
    uStrength: gl.getUniformLocation(fountainProgram, "uStrength")
};
function createFountainParticles(count = 300) {
    const particles = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        particles[i] = i;
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, particles, gl.STATIC_DRAW);
    const location = gl.getAttribLocation(fountainProgram, "aParticleID");
    gl.vertexAttribPointer(location, 1, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(location);
    gl.bindVertexArray(null);
    return { vao, count };
}
const fountainParticles = createFountainParticles(800);
function bindAttribute(name, data, size) {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.vertexAttribPointer(ATTRIBUTES[name], size, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(ATTRIBUTES[name]);
}
function createMesh({ positions, normals, tangents, texCoords, indices }) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    bindAttribute("aPosition", positions, 3);
    bindAttribute("aNormal", normals, 3);
    bindAttribute("aTangent", tangents, 3);
    bindAttribute("aTexCoord", texCoords, 2);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    return { vao, count: indices.length };
}

function createStarMesh(starData) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    function bind(name, data, size) {
        const location = gl.getAttribLocation(starProgram, name);
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(location);
    }
    bind("aPosition", starData.positions, 3);
    bind("aSize", starData.sizes, 1);
    bind("aPhase", starData.phases, 1);
    gl.bindVertexArray(null);
    return { vao: vao, count: starData.count };
}
function createShadowMap(size) {
    const framebuffer = gl.createFramebuffer();
    const depthTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, depthTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    // LINEAR + compare mode: the GPU compares 4 neighbouring depths and blends the results,
    // so shadow edges are smooth instead of blocky squares
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTexture, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        throw new Error("Shadow framebuffer is incomplete");
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return { framebuffer, depthTexture, size };
}
function loadAnimatedTexture(url) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    // Temporary pixel until the video is ready
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 100, 200, 255]));
    // Texture parameters
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // Create the video
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.src = url;
    video.autoplay = true;
    video.loop = true;
    video.muted = true;
    video.playsInline = true;
    video.playbackRate = 0.45;
    video.play().catch(console.warn);
    return { texture: texture, video: video, lastTime: -1 };
}
function updateAnimatedTexture(animatedTexture) {
    const { texture, video } = animatedTexture;
    if (video.readyState < video.HAVE_CURRENT_DATA) {
        return;
    }
    // Avoid uploading the same playback time repeatedly
    if (video.currentTime === animatedTexture.lastTime) {
        return;
    }
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
    animatedTexture.lastTime = video.currentTime;
}
const SHADOW_MAP_SIZE = 4096;   // more texels = sharper, less blocky shadows
const shadowMap = createShadowMap(SHADOW_MAP_SIZE);
const PondRadius = 15;
const foothillsMesh = createMesh(createMountainFoothills(300, 270, 200));
const groundMesh = createMesh(createGround(70, PondRadius, 128, 40));
const circularPavementMesh = createMesh(createCircularPavement(PondRadius+1, PondRadius+1+8, 128, 0.2));
const grasslandMesh = createMesh(createGround(150, PondRadius+9, 150, 60));
const house1 = createBuilding({width:20, depth:30, wallHeight:8, wallT:0.5, floorT:0.3,
    roofT:0.4, overhang:1, windowsFront:1, windowsBack:1, windowsLeft:1, windowsRight:1, windowW:10, windowH:5, sillH:1, uvScale:0.2,
    chimneys:[{x:5, z:-10, w:2, d:2, h:3},]});
const house2 = createBuilding({width:30, depth:40, wallHeight:8, wallT:0.5, floorT:0.3,
    roofT:0.4, overhang:0, windowsFront:1, windowsBack:1, windowsLeft:2, windowsRight:2, windowW:10, windowH:4, sillH:1, uvScale:0.2,
    chimneys:[]});
const house3 = createBuilding({width:40, depth:40, wallHeight:12, wallT:0.5, floorT:0.3,
    roofT:0.4, overhang:0, windowsFront:2, windowsBack:2, windowsLeft:2, windowsRight:2, windowW:8, windowH:10, sillH:1.2, uvScale:0.2,
    chimneys:[]});
const house4 = createBuilding({width:25, depth:50, wallHeight:8, wallT:0.5, floorT:0.3,
    roofT:0.4, overhang:0, windowsFront:1, windowsBack:1, windowsLeft:3, windowsRight:3, windowW:5.5, windowH:5.5, sillH:1.2, uvScale:0.2,
    chimneys:[]});
const house5 = createBuilding({width:50, depth:25, wallHeight:12, wallT:0.5, floorT:0.3,
    roofT:0.4, overhang:1, windowsFront:1, windowsBack:1, windowsLeft:1, windowsRight:1, windowW:20, windowH:10, sillH:1.2, uvScale:0.2,
    chimneys:[]});

const houseMeshes = new Set();

const pondMesh = createMesh(createPond(128, PondRadius, PondRadius));
const pondRocksMesh = createMesh(createPondRocks(PondRadius - 0.5, PondRadius - 0.5, 200));
const mountainMesh = createMesh(createMountain(300, 30, 220));
const hillRingMesh = createMesh(createHillRing(146, 175, 260, 256, 40));   // starts inside the ground edge (150)
const sunMesh = createMesh(createSphere(100, 23.5));
const moonMesh = createMesh(createSphere(100, 23.5));
const starMesh = createStarMesh(createStars(2500, 700));
const skyMesh = createMesh(createSphere(64, 900));
const benchMesh = createMesh(createCube());
const duckFoodMesh = createMesh(createSphere(6, 1.0));
const fountainDiskMesh = createMesh(createDisk(PondRadius, 128));
const fountainCylinderMesh = createMesh(createCylinder(64));
function loadTexture(url) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 255, 255]));
    const image = new Image();
    image.onload = () => {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);  // images start at the top row, texture coordinates at the bottom
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    };
    image.src = url;
    return texture;
}
let duckFoodPieces = [];
let duckFoodGroups = [];
let nextFoodId = 0;

const FOOD_COUNT = 25;
const FOOD_SPREAD = 0.5;

//const FOOD_DETECTION_RADIUS = 15.0;
const FOOD_TIE_DISTANCE = 0.1;

const duckFoodPart = {
    mesh: duckFoodMesh,
    texture: null,
    mapping: 2,
    color: [0.76, 0.52, 0.25]
};
function createDuckFood(position) {

    const group = {
        id: nextFoodId++,
        x: position.x,
        y: position.y,
        z: position.z,
        owner: null
    };

    for (let i = 0; i < FOOD_COUNT; i++) {

        const angle = Math.random() * Math.PI * 2;
        const radius = Math.sqrt(Math.random()) * FOOD_SPREAD;

        const x = position.x + Math.cos(angle) * radius;
        const z = position.z + Math.sin(angle) * radius;

        // Prevent food from appearing outside the pond
        if (Math.hypot(x, z) > PondRadius - 0.3) {
            continue;
        }

        duckFoodPieces.push({
            groupId: group.id,
            x: x,
            y: position.y,
            z: z,
            size: 0.08 + Math.random() * 0.08,
            rotation: Math.random() * Math.PI * 2
        });

    }
    // Only register groups that contain food
    if (duckFoodPieces.some(food => food.groupId === group.id)) {
        duckFoodGroups.push(group);
    }
}
function drawDuckFood() {

    if (duckFoodPieces.length === 0) return;
    for (const food of duckFoodPieces) {

        const model = multiply(
            translate(
                food.x,
                food.y + 0.08,
                food.z
            ),
            multiply(
                rotateY(food.rotation),
                scale(
                    food.size,
                    food.size * 0.45,
                    food.size * 0.75
                )
            )
        );

        drawPart(duckFoodPart, model);
    }
}
const groundTexture = loadTexture("images/mudground.webp");
const pavementTexture = loadTexture("images/pavement.webp");
const grassTexture = loadTexture("images/grass.avif");
const waterTexture = loadAnimatedTexture("images/water.mp4");
const mountainTexture = loadTexture("images/mountain(1).jpg");
const rockTexture = loadTexture("images/rock.jpg");
const sunTexture = loadAnimatedTexture("images/sun.mp4");
const moonTexture = loadTexture("images/moon.jpg");
const fountainDiskTexture = loadTexture("images/pondBottom.jpg");
// const BUMP_MAPPING = 0, NORMAL_MAPPING = 1, EMISSIVE_MAPPING = 3;
const BUMP_MAPPING = 0;
const NORMAL_MAPPING = 1;
const EMISSIVE_MAPPING = 3;
const WATER_MAPPING = 7;
const flueTexture = loadTexture("images/flue.jpg");
const sunPosition = [0, 12, -40];
const moonPosition = [0, 0, 85];
const DAY_DURATION = 50;
const NIGHT_DURATION = 50;
const HORIZONTAL_RADIUS = 500;
const VERTICAL_RADIUS = 500;
let isDaytime = true;

// Houses around the park, with room to walk between them (the trees fill x = -46..46, z = -36..20;
// the mountains start at z = -58; the hills around everything start about 146 from the middle):
//   west row (left, x < -72), back row (z > 70), east row (right, x > 70). Same houses and order as before.
const HOUSE_OFFSET = [[-65, 0, -35], [-88, 0, 12], [-88, 8, 12], [-86.5, 0, 66], [-86.5, 8, 66],
[-35, 0, 92], [-35, 10, 92], [92, 0, -32], [90, 0, 22], [90, 8, 22],
[95, 0, 70], [16, 0, 92], [16, 8, 92], [52, 0, 94], [52, 8, 94],];

const buildings = [
    { house: house1, offset: HOUSE_OFFSET[0] },
    { house: house2, offset: HOUSE_OFFSET[1] },
    { house: house2, offset: HOUSE_OFFSET[2] },
    { house: house4, offset: HOUSE_OFFSET[3] },
    { house: house4, offset: HOUSE_OFFSET[4] },
    { house: house3, offset: HOUSE_OFFSET[5] },
    { house: house3, offset: HOUSE_OFFSET[6] },
    { house: house3, offset: HOUSE_OFFSET[7] },
    { house: house4, offset: HOUSE_OFFSET[8] },
    { house: house4, offset: HOUSE_OFFSET[9] },
    { house: house5, offset: HOUSE_OFFSET[10] },
    { house: house2, offset: HOUSE_OFFSET[11] },
    { house: house2, offset: HOUSE_OFFSET[12] },
    { house: house4, offset: HOUSE_OFFSET[13] },
    { house: house4, offset: HOUSE_OFFSET[14] },
];

const benchParts = {
    wood: {
        mesh: benchMesh,
        texture: null,
        mapping: 2,
        color: [0.48, 0.28, 0.13]
    },

    metal: {
        mesh: benchMesh,
        texture: null,
        mapping: 2,
        color: [0.12, 0.13, 0.14]
    }
};

const objects = [
  { mesh: groundMesh, texture: groundTexture, mapping: BUMP_MAPPING, offset: [0, 0, 0] },
  { mesh: circularPavementMesh, texture: pavementTexture, mapping: BUMP_MAPPING, offset: [0, 0.05, 0] },
  { mesh: grasslandMesh, texture: grassTexture, mapping: BUMP_MAPPING, offset: [0, 0.05, 0] },
  { mesh: fountainDiskMesh,texture: fountainDiskTexture,mapping: BUMP_MAPPING,offset: [0, -0.2, 0]},
  { mesh: foothillsMesh,texture: grassTexture,mapping: BUMP_MAPPING,offset: [0, 0, -155]},
  { mesh: pondMesh,texture: groundTexture,mapping: WATER_MAPPING,offset: [0, -0.1, 0] },
  { mesh: mountainMesh, texture: mountainTexture, mapping: BUMP_MAPPING, offset: [0, terrainHeight(0, -60)-2, -88] },   // mountains: z = -88 .. -58, behind the trees
  // a ring of hills all around the edge of the ground, so you never see where the ground ends
  { mesh: hillRingMesh, texture: mountainTexture, mapping: BUMP_MAPPING, offset: [0, 0, 0] },
  { mesh: fountainCylinderMesh,texture: groundTexture,mapping: 2,offset: [0, 0, 0]},
  { mesh: pondRocksMesh,texture: rockTexture,mapping: 8,offset: [0, 0, 0]},
  { mesh: sunMesh, texture: sunTexture.texture, animatedTexture: sunTexture, mapping: EMISSIVE_MAPPING, offset: sunPosition },
  { mesh: moonMesh, texture: moonTexture, mapping: EMISSIVE_MAPPING, offset: moonPosition }
];
const glassObjects = [];

for (const building of buildings) {
    const wallMesh = createMesh(building.house.walls);
    const floorMesh = createMesh(building.house.floor);
    const roofMesh = createMesh(building.house.roof);
    const chimneyMesh = createMesh(building.house.chimney);
    const flueMesh = createMesh(building.house.flue);
    const glassMesh = createMesh(createWindowGlass(building.house.windows, 0.1, 0.02));
    const OFFSET = building.offset;

    houseMeshes.add(wallMesh);
    houseMeshes.add(floorMesh);
    houseMeshes.add(roofMesh);
    houseMeshes.add(chimneyMesh);
    houseMeshes.add(flueMesh);

    let wallTexture;
    let roofTexture;
    let floorTexture;

    if (building.house.width == 20 && building.house.depth == 30) {
        wallTexture = loadTexture("images/wall.webp");
        roofTexture = loadTexture("images/roof.avif");
        floorTexture = loadTexture("images/floor.avif");
    }
    else if (building.house.width == 30 && building.house.depth == 40) {
        wallTexture = loadTexture("images/wall_2.avif");
        roofTexture = loadTexture("images/roof_2.jfif");
        floorTexture = loadTexture("images/floor_2.jfif");
    }
    else if (building.house.width == 40 && building.house.depth == 40) {
        wallTexture = loadTexture("images/wall_5.webp");
        roofTexture = loadTexture("images/roof_5.jfif");
        floorTexture = loadTexture("images/floor_5.jfif");
    }
    else if (building.house.width == 25 && building.house.depth == 50) {
        wallTexture = loadTexture("images/wall_4.jpg");
        roofTexture = loadTexture("images/roof_4.jfif");
        floorTexture = loadTexture("images/floor_4.jfif");
    }
    else if (building.house.width == 50 && building.house.depth == 25) {
        wallTexture = loadTexture("images/wall_3.jfif");
        roofTexture = loadTexture("images/roof_3.jfif");
        floorTexture = loadTexture("images/floor_3.jfif");
    }
    else {
        wallTexture = loadTexture("images/wall.webp");
        roofTexture = loadTexture("images/roof.avif");
        floorTexture = loadTexture("images/floor.avif");
    }

    objects.push({ mesh: wallMesh, texture: wallTexture, mapping: BUMP_MAPPING, offset: OFFSET });
    objects.push({ mesh: floorMesh, texture: floorTexture, mapping: BUMP_MAPPING, offset: OFFSET });
    objects.push({ mesh: roofMesh, texture: roofTexture, mapping: BUMP_MAPPING, offset: OFFSET });
    objects.push({ mesh: chimneyMesh, texture: wallTexture, mapping: BUMP_MAPPING, offset: OFFSET });
    objects.push({ mesh: flueMesh, texture: flueTexture, mapping: BUMP_MAPPING, offset: OFFSET });

    glassObjects.push({ mesh: glassMesh, offset: OFFSET });
}
// ---------- Tree parts (trees.js builds the trees and street lights out of these) ----------
const TREE_COLOR = 2, GLOW_COLOR = 4, ASPEN_LEAVES = 5, ASPEN_BARK = 6;
const coneMesh = createMesh(createCone(24, 2));
const branchMesh = createMesh(createCylinder(16, 1));
const ballMesh = createMesh(createSphere(10, 1));
const aspenBarkTexture = loadTexture("images/aspen_bark.jpg");
const firBarkTexture = loadTexture("images/fir_bark.jpg");

const treeParts = {
    aspenTrunk: { mesh: branchMesh, texture: aspenBarkTexture, mapping: ASPEN_BARK, color: [1, 1, 1] },
    aspenBranch: { mesh: branchMesh, texture: aspenBarkTexture, mapping: ASPEN_BARK, color: [1, 1, 1] },
    // three different leaf crowns (random leaves), so the aspens don't all look the same
    aspenCrowns: [
        { mesh: createMesh(createLeafCluster(750, 1.3, 2.3, 1.3)), texture: aspenBarkTexture, mapping: ASPEN_LEAVES, color: [1, 1, 1] },
        { mesh: createMesh(createLeafCluster(750, 1.3, 2.3, 1.3)), texture: aspenBarkTexture, mapping: ASPEN_LEAVES, color: [1, 1, 1] },
        { mesh: createMesh(createLeafCluster(750, 1.3, 2.3, 1.3)), texture: aspenBarkTexture, mapping: ASPEN_LEAVES, color: [1, 1, 1] }
    ],
    firTrunk: { mesh: branchMesh, texture: firBarkTexture, mapping: BUMP_MAPPING, color: [1, 1, 1] },
    firNeedles: { mesh: coneMesh, texture: firBarkTexture, mapping: TREE_COLOR, color: [0.12, 0.30, 0.16] },
    lampPole: { mesh: branchMesh, texture: firBarkTexture, mapping: TREE_COLOR, color: [0.15, 0.20, 0.17] },
    lampGlow: { mesh: ballMesh, texture: firBarkTexture, mapping: GLOW_COLOR, color: [1.0, 0.97, 0.85] }
};

const forest = createForest();
const lamps = createLamps();
const benches = createBenches();

// ---------- Spring flowers (white daisies like the spring icon, see trees.js) ----------
const dandelions = createDandelions(250, forest);
const flowerParts = {
    stem: { mesh: branchMesh, texture: firBarkTexture, mapping: TREE_COLOR, color: [0.20, 0.42, 0.12] },
    leaf: { mesh: ballMesh, texture: firBarkTexture, mapping: TREE_COLOR, color: [0.42, 0.68, 0.30] },  // icon green
    head: { mesh: ballMesh, texture: firBarkTexture, mapping: TREE_COLOR, color: [0.96, 0.72, 0.20] },  // icon yellow
    petal: { mesh: ballMesh, texture: firBarkTexture, mapping: TREE_COLOR, color: [0.97, 0.97, 0.95] }   // white
};

// ---------- Shoe parts (walking mode, see player.js) ----------
const SHOE = 12, SHOE_LOGO = 13;
const cubeMesh = createMesh(createCube());
const loboTexture = loadTexture("images/lobo.png");
const shoeParts = {
    sole: { mesh: cubeMesh, texture: loboTexture, mapping: SHOE, color: [0.92, 0.92, 0.90] },   // white
    upper: { mesh: cubeMesh, texture: loboTexture, mapping: SHOE, color: [0.73, 0.05, 0.18] },   // Lobo cherry red
    toe: { mesh: ballMesh, texture: loboTexture, mapping: SHOE, color: [0.73, 0.05, 0.18] },
    heel: { mesh: cubeMesh, texture: loboTexture, mapping: SHOE, color: [0.62, 0.63, 0.64] },   // silver
    lace: { mesh: cubeMesh, texture: loboTexture, mapping: SHOE, color: [0.95, 0.95, 0.95] },
    logo: { mesh: createMesh(createDecal()), texture: loboTexture, mapping: SHOE_LOGO, color: [1, 1, 1] }
};

// Street lamp light (the bulb sits 3.45 up the lamp, see drawLamp in trees.js)
const LAMP_BULB_HEIGHT = 3.45 * LAMP_SCALE;   // must match LAMP_SCALE in trees.js
const LAMP_LIGHT_COLOR = [1.6, 1.25, 0.8];   // warm yellow, a bit strong so the pools show up

// Lamps turn on as the sun gets low, and stay on all night
function getLampStrength() {
    if (!isDaytime) return 1.0;
    return Math.min(1.0, Math.max(0.0, 1.0 - getDaylight() * 4));   // fades in at sunset, out at sunrise
}

// Send the lamp positions (in camera space) and brightness to the shader
function updateLamps() {
    const strength = getLampStrength();
    const toCamera = multiply(view, rotation);
    const positions = [];
    for (let i = 0; i < lamps.length; i++) {
        const p = transformPoint(toCamera, [lamps[i].x, lamps[i].y + LAMP_BULB_HEIGHT, lamps[i].z]);
        positions.push(p[0], p[1], p[2]);
    }
    gl.uniform3fv(uLampPos, new Float32Array(positions));
    gl.uniform3fv(uLampColor, LAMP_LIGHT_COLOR);
    gl.uniform1f(uLampStrength, strength);

    // the bulbs: plain grey glass by day, glowing warm at night
    treeParts.lampGlow.color = [0.55 + 0.45 * strength, 0.55 + 0.42 * strength, 0.55 + 0.3 * strength];
}

// ---------- Particle systems (particles.js moves the particles, main.js draws them) ----------
// Each system gets one buffer that is refilled every frame with the new positions.
function createParticleMesh(system) {
    system.vao = gl.createVertexArray();
    gl.bindVertexArray(system.vao);
    system.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, system.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, system.positions, gl.DYNAMIC_DRAW);   // DYNAMIC: it changes every frame
    gl.vertexAttribPointer(ATTRIBUTES.aPosition, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(ATTRIBUTES.aPosition);
    gl.bindVertexArray(null);
}

// Draw any particle system (snow, fountain, ...) as soft round points
function drawParticles(system) {
    gl.useProgram(particleProgram);
    gl.uniformMatrix4fv(particleUniforms.uModelView, false, multiply(view, rotation));   // particles are in world space, like the trees
    gl.uniformMatrix4fv(particleUniforms.uProjection, false, projection);
    gl.uniform1f(particleUniforms.uPointSize, system.size * canvas.height / (2 * Math.tan(Math.PI / 8)));
    gl.uniform3fv(particleUniforms.uColor, system.color);
    gl.uniform1f(particleUniforms.uBrightness, 0.5 + 0.5 * getDaylight());   // darker at night
    // send the new positions to the GPU
    gl.bindVertexArray(system.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, system.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, system.positions);
    // see-through points: blend, and don't write depth so they don't block each other
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArrays(gl.POINTS, 0, system.count);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.useProgram(program);
}
const snow = createSnow(16000);   // bigger area (out to the houses), so more flakes
createParticleMesh(snow);

// Falling aspen leaves (particles.js): when leaves come off the trees, some of them fall as particles
const fallingLeaves = createFallingLeaves(2500);
createParticleMesh(fallingLeaves);
const LEAVES_SHOWN_FALLING = 3000;   // falling particles for ALL the aspen leaves (the trees have far more leaves)
let leafDropCount = 0;               // leaves waiting to be dropped (a fraction of one carries over)

// `lost` = how much of leafAmount the trees lost this frame
function dropFallingLeaves(lost) {
    if (lost <= 0) return;
    leafDropCount += lost * LEAVES_SHOWN_FALLING;
    const aspens = forest.filter(t => t.type === "aspen");
    while (leafDropCount >= 1) {
        leafDropCount -= 1;
        // a random spot inside the leaf crown of a random aspen (the crown sits 4 up the tree, see drawAspen)
        const t = aspens[Math.floor(Math.random() * aspens.length)];
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random());
        dropLeaf(fallingLeaves,
            t.x + Math.cos(a) * r * 1.3 * t.size,
            (4.0 + (Math.random() * 2 - 1) * 2.0) * t.size,
            t.z + Math.sin(a) * r * 1.3 * t.size);
    }
}
// ---------- Seasons: buttons in the top right corner (see index.html) ----------
let snowing = false;   // summer is the default: no snow
let snowAmount = 0;    // how much snow lies on the ground: 0 = none ... 1 = fully covered
let leafAmount = 1;    // aspen leaves on the trees: 1 = all ... 0 = bare
let season = "summer"; // "spring", "summer", "fall" or "winter"
let autumnAmount = 0;  // aspen leaf color: 0 = green ... 1 = golden yellow
let bloomAmount = 0;   // spring flowers: 0 = none ... 1 = all grown (they grow in spring)

let iceAmount = 0;      // pond ice: 0 = open water ... 1 = frozen to the middle
let fountainAmount = 1; // fountain: 1 = running ... 0 = off

const ICE_FREEZE_SECONDS = 45;   // winter: seconds for the pond to freeze all the way in
const ICE_MELT_SECONDS = 25;     // summer: seconds for the ice to melt
const FOUNTAIN_FADE_SECONDS = 3; // the fountain winds down / starts up over this many seconds

// The house roof keeps snow out (the house is at x = -80, z = -45, see objects;
// 20 wide + 1 overhang each side, 40 deep + 1 overhang, roof from y = 12.3 to 12.7)
// (house 1: 20 wide + 1 overhang each side, 30 deep + 1 overhang, roof from y = 10.3 to 10.7)
const HOUSE_SHELTER = {
    x0: HOUSE_OFFSET[0][0] - 11, x1: HOUSE_OFFSET[0][0] + 11,
    z0: HOUSE_OFFSET[0][2] - 16, z1: HOUSE_OFFSET[0][2] + 16,
    roofBottom: 0.3 + 10, roofTop: 0.3 + 10 + 0.4
};

const SNOW_BUILD_SECONDS = 40;   // winter: seconds for the snow to fully build up
const SNOW_MELT_SECONDS = 20;    // summer: seconds for it to melt away
const LEAF_FALL_SECONDS = 15;    // winter: seconds for the aspens to drop all their leaves
const LEAF_GROW_SECONDS = 15;    // spring / summer: seconds for the leaves to grow back
const LEAF_TURN_SECONDS = 8;     // fall: seconds for the leaves to turn yellow
const FALL_LEAF_SECONDS = 30;    // fall: seconds for the leaves to drop with a light wind (faster when windy)
const BLOOM_SECONDS = 25;        // spring: seconds for all the flowers to grow
const WITHER_SECONDS = 8;        // fall / winter: seconds for the flowers to disappear

const SEASONS = ["spring", "summer", "fall", "winter"];
function setSeason(name) {
    season = name;
    snowing = (season === "winter");
    // the button of the season that is on gets the "active" style (blue border)
    for (const s of SEASONS) document.getElementById(s + "Btn").classList.toggle("active", s === season);
    if (snowing)
        sendDucksToShelter();
    else
        duckRelease();
}
for (const s of SEASONS) document.getElementById(s + "Btn").addEventListener("click", () => setSeason(s));

// ---------- Time of day slider (top left, see index.html) ----------
// The day/night cycle is DAY_DURATION + NIGHT_DURATION seconds long:
//   cycleTime 0 = sunrise (6:00), DAY_DURATION / 2 = noon, DAY_DURATION = sunset (18:00),
//   then the night runs from 18:00 to 6:00.
// The slider shows that time in hours (0..24). Moving it jumps the sun and moon to that time.
const CYCLE = DAY_DURATION + NIGHT_DURATION;

function cycleToHours(c) {
    c = c % CYCLE;
    if (c < DAY_DURATION) return 6 + 12 * c / DAY_DURATION;
    return (18 + 12 * (c - DAY_DURATION) / NIGHT_DURATION) % 24;
}
function hoursToCycle(hours) {
    const sinceSunrise = ((hours - 6) % 24 + 24) % 24;        // 0..24 hours after 6:00
    if (sinceSunrise < 12) return sinceSunrise / 12 * DAY_DURATION;
    return DAY_DURATION + (sinceSunrise - 12) / 12 * NIGHT_DURATION;
}

let cycleTime = hoursToCycle(9);   // start at 9:00 in the morning
let timePlaying = true;            // the day moves on by itself
let draggingTime = false;          // the user is holding the slider

const timeSlider = document.getElementById("timeSlider");
const timeLabel = document.getElementById("timeLabel");
const playBtn = document.getElementById("playBtn");

timeSlider.addEventListener("input", () => { cycleTime = hoursToCycle(parseFloat(timeSlider.value)); });
timeSlider.addEventListener("pointerdown", () => { draggingTime = true; });
window.addEventListener("pointerup", () => { draggingTime = false; });
playBtn.addEventListener("click", () => {
    timePlaying = !timePlaying;
    playBtn.textContent = timePlaying ? "⏸" : "▶";
});

// show the current time on the slider and as hh:mm
let lastTimeText = "";
function updateTimeUI() {
    const hours = cycleToHours(cycleTime);
    if (!draggingTime) timeSlider.value = hours;
    const hh = Math.floor(hours), mm = Math.floor((hours - hh) * 60);
    const text = String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0");
    if (text !== lastTimeText) { timeLabel.textContent = text; lastTimeText = text; }
}

// ===================== Wind =====================
// One wind for the whole scene: it moves the clouds (sky shader), pushes the chimney smoke,
// blows the snow sideways and bends the trees (trees.js, hierarchical joints).
//   strength: 0 = calm ... 1 = strong (the slider), a bit stronger in winter
//   angle:    the direction it blows toward, as an angle around the y axis
// ---- Compass: the scene is Albuquerque. The Sandia Mountains (the mountains at -z) are
// north-east of the UNM duck pond: the middle of the range is about 65 degrees from north.
const MOUNTAIN_BEARING = 65;     // compass bearing (degrees clockwise from north) of the -z direction

// world direction of a compass bearing (0 = north, 90 = east, 180 = south, 270 = west)
function compassToWorld(bearing) {
    const a = (bearing - MOUNTAIN_BEARING) * Math.PI / 180;    // angle from -z, turning toward +x
    return [Math.sin(a), 0, -Math.cos(a)];
}

// Albuquerque's strong spring wind comes from the west, so it blows toward the east (the Sandias)
const WIND_FROM = 270;                                       // bearing the wind comes FROM
const WIND_DIRECTION = compassToWorld(WIND_FROM + 180);      // direction it blows toward
const WIND = {
    strength: 0.5,
    angle: Math.atan2(-WIND_DIRECTION[2], WIND_DIRECTION[0]),
    time: 0
};
const windSlider = document.getElementById("windSlider");
let windSliderValue = parseFloat(windSlider.value);
windSlider.addEventListener("input", () => { windSliderValue = parseFloat(windSlider.value); });

function updateWind(t) {
    WIND.time = t;
    WIND.strength = windSliderValue * (snowing ? 1.4 : season === "fall" ? 1.2 : 1.0);
    // the smoke drifts with the same wind (0.5 on the slider = the old smoke wind)
    const push = 3.0 * WIND.strength;
    const len = Math.hypot(WIND_DIRECTION[0], WIND_DIRECTION[2]);
    SMOKE.wind[0] = WIND_DIRECTION[0] / len * push;
    SMOKE.wind[2] = WIND_DIRECTION[2] / len * push;
}

// ---- wind compass (bottom left): N/E/S/W turn with the camera, the arrow shows where the wind blows
const compassDial = document.getElementById("compassDial");
const compassArrow = document.getElementById("compassArrow");
const windText = document.getElementById("windText");

// angle on the screen (0 = up, clockwise) of a world direction, as seen by the camera right now
function screenAngle(dir) {
    const v = transformPoint(cameraTurn, dir);          // the direction in camera space
    return Math.atan2(v[0], -v[2]) * 180 / Math.PI;     // camera looks down -z, so -z is "up" on the screen
}

function updateCompass() {
    compassDial.style.transform = "rotate(" + screenAngle(compassToWorld(0)) + "deg)";   // north
    const s = Math.min(WIND.strength, 1.4) / 1.4;                                   // 0..1
    compassArrow.style.transform = "rotate(" + screenAngle(WIND_DIRECTION) + "deg) scaleY(" + (0.4 + 0.6 * s) + ")";
    compassArrow.style.opacity = WIND.strength > 0.01 ? 1 : 0.15;
    const words = WIND.strength < 0.05 ? "Calm" : WIND.strength < 0.4 ? "Breeze" : WIND.strength < 0.9 ? "Windy" : "Strong";
    const names = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    windText.textContent = WIND.strength < 0.05 ? words : words + " from " + names[Math.round(WIND_FROM / 45) % 8];
}

gl.enable(gl.DEPTH_TEST);
gl.clearColor(0.53, 0.81, 0.92, 1.0);
let projection;
function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    projection = perspective(Math.PI / 4, canvas.width / canvas.height, 0.1, 1200);
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();
// Interactive controls
let dragRotX = 0.3, dragRotY = 0;
let camX = 0, camY = -2, camZ = -40;
// The camera orbits around this world point (the middle of the pond, unless you double-clicked something)
let focus = [0, 0, 0];
// Camera limits: never look from below the ground
const MIN_TILT = 0.12;     // a little above level with the ground (radians)
const MAX_TILT = 1.4;      // looking almost straight down
const MIN_HEIGHT = 2;      // the camera stays at least this high above the ground
const MIN_ZOOM = -42, MAX_ZOOM = -3;   // -42: when you spin around, the camera stays in front of the mountains (they start 38 behind the middle)
const MAX_LOOK_UP = 1.2;   // how far past level the camera can look up (about 70 degrees)
function keepCameraAboveGround() {
    // up/down drag: only between level and looking down
    if (dragRotX < MIN_TILT - MAX_LOOK_UP) dragRotX = MIN_TILT - MAX_LOOK_UP;
    if (dragRotX > MAX_TILT) dragRotX = MAX_TILT;
    const tilt = Math.max(dragRotX, MIN_TILT);   // looking up turns the head, it doesn't lower the camera

    // zoom: not too far, and not past the middle of the scene
    if (camZ < MIN_ZOOM) camZ = MIN_ZOOM;
    if (camZ > MAX_ZOOM) camZ = MAX_ZOOM;

    // height of the camera above the ground (y = 0): undo the tilt and the move
    // (plus the height of the point the camera orbits around)
    const height = focus[1] - camY * Math.cos(tilt) - camZ * Math.sin(tilt);
    if (height < MIN_HEIGHT) {
        camY = -(MIN_HEIGHT - focus[1] + camZ * Math.sin(tilt)) / Math.cos(tilt);   // lift it back up
    }
}

// ---------- Walking mode (first person, see player.js) ----------
let walking = false;
const walker = createWalker();
const walkKeys = { forward: false, back: false, left: false, right: false, run: false };
const walkBtn = document.getElementById("walkBtn");

function setWalking(on) {
    walking = on;
    walkBtn.classList.toggle("active", on);
    document.getElementById("crosshair").style.display = on ? "block" : "none";
}
walkBtn.addEventListener("click", () => setWalking(!walking));

// things you cannot walk through: circles (trees, lamps, benches, pond) and boxes (houses)
function getObstacles() {
    const circles = [{ x: 0, z: 0, r: PondRadius + 0.5 }];
    for (const t of forest) circles.push({ x: t.x, z: t.z, r: (t.type === "fir" ? 1.6 : 0.3) * t.size });
    for (const l of lamps) circles.push({ x: l.x, z: l.z, r: 0.2 });
    for (const b of benches) circles.push({ x: b.x, z: b.z, r: 1.1 });
    const boxes = [];
    for (const b of buildings) {
        const hw = b.house.width / 2, hd = b.house.depth / 2;
        boxes.push({ x0: b.offset[0] - hw, x1: b.offset[0] + hw, z0: b.offset[2] - hd, z1: b.offset[2] + hd });
    }
    return { circles, boxes, limit: 140 };
}
let obstacles = null;   // made the first time we walk (everything exists by then)

function setWalkKey(e, down) {
    switch (e.key.toLowerCase()) {
        case "w": case "arrowup": walkKeys.forward = down; break;
        case "s": case "arrowdown": walkKeys.back = down; break;
        case "a": case "arrowleft": walkKeys.left = down; break;
        case "d": case "arrowright": walkKeys.right = down; break;
        case "shift": walkKeys.run = down; break;
        default: return false;
    }
    return true;
}
document.addEventListener("keydown", e => {
    if (e.target.tagName === "INPUT") return;
    if (e.key === "v" || e.key === "V") { setWalking(!walking); return; }
    if (walking && setWalkKey(e, true)) e.preventDefault();
});
document.addEventListener("keyup", e => { setWalkKey(e, false); });

let mouseDown = false, lastX, lastY;

canvas.addEventListener("mousedown", e => {

    if (feedingMode) return;

    mouseDown = true;
    lastX = e.clientX;
    lastY = e.clientY;
});

window.addEventListener("mouseup", () => mouseDown = false);
window.addEventListener("mousemove", e => {
    if (!mouseDown) return;
    if (walking) {
        // look around: turn left/right and up/down (down only until half of each shoe shows, see player.js)
        walker.yaw += (e.clientX - lastX) * 0.005;
        walker.pitch += (e.clientY - lastY) * 0.005;
        walker.pitch = Math.max(-1.2, Math.min(MAX_LOOK_DOWN, walker.pitch));
        lastX = e.clientX; lastY = e.clientY;
        return;
    }
    dragRotY += (e.clientX - lastX) * 0.01;
    dragRotX += (e.clientY - lastY) * 0.01;
    lastX = e.clientX; lastY = e.clientY;
    keepCameraAboveGround();
});

document.addEventListener("keydown", e => {
    if (e.target.tagName === "INPUT") return;   // keys on the time slider move the slider, not the camera
    if (walking) {
        if (e.key === "Escape") setWalking(false);   // Escape leaves walking mode
        return;                                      // walking keys are handled in "Walking mode"
    }
    const step = 0.2;
    switch (e.key) {
        case "ArrowUp": camY -= step; break;
        case "ArrowDown": camY += step; break;
        case "ArrowLeft": camX += step; break;
        case "ArrowRight": camX -= step; break;
        case "w": camZ += step; break;
        case "s": camZ -= step; break;
        case "Escape": flyHome(); break;   // fly back out (see "Double-click to fly in")
        default: return;
    }
    keepCameraAboveGround();
    e.preventDefault();
});

// ---------- Double-click to fly in ----------
// Double-click something: the camera flies to it and orbits around it. Double-click again (or Escape): fly back.
// Finding what was clicked is RAY CASTING: we shoot a ray from the camera through the clicked pixel and
// test it against a sphere around each object (ray-sphere intersection), plus the ground plane.
const HOME_VIEW = { focus: [0, 0, 0], camX: 0, camY: -2, camZ: -40 };
let flight = null;        // where the camera is flying to (null = not flying)
let zoomedIn = false;

function flyHome() { flight = HOME_VIEW; zoomedIn = false; }

// Things you can double-click: a sphere around each one (center, radius) and how far away to look at it from
function getClickTargets() {
    const targets = [];
    for (const t of forest) {
        if (t.type === "aspen") targets.push({ center: [t.x, 4.5 * t.size, t.z], radius: 3 * t.size, distance: 14 * t.size });
        else targets.push({ center: [t.x, 3 * t.size, t.z], radius: 2.5 * t.size, distance: 12 * t.size });
    }
    for (const l of lamps) targets.push({ center: [l.x, 2.3 * TREE_SCALE, l.z], radius: 2.3, distance: 9 });
    targets.push({ center: duck.position, radius: 1.2, distance: 4 });
    targets.push({ center: [HOUSE_OFFSET[0][0], 5, HOUSE_OFFSET[0][2]], radius: 12, distance: 32 });   // the team's house
    targets.push({ center: [0, 2.5, 0], radius: 4, distance: 14 });                              // the fountain
    return targets;
}

// The ray from the camera through pixel (px, py), in world space
function rayThroughPixel(px, py) {
    const rect = canvas.getBoundingClientRect();
    const ndcX = (px - rect.left) / rect.width * 2 - 1;
    const ndcY = 1 - (py - rect.top) / rect.height * 2;
    const f = Math.tan(Math.PI / 8);                         // the projection uses a 45 degree field of view
    const aspect = rect.width / rect.height;
    const d = [ndcX * f * aspect, ndcY * f, -1];             // direction in camera space

    // camera space -> world: undo the camera matrix M = view * rotation (a rotation R plus a move t)
    // inverse: world = R^T * (camera point - t), so the camera (0,0,0) is at -R^T t
    const M = multiply(view, rotation);
    const RT = v => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2],
    M[4] * v[0] + M[5] * v[1] + M[6] * v[2],
    M[8] * v[0] + M[9] * v[1] + M[10] * v[2]];
    const origin = RT([-M[12], -M[13], -M[14]]);
    const dir = RT(d);
    const len = Math.hypot(...dir);
    return { origin, dir: dir.map(v => v / len) };
}

// calculate where the ray intersects the pond.
function hitPond(ray) {
    const pondY = -0.1

    //reject rays parallel to the pond surface
    const t = (pondY - ray.origin[1]) / ray.dir[1];

    // reject intersection behind the camera
    if (t < 0) return null;

    // calculate the world-space intersection
    const x = ray.origin[0] + t * ray.dir[0];
    const z = ray.origin[2] + t * ray.dir[2];

    // reject position outside the pond
    if (Math.hypot(x, z) > PondRadius) return null;

    return { x: x, y: pondY, z: z };
}

let feedingMode = false;

const feedDuckBtn =
    document.getElementById("feedDuckBtn");

feedDuckBtn.addEventListener("click", () => {

    feedingMode = !feedingMode;

    feedDuckBtn.classList.toggle(
        "active",
        feedingMode
    );

    feedDuckBtn.textContent = feedingMode
        ? "Click on the Pond"
        : "Feed Ducks";

    canvas.style.cursor = feedingMode
        ? "crosshair"
        : "default";
});
canvas.addEventListener("click", event => {

    if (!feedingMode) return;

    // Disable feeding while the pond is freezing
    if (snowing || iceAmount > 0) return;

    // Reuse existing ray-casting function
    const ray = rayThroughPixel(
        event.clientX,
        event.clientY
    );

    // Calculate the intersection with the pond
    const position = hitPond(ray);

    if (position === null) return;

    createDuckFood(position);
});

// Ray-sphere intersection: distance along the ray to the sphere, or -1 if it misses
function hitSphere(ray, center, radius) {
    const oc = [ray.origin[0] - center[0], ray.origin[1] - center[1], ray.origin[2] - center[2]];
    const b = oc[0] * ray.dir[0] + oc[1] * ray.dir[1] + oc[2] * ray.dir[2];
    const c = oc[0] * oc[0] + oc[1] * oc[1] + oc[2] * oc[2] - radius * radius;
    const disc = b * b - c;
    if (disc < 0) return -1;
    const t = -b - Math.sqrt(disc);
    return t > 0 ? t : -1;
}

canvas.addEventListener("dblclick", e => {
    if (feedingMode) return;   // don't fly in while feeding the ducks
    if (zoomedIn) { flyHome(); return; }       // double-click again: fly back out

    const ray = rayThroughPixel(e.clientX, e.clientY);
    let best = null, bestT = Infinity;
    for (const target of getClickTargets()) {
        const t = hitSphere(ray, target.center, target.radius);
        if (t > 0 && t < bestT) { bestT = t; best = target; }
    }
    // nothing hit: use the spot on the ground (y = 0) under the mouse, if the ray goes down
    if (!best && ray.dir[1] < 0) {
        const t = -ray.origin[1] / ray.dir[1];
        if (t < 200) best = { center: [ray.origin[0] + ray.dir[0] * t, 0, ray.origin[2] + ray.dir[2] * t], distance: 15 };
    }
    if (!best) return;

    flight = { focus: best.center, camX: 0, camY: 0, camZ: -best.distance };
    zoomedIn = true;
});

// Every frame: move a little of the way toward the target, so the camera glides there
function updateFlight(dt) {
    if (!flight) return;
    const k = Math.min(1, dt * 3);
    for (let i = 0; i < 3; i++) focus[i] += (flight.focus[i] - focus[i]) * k;
    camX += (flight.camX - camX) * k;
    camY += (flight.camY - camY) * k;
    camZ += (flight.camZ - camZ) * k;
    const done = Math.abs(flight.camZ - camZ) < 0.01 && Math.hypot(flight.focus[0] - focus[0], flight.focus[2] - focus[2]) < 0.01;
    if (done) flight = null;
}

// The camera matrices, updated at the start of every frame in render()
let view = translate(camX, camY, camZ);
let rotation = multiply(rotateX(dragRotX), rotateY(dragRotY));   // spin around the vertical axis, then tilt down
let cameraTurn = rotation;   // every rotation of the camera (used to turn the sun direction)

// Draw one tree / street light part: model matrix -> camera -> shader
function drawPart(part, model) {
    //world-space transofrmation for shadows
    gl.uniformMatrix4fv(uModel, false, model);
    // Camera-space transformation for normal rendering
    gl.uniformMatrix4fv(uModelView, false, multiply(view, multiply(rotation, model)));
    gl.uniform1i(uMapping, part.mapping);
    gl.uniform3fv(uColor, part.color);
    gl.bindTexture(gl.TEXTURE_2D, part.texture);
    gl.bindVertexArray(part.mesh.vao);
    gl.drawElements(gl.TRIANGLES, part.mesh.count, gl.UNSIGNED_SHORT, 0);
}
function drawShadowPart(part, model) {
    gl.uniformMatrix4fv(shadowUniforms.uModel, false, model);
    gl.bindVertexArray(part.mesh.vao);
    gl.drawElements(gl.TRIANGLES, part.mesh.count, gl.UNSIGNED_SHORT, 0);
}
function getDaylight() {
    if (!isDaytime) {
        return 0.0;
    }
    const elevation = sunPosition[1] / VERTICAL_RADIUS;

    return Math.max(
        0.0,
        Math.min(1.0, elevation / 0.235)
    );
}
// update the sun and moon positions based on the time of day
function updateSunAndMoon(t) {
    const cycleDuration = DAY_DURATION + NIGHT_DURATION;
    const cycleTime = t % cycleDuration;
    if (cycleTime < DAY_DURATION) {
        // Daytime
        isDaytime = true;
        const angle = (cycleTime / DAY_DURATION) * Math.PI;
        sunPosition[0] = 0;
        sunPosition[1] = VERTICAL_RADIUS * Math.sin(angle);
        sunPosition[2] = -HORIZONTAL_RADIUS * Math.cos(angle);
    } else {
        // Nighttime
        isDaytime = false;
        const nightTime = cycleTime - DAY_DURATION;
        const angle = (nightTime / NIGHT_DURATION) * Math.PI;
        moonPosition[0] = 0;
        moonPosition[1] = VERTICAL_RADIUS * Math.sin(angle);
        moonPosition[2] = -HORIZONTAL_RADIUS * Math.cos(angle);
    }
}
//This function will determine which object (sun or moon) should illuminate the environment.
function updateLighting() {
    const daylight = getDaylight();

    const sunColor = snowing
        ? [0.90, 0.93, 1.0]
        : [1.0, 1.0, 0.9];

    const moonColor = [0.45, 0.55, 0.85];
    let lightPosition;
    let lightColor;
    let intensity;
    if (isDaytime) {
        // Daytime sunlight
        lightPosition = sunPosition;
        lightColor = sunColor;
        intensity = daylight;
    } else {
        // Nighttime moonlight
        lightPosition = moonPosition;
        lightColor = moonColor;
        intensity = 0.18 * Math.min(1.0, (moonPosition[1] / VERTICAL_RADIUS) / 0.235);
    }

    // Clouds block most direct sunlight and moonlight
    if (snowing) {
        intensity *= 0.7;
    }

    gl.uniform3fv(uLightDir, transformPoint(cameraTurn, lightPosition));
    gl.uniform3fv(uLightColor, lightColor);
    gl.uniform1f(uLightIntensity, intensity);
    gl.uniform1f(
        uShadowStrength,
        snowing ? 0.0 : 1.0
    );

    // world "up" turned into camera space, for the snow cover (needed by the snow in the shader)
    gl.uniform3fv(uUpDir, transformPoint(cameraTurn, [0, 1, 0]));
}
//creates a virtual camera that follows the direction of sun or moon and looks toward the center of environment
function getLightSpaceMatrix() {
    // Select the active light source
    const lightPosition = isDaytime
        ? sunPosition
        : moonPosition;
    // Normalize the light direction
    const length = Math.hypot(...lightPosition);
    const lightDirection = [
        lightPosition[0] / length,
        lightPosition[1] / length,
        lightPosition[2] / length
    ];
    // Position the virtual light camera
    const lightEye = lightDirection.map(v => v * 150);
    const target = [0, 0, 0];
    const up = [1, 0, 0];
    const lightView = lookAt(lightEye, target, up);
    const lightProjection = orthographic(-80, 80, -80, 80, 0.1, 300);
    return multiply(lightProjection, lightView);
}
function renderShadowMap(lightSpaceMatrix) {
    gl.useProgram(shadowProgram);
    // Unbind the shadow texture from texture unit 1 to avoid sampling it while rendering into it
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowMap.framebuffer);
    gl.viewport(0, 0, shadowMap.size, shadowMap.size);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(shadowUniforms.uLightSpaceMatrix, false, lightSpaceMatrix);
    for (const { mesh, offset } of objects) {
        if (mesh === fountainCylinderMesh) continue;
        if (mesh === sunMesh || mesh === moonMesh) continue;
        drawShadowPart({ mesh }, translate(...offset));
    }
    drawForest(forest, treeParts, drawShadowPart, WIND);
    drawLamps(lamps, treeParts, drawShadowPart);
    for (const d of ducks) drawDuck(d.duck, drawShadowPart);
    drawBenches(benches, benchParts, drawShadowPart);


    // Restore the default framebuffer
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.bindVertexArray(null);
    gl.useProgram(program);
}
function drawSky(t) {
    gl.useProgram(skyProgram);
    gl.uniformMatrix4fv(skyUniforms.uModelView, false, cameraTurn);
    gl.uniformMatrix4fv(skyUniforms.uProjection, false, projection);
    gl.uniform1f(skyUniforms.uDaylight, getDaylight());
    gl.uniform1f(skyUniforms.uTime, t);
    gl.uniform1f(skyUniforms.uWinter, snowing ? 1.0 : 0.0);

    // Send the current season to the shader
    gl.uniform1f(skyUniforms.uWinter, snowing ? 1.0 : 0.0);

    // Increase cloud coverage during winter
    gl.uniform1f(skyUniforms.uCloudCoverage, snowing ? 0.98 : 0.55);

    // Clouds move with the shared wind (stronger in winter, see updateWind)
    gl.uniform1f(skyUniforms.uCloudSpeed, 0.07 * WIND.strength);
    gl.uniform3f(skyUniforms.uWindDirection, WIND_DIRECTION[0], WIND_DIRECTION[1], WIND_DIRECTION[2]);
    console.log(
        gl.getUniform(skyProgram, skyUniforms.uWindDirection)
    );
    const length = Math.hypot(...sunPosition);
    const sunDirection = sunPosition.map(v => v / length);
    gl.uniform3fv(skyUniforms.uSunDirection, isDaytime ? sunDirection : [0, -1, 0]);

    gl.depthMask(false);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(skyMesh.vao);
    gl.drawElements(gl.TRIANGLES, skyMesh.count, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);

    gl.depthMask(true);
    gl.depthFunc(gl.LESS);
    gl.useProgram(program);


}
function drawStars(t) {

    if (snowing) return;
    // Stars gradually appear during sunset
    const visibility = 1.0 - getDaylight();
    if (visibility <= 0.01) {
        return;
    }
    // Switch to the star shader
    gl.useProgram(starProgram);
    gl.uniformMatrix4fv(starUniforms.uModelView, false, cameraTurn);
    gl.uniformMatrix4fv(starUniforms.uProjection, false, projection);
    gl.uniform1f(starUniforms.uTime, t);
    gl.uniform1f(starUniforms.uVisibility, visibility);
    // Enable transparency
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    // Prevent transparent stars from writing depth
    gl.depthMask(false);
    gl.bindVertexArray(starMesh.vao);
    // Draw all stars in one draw call
    gl.drawArrays(gl.POINTS, 0, starMesh.count);
    // Restore WebGL settings
    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    // Return to the original shader
    gl.useProgram(program);
}
// function drawGlass(){

const eyeQueue = [];
function drawDuckPart(part, model) {
    if (part.isEye) {
        eyeQueue.push({ part, model });
        return;
    }
    drawPart(part, model);
}

function drawDuckEyes() {
    if (eyeQueue.length === 0)
        return;

    gl.useProgram(duckEyeProgram);
    gl.uniformMatrix4fv(duckEyeUniforms.uProjection, false, projection);
    gl.uniformMatrix4fv(duckEyeUniforms.uCameraTurn, false, cameraTurn);
    gl.uniform1f(duckEyeUniforms.uDaylight, getDaylight());

    const lightPosition = isDaytime ? sunPosition : moonPosition;
    const lightLength = Math.hypot(...lightPosition);
    gl.uniform3fv(duckEyeUniforms.uLightDir, lightPosition.map(v => v / lightLength));
    gl.uniform3fv(duckEyeUniforms.uLightColor, isDaytime ? [1, 0.95, 0.8] : [0.45, 0.55, 0.85]);
    gl.uniform1f(duckEyeUniforms.uLightStrength, isDaytime ? getDaylight() : 0.18 * Math.min(1.0, moonPosition[1] / 20));

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, reflection.texture);
    gl.uniform1i(duckEyeUniforms.uEnvMap, 2);
    gl.activeTexture(gl.TEXTURE0);

    for (const { part, model } of eyeQueue) {
        gl.uniformMatrix4fv(duckEyeUniforms.uModelView, false, multiply(view, multiply(rotation, model)));
        gl.bindVertexArray(part.mesh.vao);
        gl.drawElements(gl.TRIANGLES, part.mesh.count, gl.UNSIGNED_SHORT, 0);
    }
    eyeQueue.length = 0;

    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(program);
}
function drawGlass() {
    gl.useProgram(glassProgram);
    gl.uniformMatrix4fv(glassUniforms.uProjection, false, projection);
    gl.uniformMatrix4fv(glassUniforms.uCameraTurn, false, cameraTurn);
    gl.uniform1f(glassUniforms.uDaylight, getDaylight());
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, reflection.texture);
    gl.uniform1i(glassUniforms.uEnvMap, 2);
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    for (const { mesh, offset } of glassObjects) {
        const model = multiply(rotation, translate(...offset));
        gl.uniformMatrix4fv(glassUniforms.uModelView, false, multiply(view, model));
        gl.bindVertexArray(mesh.vao);
        gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(program);
}

const SMOKE_MAX = 400;
const smokeData = new Float32Array(SMOKE_MAX * 6);

const smoke = {
    particles: [],
    emitters: [],
    lastTime: null,
    vao: gl.createVertexArray(),
    buffer: gl.createBuffer(),
};

function initiateSmoke() {
    const aCorner = gl.getAttribLocation(smokeProgram, "aCorner");
    const aCenter = gl.getAttribLocation(smokeProgram, "aCenter");
    const aParams = gl.getAttribLocation(smokeProgram, "aParams");

    gl.bindVertexArray(smoke.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(aCorner);
    gl.vertexAttribPointer(aCorner, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);

    gl.bindBuffer(gl.ARRAY_BUFFER, smoke.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, smokeData.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(aCenter);
    gl.vertexAttribPointer(aCenter, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribDivisor(aCenter, 1);
    gl.enableVertexAttribArray(aParams);
    gl.vertexAttribPointer(aParams, 3, gl.FLOAT, false, 24, 12);
    gl.vertexAttribDivisor(aParams, 1);

    gl.bindVertexArray(null);
}
initiateSmoke();

const SMOKE = {
    rate: 10,
    life: [4.5, 6.5],
    riseSpeed: 3.0,
    driftSpeed: 1.2,
    spread: 0.35,
    emitRadius: 0.4,
    wind: [1.4, 0, 0.5],
    turbulence: 1.2,
    sizeStart: 0.5,
    sizeEnd: 2.5,
};

for (const top of house1.chimneyTops) {
    smoke.emitters.push({
        position: [top[0] + HOUSE_OFFSET[0][0], top[1] + HOUSE_OFFSET[0][1], top[2] + HOUSE_OFFSET[0][2]],
        carry: Math.random(),
    });
}

const smokeRand = (a, b) => a + Math.random() * (b - a);

function updateSmoke(t) {
    const dt = smoke.lastTime === null ? 0 : Math.min(t - smoke.lastTime, 0.05);
    smoke.lastTime = t;
    if (dt === 0) return;

    for (const emitter of smoke.emitters) {
        emitter.carry += SMOKE.rate * dt;
        while (emitter.carry >= 1 && smoke.particles.length < SMOKE_MAX) {
            emitter.carry -= 1;
            smoke.particles.push({
                x: emitter.position[0] + smokeRand(-SMOKE.emitRadius, SMOKE.emitRadius),
                y: emitter.position[1],
                z: emitter.position[2] + smokeRand(-SMOKE.emitRadius, SMOKE.emitRadius),
                vx: smokeRand(-SMOKE.spread, SMOKE.spread),
                vy: SMOKE.riseSpeed * smokeRand(0.8, 1.2),
                vz: smokeRand(-SMOKE.spread, SMOKE.spread),
                age: 0,
                life: smokeRand(SMOKE.life[0], SMOKE.life[1]),
                seed: Math.random(),
            });
        }
        emitter.carry = Math.min(emitter.carry, 1);
    }

    for (let i = smoke.particles.length - 1; i >= 0; i--) {
        const p = smoke.particles[i];
        p.age += dt;
        if (p.age >= p.life) {
            smoke.particles[i] = smoke.particles[smoke.particles.length - 1];
            smoke.particles.pop();
            continue;
        }

        const a = p.age / p.life;
        const windPull = 0.25 + 0.9 * a;
        p.vx += (SMOKE.wind[0] - p.vx) * windPull * dt;
        p.vz += (SMOKE.wind[2] - p.vz) * windPull * dt;
        p.vy += (SMOKE.driftSpeed - p.vy) * 0.5 * dt;

        p.vx += Math.sin(t * 1.3 + p.seed * 20 + p.y * 0.4) * SMOKE.turbulence * dt;
        p.vz += Math.cos(t * 1.1 + p.seed * 17 + p.y * 0.4) * SMOKE.turbulence * dt;

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
    }
}

function drawSmoke() {
    const n = smoke.particles.length;
    if (n === 0) return;

    const toCamera = multiply(view, rotation);

    const sorted = smoke.particles
        .map(p => ({ p, z: transformPoint(toCamera, [p.x, p.y, p.z])[2] }))
        .sort((a, b) => a.z - b.z);

    for (let i = 0; i < n; i++) {
        const p = sorted[i].p;
        const a = p.age / p.life;
        const size = SMOKE.sizeStart + (SMOKE.sizeEnd - SMOKE.sizeStart) * Math.sqrt(a);
        smokeData.set([p.x, p.y, p.z, size, a, p.seed], i * 6);
    }

    gl.useProgram(smokeProgram);
    gl.uniformMatrix4fv(smokeUniforms.uView, false, toCamera);
    gl.uniformMatrix4fv(smokeUniforms.uProjection, false, projection);
    gl.uniform3fv(smokeUniforms.uLightColor, isDaytime ? [1.0, 0.95, 0.85] : [0.45, 0.55, 0.85]);
    gl.uniform1f(smokeUniforms.uLightStrength,
        isDaytime ? getDaylight() : 0.18 * Math.min(1.0, moonPosition[1] / 20));

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);

    gl.bindVertexArray(smoke.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, smoke.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, smokeData, 0, n * 6);
    gl.drawElementsInstanced(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0, n);

    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.useProgram(program);
}
const MAX_RIPPLES = 16;

let rippleEvents = new Float32Array(MAX_RIPPLES * 4);
let nextRipple = 0;
let previousFountainTime = null;

const rippleUniform = gl.getUniformLocation(
    program,
    "uRippleEvents[0]"
);
function updateFountainRipples(t) {

    if (previousFountainTime === null) {
        previousFountainTime = t;
        return;
    }

    const previousTime = previousFountainTime;
    previousFountainTime = t;

    if (fountainAmount <= 0.0) return;

    const count = fountainParticles.count;

    for (let id = 0; id < count; id++) {

        const angle = id * 2.399963;

        const lifetime = 1.7 +
            0.25 * fract(id * 0.83);

        const impactTime = 9.0 * fountainAmount / 4.9;

        // Some particles reset before reaching the water
        if (impactTime >= lifetime) continue;

        const previousPhase =
            previousTime * 0.9 + id * 0.13;

        const currentPhase =
            t * 0.9 + id * 0.13;

        const firstCycle = Math.floor(previousPhase / lifetime);
        const lastCycle = Math.floor(currentPhase / lifetime);

        for (let cycle = firstCycle; cycle <= lastCycle; cycle++) {

            const impactPhase =
                cycle * lifetime + impactTime;

            if (impactPhase <= previousPhase ||
                impactPhase > currentPhase) continue;

            // Match the fountain vertex shader
            const sprayType =
                fract(id * 0.37) >= 0.65 ? 1.0 : 0.0;

            const horizontalSpeed =
                3.5 * sprayType *
                (0.8 + 0.4 * fract(id * 0.61)) *
                fountainAmount;

            const x =
                Math.cos(angle) * horizontalSpeed * impactTime +
                0.08 * Math.sin(impactTime * 5.0 + id * 2.0);

            const z =
                Math.sin(angle) * horizontalSpeed * impactTime +
                0.08 * Math.cos(impactTime * 4.0 + id * 1.5);

            // Convert to water shader coordinates
            const rippleX = x / 6.0;
            const rippleZ = -z / 6.0;

            // Actual impact timestamp
            const impactTimestamp =
                t - (currentPhase - impactPhase) / 0.9;

            // Save ripple event
            const index = nextRipple * 4;

            rippleEvents[index] = rippleX;
            rippleEvents[index + 1] = rippleZ;
            rippleEvents[index + 2] = impactTimestamp;
            rippleEvents[index + 3] = 1.0;

            nextRipple = (nextRipple + 1) % MAX_RIPPLES;
        }
    }
}

function fract(x) {
    return x - Math.floor(x);
}
function drawFountain(t) {
    if (fountainAmount <= 0.0) return;   // fountain is off (frozen pond)
    gl.useProgram(fountainProgram);
    gl.uniform1f(fountainUniforms.uStrength, fountainAmount);
    gl.uniformMatrix4fv(fountainUniforms.uProjection, false, projection);
    // Fountain is positioned at the pond center
    const fountainModel = translate(0, 0, 0);
    gl.uniformMatrix4fv(fountainUniforms.uModelView, false, multiply(view, multiply(rotation, fountainModel)));
    gl.uniform1f(fountainUniforms.uTime, t);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.bindVertexArray(fountainParticles.vao);
    gl.drawArrays(gl.POINTS, 0, fountainParticles.count);
    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.useProgram(program);
}
function drawFountainStream(t) {
    if (fountainAmount <= 0.0) return;
    gl.useProgram(fountainStreamProgram);
    gl.uniform1f(fountainStreamUniforms.uStrength, fountainAmount);
    gl.uniformMatrix4fv(fountainStreamUniforms.uProjection, false, projection);
    const model = translate(0, -0.1, 0);
    gl.uniformMatrix4fv(fountainStreamUniforms.uModelView, false, multiply(view, multiply(rotation, model)));
    gl.uniform1f(fountainStreamUniforms.uTime, t);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.useProgram(program);
}
function scale(x, y, z) {
    return [
        x, 0, 0, 0,
        0, y, 0, 0,
        0, 0, z, 0,
        0, 0, 0, 1
    ];
}
const ROCK_COLOR = [0.62, 0.48, 0.32];
function drawPondRocks() {
    gl.uniformMatrix4fv(uModel, false, translate(0, 0, 0));
    gl.uniformMatrix4fv(uModelView, false, multiply(view, multiply(rotation, translate(0, 0, 0))));
    gl.uniform1i(uMapping, 2);
    gl.uniform3fv(uColor, ROCK_COLOR);
    gl.bindVertexArray(pondRocksMesh.vao);
    gl.drawElements(gl.TRIANGLES, pondRocksMesh.count, gl.UNSIGNED_SHORT, 0);
}
function updateSky() {
    const daylight = getDaylight();
    const dayColor = [0.53, 0.81, 0.92];
    const sunsetColor = [0.95, 0.35, 0.12];
    const nightColor = [0.01, 0.02, 0.06];
    let from, to, factor;
    if (daylight > 0.5) {
        from = sunsetColor;
        to = dayColor;
        factor = (daylight - 0.5) * 2;
    } else {
        from = nightColor;
        to = sunsetColor;
        factor = daylight * 2;
    }

    const r = from[0] + (to[0] - from[0]) * factor;
    const g = from[1] + (to[1] - from[1]) * factor;
    const b = from[2] + (to[2] - from[2]) * factor;
    gl.clearColor(r, g, b, 1.0);
}
const REFLECTION_SIZE = 256;
const REFLECTION_UPDATE_EVERY = 4;
let reflectionFrame = 0;
const reflection = { texture: gl.createTexture(), framebuffer: gl.createFramebuffer(), depth: gl.createRenderbuffer(), };
function initiateReflection() {
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, reflection.texture);
    for (let i = 0; i < 6; i++)
        gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, gl.RGBA8, REFLECTION_SIZE, REFLECTION_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, reflection.depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, REFLECTION_SIZE, REFLECTION_SIZE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, reflection.framebuffer);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, reflection.depth);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X, reflection.texture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
initiateReflection();
function updateReflectionCube(t) {
    const saved = { view, rotation, cameraTurn, projection };
    gl.bindFramebuffer(gl.FRAMEBUFFER, reflection.framebuffer);
    gl.viewport(0, 0, REFLECTION_SIZE, REFLECTION_SIZE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    for (let face = 0; face < 6; face++) {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + face, reflection.texture, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const faceRotation = FACE_ROTATIONS[face];
        rotation = IDENTITY;
        cameraTurn = faceRotation;
        view = multiply(faceRotation, translate(-reflectionCenter[0], -reflectionCenter[1], -reflectionCenter[2]));
        projection = REFLECTION_PROJECTION;
        drawSky(t);
        gl.useProgram(program);
        gl.uniformMatrix4fv(uProjection, false, projection);
        updateLighting();
        updateLamps();
        gl.activeTexture(gl.TEXTURE0);
        for (const { mesh, texture, mapping, offset } of objects) {
            if (houseMeshes.has(mesh)) continue;
            if (mesh === sunMesh && !isDaytime) continue;
            if (mesh === moonMesh && isDaytime) continue;
            gl.uniformMatrix4fv(uModel, false, translate(...offset));
            if (mesh === sunMesh || mesh === moonMesh) {
                gl.uniformMatrix4fv(uModelView, false, multiply(cameraTurn, translate(...offset)));
            } else {
                const model = multiply(rotation, translate(...offset));
                gl.uniformMatrix4fv(uModelView, false, multiply(view, model));
            }
            gl.uniform1i(uMapping, mapping);
            gl.uniform1f(uSpecular, (mesh === mountainMesh || mesh === hillRingMesh) ? 0.0 : 1.0);
            if (mesh === pondRocksMesh) {
                gl.uniform3f(uColor, 0.34, 0.32, 0.29);
            }
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.bindVertexArray(mesh.vao);
            gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
        }
        gl.uniform1f(uSpecular, 1.0);
        drawForest(forest, treeParts, drawPart, WIND);
        drawLamps(lamps, treeParts, drawPart);
        drawStars(t);
        drawBenches(benches, benchParts, drawPart);

    }
    ({ view, rotation, cameraTurn, projection } = saved);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.bindVertexArray(null);
}

const DUCK_RAD = Math.PI / 180;
const duckScale = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
const duckRotx = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; };
const duckRotY = a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; };
const duckRotZ = a => { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };

function drawDuckNode(node, parentWorld, draw) {
    const { part, joint = [0, 0, 0], angles = [0, 0, 0], offset = [0, 0, 0], tilt = [0, 0, 0], scale = [1, 1, 1], children = [] } = node;

    const jointMatrix = multiply(translate(...joint),
        multiply(duckRotZ(angles[2] * DUCK_RAD),
            multiply(duckRotY(angles[1] * DUCK_RAD), duckRotx(angles[0] * DUCK_RAD))));

    const world = multiply(parentWorld, jointMatrix);

    if (part) {
        const shape = multiply(translate(...offset),
            multiply(duckRotZ(tilt[2] * DUCK_RAD),
                multiply(duckRotY(tilt[1] * DUCK_RAD),
                    multiply(duckRotx(tilt[0] * DUCK_RAD), duckScale(...scale)))));
        draw(part, multiply(world, shape));
    }

    for (const child of children)
        drawDuckNode(child, world, draw);
}

function drawDuck(duck, draw) {
    const root = multiply(translate(...duck.position),
        multiply(duckRotY(duck.heading * DUCK_RAD), duckScale(duck.scale, duck.scale, duck.scale)));
    drawDuckNode(duck.body, root, draw);
}

function findNode(node, name) {
    if (node.name === name)
        return node;
    for (const child of node.children || []) {
        const found = findNode(child, name);
        if (found)
            return found;
    }
    return null;
}

const duckMix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const duckSmooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function createDuckTexture(colorAt, scaleSize = 16) {
    const size = 512;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const g = canvas.getContext("2d");

    const img = g.createImageData(size, size);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const c = colorAt(x / size, y / size);
            const i = (y * size + x) * 4;
            img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
        }
    }
    g.putImageData(img, 0, 0);

    g.lineWidth = 1;
    for (let row = 0; row * scaleSize * 0.5 < size + scaleSize; row++) {
        const y = row * scaleSize * 0.5;
        const shift = (row % 2) * scaleSize * 0.5;
        for (let x = -scaleSize; x < size + scaleSize; x += scaleSize) {
            g.fillStyle = Math.random() < 0.5 ? "rgba(0,0,0,0.10)" : "rgba(255,255,255,0.10)";
            g.strokeStyle = "rgba(0,0,0,0.22)";
            g.beginPath();
            g.arc(x + shift, y, scaleSize * 0.55, 0, Math.PI);
            g.fill();
            g.stroke();
        }
    }


    for (let i = 0; i < 6000; i++) {
        const x = Math.random() * size, y = Math.random() * size;
        g.strokeStyle = Math.random() < 0.5 ? "rgba(0,0,0,0.12)" : "rgba(255,255,255,0.12)";
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (Math.random() - 0.5) * 3, y + 3 + Math.random() * 8);
        g.stroke();
    }

    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
}

const duckTextures = {
    body: createDuckTexture((u, v) => {
        const back = 0.5 - 0.5 * Math.cos(2 * Math.PI * (u - 0.25));
        let c = duckMix([200, 195, 185], [125, 110, 95], back);
        c = duckMix([105, 55, 38], c, duckSmooth(0.18, 0.36, v));
        return duckMix(c, [30, 30, 36], duckSmooth(0.84, 0.95, v));
    }),
    head: createDuckTexture((u, v) => duckMix([16, 80, 52], [32, 125, 72], v), 10),
    wing: createDuckTexture((u, v) => duckMix([138, 118, 95], [92, 78, 62], v), 18),
    tail: createDuckTexture((u, v) => duckMix([48, 46, 52], [150, 150, 155], v), 14),
};
const duckMeshes = {
    sphere: createMesh(createSphere(24, 1)),
    cylinder: createMesh(createCylinder(16, 1)),
    cone: createMesh(createCone(20, 1)),
    torus: createMesh(createTorus(1, 0.22, 24, 12)),
};
const duckParts = {
    body: { mesh: duckMeshes.sphere, texture: duckTextures.body, mapping: BUMP_MAPPING, color: [1, 1, 1] },
    head: { mesh: duckMeshes.sphere, texture: duckTextures.head, mapping: BUMP_MAPPING, color: [1, 1, 1] },
    neck: { mesh: duckMeshes.cylinder, texture: duckTextures.head, mapping: BUMP_MAPPING, color: [1, 1, 1] },
    wing: { mesh: duckMeshes.sphere, texture: duckTextures.wing, mapping: BUMP_MAPPING, color: [1, 1, 1] },
    tail: { mesh: duckMeshes.cone, texture: duckTextures.tail, mapping: BUMP_MAPPING, color: [1, 1, 1] },
    ring: { mesh: duckMeshes.torus, texture: duckTextures.head, mapping: TREE_COLOR, color: [0.95, 0.95, 0.92] },
    bill: { mesh: duckMeshes.sphere, texture: duckTextures.head, mapping: TREE_COLOR, color: [0.85, 0.72, 0.15] },
    leg: { mesh: duckMeshes.cylinder, texture: duckTextures.head, mapping: TREE_COLOR, color: [0.92, 0.48, 0.10] },
    foot: { mesh: duckMeshes.cone, texture: duckTextures.head, mapping: TREE_COLOR, color: [0.92, 0.48, 0.10] },
    eye: { mesh: duckMeshes.sphere, isEye: true },
};
const DUCK_SCALE = 0.5;
const ducks = [];
function addDuck(x, z, heading, mode) {
    const duck = createDuck(duckParts, [x, 0.8, z]);
    duck.heading = heading;
    duck.scale = DUCK_SCALE * duckRand(0.9, 1.1);

    const nodes = {};
    for (const name of ["body", "neck", "head", "tail", "legL", "legR", "shinL", "shinR", "footL", "footR"]) {
        nodes[name] = findNode(duck.body, name);
        nodes[name].angles = nodes[name].angles || [0, 0, 0];
    }

    const ai = {
        mode,
        target: [x, z],
        timer: duckRand(10, 30),
        stridePhase: duckRand(0, 6.28),
        dip: 0, dipTarget: 0, dipTimer: duckRand(1, 5),
        speedFactor: duckRand(0.85, 1.15),
        stuck: 0,
        holding: false,
        holdAfter: false,
        walkBlend: 1,
        eatTimer: 0,
        foodTarget: null
    };
    ducks.push({ duck, ai, nodes });
}
const DUCK_WATER_Y = -0.1;
const DUCK_GROUND_Y = 0.05;
const duckRand = (a, b) => a + Math.random() * (b - a);
addDuck(8, 0, 90, "swim");
addDuck(-7, 6, 200, "swim");
addDuck(0, -20, 0, "walk");
addDuck(-5, 6, 50, "swim");
addDuck(2, -20, 100, "walk");
function duckHeight(r, S) {
    const floating = DUCK_WATER_Y + 0.12 * S;
    const standing = DUCK_GROUND_Y + 0.75 * S;
    return floating + (standing - floating) * duckSmooth(14.4, 16.6, r);
}
function duckPoint(angle, rMin, rMax) {
    for (let i = 0; i < 20; i++) {
        const r = duckRand(rMin, rMax);
        const x = r * Math.cos(angle), z = r * Math.sin(angle);
        if (!lamps.some(l => Math.hypot(x - l.x, z - l.z) < 1.5)) return [x, z];
        angle += duckRand(-0.2, 0.2);
    }
    return [rMax * Math.cos(angle), rMax * Math.sin(angle)];
}

function findClosestAvailableDuck(food) {

    let candidates = [];

    for (const d of ducks) {

        // Skip ducks already approaching or eating food
        if (d.ai.foodTarget !== null) continue;

        if (d.ai.mode === "toFood" ||
            d.ai.mode === "eating") continue;

        if (d.ai.holding || d.ai.custom) continue;

        const p = d.duck.position;

        const distance = Math.hypot(
            food.x - p[0],
            food.z - p[2]
        );

        candidates.push({
            duck: d,
            distance: distance
        });

    }

    if (candidates.length === 0) return null;

    // Sort from closest to farthest
    candidates.sort((a, b) => a.distance - b.distance);

    const minDistance = candidates[0].distance;

    // Find ducks that are approximately equally close
    const tied = candidates.filter(c =>
        c.distance - minDistance <= FOOD_TIE_DISTANCE
    );

    // Randomly choose among equally close ducks
    const index = Math.floor(Math.random() * tied.length);

    return tied[index].duck;
}


function assignDuckFood() {

    if (snowing || iceAmount > 0) return;

    for (const food of duckFoodGroups) {

        // This food already belongs to another duck
        if (food.owner !== null) continue;

        const d = findClosestAvailableDuck(food);

        if (d === null) continue;

        // Assign ownership of this specific food group
        food.owner = d;

        const ai = d.ai;

        ai.foodTarget = food;
        ai.mode = "toFood";

        ai.target = [food.x, food.z];

        ai.custom = false;
        ai.holding = false;
        ai.holdAfter = false;

        ai.dipTarget = 0;
        ai.eatTimer = 0;
        ai.stuck = 0;
    }
}

function updateDuck(d, dt, t) {
    const duck = d.duck;
    const ai = d.ai;
    const duckNodes = d.nodes;

    const p = duck.position;
    const S = duck.scale;

    let r = Math.hypot(p[0], p[2]);
    let angle = Math.atan2(p[2], p[0]);
    let swimming = r < 14.5;

    // ----------------------------------
    // MOVEMENT AND ARRIVAL
    // ----------------------------------

    ai.timer -= dt;
    ai.stuck += dt;

    // Always calculate direction using the latest target
    let dx = ai.target[0] - p[0];
    let dz = ai.target[1] - p[2];

    let distance = Math.hypot(dx, dz);

    // Custom movement ending in a hold
    if (ai.custom && ai.holdAfter &&
        distance < 0.8 * S) {

        ai.custom = false;
        ai.holdAfter = false;
        ai.holding = true;

        ai.target = [p[0], p[2]];
    }

    const arrivalDistance =
        ai.mode === "toFood" ? 1.5 * S : 0.8 * S;

    const reachedTarget = distance < arrivalDistance;

    // Do not use the stuck timeout to trigger eating!
    const stuckTimeout =
        ai.mode !== "toFood" &&
        ai.mode !== "eating" &&
        ai.stuck > (ai.custom ? 120 : 12);

    if (!ai.holding && (reachedTarget || stuckTimeout)) {

        ai.stuck = 0;

        // Handle custom movement timeout
        if (ai.custom) {

            ai.custom = false;

            ai.mode = r < 14.5 ? "swim" : "walk";

            ai.timer = ai.mode === "swim"
                ? duckRand(20, 35)
                : duckRand(12, 20);
        }

        // Reached food
        if (ai.mode === "toFood") {

            ai.mode = "eating";

            ai.dipTarget = 1;
            ai.dipTimer = 0.8;
            ai.eatTimer = 0;
        }

        else if (ai.mode === "eating") {
            // Stay at food until finished
        }

        // Swimming
        else if (ai.mode === "swim") {

            if (ai.timer > 0) {

                ai.target = duckPoint(
                    angle + duckRand(-1, 1),
                    6,
                    11.5
                );

            } else {

                ai.mode = "toShore";

                ai.target = duckPoint(
                    angle + duckRand(-0.5, 0.5),
                    18.5,
                    18.5
                );
            }
        }

        // Going to shore
        else if (ai.mode === "toShore") {

            ai.mode = "walk";
            ai.timer = duckRand(12, 20);

            ai.target = duckPoint(
                angle + duckRand(-0.7, 0.7),
                17.5,
                22.5
            );
        }

        // Walking
        else if (ai.mode === "walk") {

            if (ai.timer > 0) {

                ai.target = duckPoint(
                    angle + duckRand(-0.7, 0.7),
                    17.5,
                    22.5
                );

            } else {

                ai.mode = "toPond";

                ai.target = duckPoint(
                    angle,
                    10,
                    10
                );
            }
        }

        // Returning to pond
        else {

            ai.mode = "swim";
            ai.timer = duckRand(20, 35);

            ai.target = duckPoint(
                angle + duckRand(-1, 1),
                6,
                11.5
            );
        }
    }

    // ----------------------------------
    // EATING BEHAVIOR
    // ----------------------------------

    if (ai.mode === "eating") {

        const food = ai.foodTarget;

        ai.eatTimer += dt;

        if (food !== null && ai.eatTimer >= 0.8) {

            ai.eatTimer = 0;

            let eaten = 0;

            // Only eat pellets belonging to this duck's food group
            for (let i = duckFoodPieces.length - 1; i >= 0; i--) {

                if (duckFoodPieces[i].groupId === food.id) {

                    duckFoodPieces.splice(i, 1);

                    eaten++;

                    if (eaten >= 4) break;
                }
            }

            ai.dipTarget = 1;
            ai.dipTimer = 0.4;
        }

        // Check whether this specific food group is finished
        const finished = food === null ||
            !duckFoodPieces.some(piece =>
                piece.groupId === food.id
            );

        if (finished) {

            duckFoodGroups = duckFoodGroups.filter(
                group => group !== food
            );

            ai.foodTarget = null;
            ai.dipTarget = 0;

            ai.mode = "swim";
            ai.timer = duckRand(20, 35);

            ai.target = duckPoint(
                angle + duckRand(-1, 1),
                6,
                11.5
            );
        }
    }

    // ----------------------------------
    // RECALCULATE TARGET DIRECTION
    // ----------------------------------

    dx = ai.target[0] - p[0];
    dz = ai.target[1] - p[2];

    distance = Math.hypot(dx, dz) || 1;

    // ----------------------------------
    // DUCK SEPARATION / COLLISION AVOIDANCE
    // ----------------------------------

    let rx = 0;
    let rz = 0;
    let closest = 0;

    if (ai.mode !== "eating" && !ai.holding) {

        for (const o of ducks) {

            if (o.duck === duck) continue;

            const ax = p[0] - o.duck.position[0];
            const az = p[2] - o.duck.position[2];

            const dist = Math.hypot(ax, az) || 0.001;
            const comfort = 3.5 * S;

            if (dist < comfort) {

                const w = (comfort - dist) / comfort;

                rx += (ax / dist - 0.6 * az / dist) * w;
                rz += (az / dist + 0.6 * ax / dist) * w;

                closest = Math.max(closest, w);
            }
        }
    }

    // ----------------------------------
    // HEADING
    // ----------------------------------

    const vx = dx / distance + 2.5 * rx;
    const vz = dz / distance + 2.5 * rz;

    duck.heading = (duck.heading % 360 + 360) % 360;

    const wanted = Math.atan2(vx, vz) / DUCK_RAD;

    const turn = ((wanted - duck.heading + 540) % 360) - 180;

    const maxTurn = (swimming ? 60 : 100) * dt;

    // Update heading only once
    if (!ai.holding && ai.mode !== "eating") {

        duck.heading += Math.max(
            -maxTurn,
            Math.min(maxTurn, turn)
        );
    }

    // ----------------------------------
    // SPEED AND POSITION
    // ----------------------------------

    let speed = (swimming ? 1.8 : 1.4) * S * ai.speedFactor;

    speed *= Math.max(0.15, 1 - Math.abs(turn) / 100);
    speed *= 1 - 0.7 * ai.dip;
    speed *= 1 - 0.6 * closest;

    if (ai.holding || ai.mode === "eating") {
        speed = 0;
    }

    const h = duck.heading * DUCK_RAD;

    p[0] += Math.sin(h) * speed * dt;
    p[2] += Math.cos(h) * speed * dt;

    // Prevent ducks from swimming through the fountain
    const r2 = Math.hypot(p[0], p[2]);
    const minRadius = 0.8;

    if (r2 < minRadius && r2 > 0.001) {
        p[0] *= minRadius / r2;
        p[2] *= minRadius / r2;
    }

    // Recalculate position-dependent values
    r = Math.hypot(p[0], p[2]);

    const land = duckSmooth(14.5, 16.0, r);

    swimming = r < 14.5;

    // ----------------------------------
    // WALKING ANIMATION
    // ----------------------------------

    ai.walkBlend += (
        (ai.holding ? 0 : 1) - ai.walkBlend
    ) * Math.min(1, dt * 4);

    const walking = land * ai.walkBlend;

    ai.stridePhase += (speed / S) * 6.0 * dt;

    const ph = ai.stridePhase;

    p[1] = duckHeight(r, S)
        + walking * 0.04 * S * Math.abs(Math.sin(ph))
        + (1 - land) * 0.02 * S * Math.sin(t * 2.2);

    for (const [side, offset] of [
        ["L", 0],
        ["R", Math.PI]
    ]) {

        const a = ph + offset;

        const hip = 32 * Math.sin(a) * walking;

        const knee = 45 * Math.max(0, -Math.cos(a)) * walking;

        duckNodes["leg" + side].angles[0] = hip;
        duckNodes["shin" + side].angles[0] = knee;
        duckNodes["foot" + side].angles[0] = -(hip + knee);
    }

    duckNodes.body.angles[2] =
        5 * Math.sin(ph) * walking
        + 1.5 * Math.sin(t * 1.8) * (1 - land);

    duckNodes.tail.angles[1] =
        10 * Math.sin(ph) * walking
        + 4 * Math.sin(t * 1.5);

    // ----------------------------------
    // NECK AND HEAD DIPPING
    // ----------------------------------

    if (ai.dipTarget === 1) {

        ai.dipTimer -= dt;

        if (ai.dipTimer <= 0) {
            ai.dipTarget = 0;
        }
    }

    ai.dip += (
        (ai.dipTarget - ai.dip) * Math.min(1, dt * 3)
    );

    const dipNeck = 125 + 25 * land;
    const billDown = 65 + 5 * land;

    const neck =
        25
        + (dipNeck - 25) * ai.dip
        + 3 * Math.sin(t * 1.7) * (1 - ai.dip);

    duckNodes.neck.angles[0] = neck;

    duckNodes.head.angles[0] =
        -neck + billDown * ai.dip;
}

function separateDucks() {
    for (let i = 0; i < ducks.length; i++) {
        for (let j = i + 1; j < ducks.length; j++) {
            const a = ducks[i].duck, b = ducks[j].duck;
            const minDist = 2.2 * (a.scale + b.scale) / 2;
            const dx = b.position[0] - a.position[0], dz = b.position[2] - a.position[2];
            const dist = Math.hypot(dx, dz) || 0.001;
            if (dist < minDist) {
                const push = (minDist - dist) / 2;
                a.position[0] -= dx / dist * push; a.position[2] -= dz / dist * push;
                b.position[0] += dx / dist * push; b.position[2] += dz / dist * push;
            }
        }
    }
}

function updateDucks(dt, t) {

    assignDuckFood();

    for (const d of ducks) {
        updateDuck(d, dt, t);
    }

    separateDucks();
}

function feedDucks(target) {
    const i = Math.floor(Math.random() * ducks.length);
    ducks[i].ai.mode = "toFood";
    ducks[i].ai.dipTarget = 1;
    ducks[i].dipTimer = 2;
    ducks[i].ai.target = [target.x, target.z];
    ducks[i].ai.custom = true;
    ducks[i].ai.stuck = 0;
}
function duckShelter(d, target) {
    d.ai.target = target;
    d.ai.dipTarget = 0;
    d.ai.custom = true;
    d.ai.holdAfter = true;
    d.ai.holding = false;
    d.ai.stuck = 0;
}
function duckRelease() {
    console.log("releasing ducks from shelter");
    for (const d of ducks) {
        const p = d.duck.position;
        d.ai.holding = false;
        d.ai.holdAfter = false;
        d.ai.custom = false;
        d.ai.mode = Math.hypot(p[0], p[2]) < 14.5 ? "swim" : "walk";
        d.ai.timer = d.ai.mode === "swim" ? duckRand(20, 35) : duckRand(12, 20);
        d.ai.target = [p[0], p[2]];
        d.ai.stuck = 0;
    }
}
function sendDucksToShelter() {
    duckFoodPieces.length = 0;
    duckFoodGroups.length = 0;

    for (const d of ducks) {

        d.ai.foodTarget = null;
        d.ai.dipTarget = 0;
        d.ai.eatTimer = 0;
        d.ai.mode = "walk";
    }
    duckShelter(ducks[0], [benches[0].x, benches[0].z]);
    duckShelter(ducks[1], [benches[1].x, benches[1].z]);
    duckShelter(ducks[2], [benches[2].x, benches[2].z]);
    duckShelter(ducks[3], [benches[3].x, benches[3].z]);
    duckShelter(ducks[4], [benches[4].x, benches[4].z]);
}

// Render loop
let lastTime = 0;
function render(time) {
  const t = time / 1000;
  const dt = Math.min(t - lastTime, 0.1);   // seconds since the last frame (capped if the tab was hidden)
  lastTime = t;
  updateDucks(dt, t);
  updateFountainRipples(t);
  // time of day: moves forward by itself, unless paused or the slider is being dragged
  if (timePlaying && !draggingTime) cycleTime = (cycleTime + dt) % CYCLE;
  updateSunAndMoon(cycleTime);
  updateTimeUI();
  updateWind(t);
  updateSky();
  updateFlight(dt);
  keepCameraAboveGround(); 
  updateCompass();
  // generate the shadow map from the light's perspective
  const lightSpaceMatrix = getLightSpaceMatrix();
  renderShadowMap(lightSpaceMatrix);
  console.log("Shadow pass error:", gl.getError());
  // render the scene from the camera's perspective
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // Send the light-space matrix to the main shader
    gl.uniformMatrix4fv(uLightSpaceMatrix, false, lightSpaceMatrix);
    // Bind the shadow map to texture unit 1
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, shadowMap.depthTexture);
    gl.uniform1i(uShadowMap, 1);
    // Restore texture unit 0 for regular textures
    gl.activeTexture(gl.TEXTURE0);
    // camera: spin and tilt around the scene, then (if dragged past level) look up
    const tilt = Math.max(dragRotX, MIN_TILT);
    const lookUp = Math.min(dragRotX - MIN_TILT, 0);       // 0, or negative when looking up
    rotation = multiply(rotateX(tilt), rotateY(dragRotY));   // spin around the vertical axis, then tilt down
    // orbit around `focus` instead of the middle: move the scene so the focus point is where the middle was
    // (view * rotation * translate(-focus) = view with an extra move of -(rotation * focus))
    const f = transformPoint(rotation, focus);
    view = multiply(rotateX(lookUp), translate(camX - f[0], camY - f[1], camZ - f[2]));
    cameraTurn = multiply(rotateX(lookUp), rotation);
    if (walking) {
        // first person: turn the world around the eye, then move the eye to the middle
        //   view * rotation = R * T(-eye), written as T(-(R * eye)) * R
        if (!obstacles) obstacles = getObstacles();
        updateWalker(walker, walkKeys, dt, obstacles);
        rotation = multiply(rotateX(walker.pitch), rotateY(walker.yaw));
        const e = transformPoint(rotation, walkerEye(walker));
        view = translate(-e[0], -e[1], -e[2]);
        cameraTurn = rotation;
    }
    drawSky(t);
    gl.uniformMatrix4fv(uProjection, false, projection);
    // update the lighting based on the sun and moon positions
    updateLighting();
    updateLamps();
    // Update procedural water
    gl.uniform1f(uTime, t);
    gl.uniform3f(uWaterColor,0.16, 0.32, 0.25);
    gl.useProgram(program);
    gl.uniform4fv(rippleUniform, rippleEvents);
    gl.activeTexture(gl.TEXTURE0);
    //   for (const { mesh, texture, animatedTexture, mapping, offset } of objects) {
    // Only show the sun during daytime

    // winter: snow builds up and the aspens lose their leaves; summer: the reverse.
    // Each changes by a small steady step every frame (dt / seconds), then is kept between 0 and 1.
    if (snowing) snowAmount += dt / SNOW_BUILD_SECONDS;
    else snowAmount -= dt / SNOW_MELT_SECONDS;

    // LEAVES and FLOWERS for each season
    const leavesBefore = leafAmount;
    if (season === "spring" || season === "summer") {
        leafAmount += dt / LEAF_GROW_SECONDS;                  // new green leaves come back one by one
        autumnAmount -= dt / LEAF_TURN_SECONDS;                // (and are green)
        if (season === "spring") bloomAmount += dt / BLOOM_SECONDS;   // flowers pop up at random
    } else if (season === "fall") {
        autumnAmount += dt / LEAF_TURN_SECONDS;                // turn yellow first...
        if (autumnAmount > 0.7) {
            // ...then drop: the stronger the wind, the faster they come off
            leafAmount -= dt / FALL_LEAF_SECONDS * (0.4 + 1.6 * WIND.strength);
        }
        bloomAmount -= dt / WITHER_SECONDS;
    } else {                                                 // winter: bare trees
        leafAmount -= dt / LEAF_FALL_SECONDS;
        bloomAmount -= dt / WITHER_SECONDS;
    }
    snowAmount = Math.min(1, Math.max(0, snowAmount));
    leafAmount = Math.min(1, Math.max(0, leafAmount));
    autumnAmount = Math.min(1, Math.max(0, autumnAmount));
    bloomAmount = Math.min(1, Math.max(0, bloomAmount));
    gl.uniform1f(uSnow, snowAmount);
    gl.uniform1f(uLeaves, leafAmount);
    gl.uniform1f(uAutumn, autumnAmount);
    dropFallingLeaves(leavesBefore - leafAmount);

    // POND: in winter the fountain winds down first, and the pond slowly freezes from the shore in.
    // In summer the ice melts, and the fountain starts again once the water is open.
    if (snowing) {
        fountainAmount -= dt / FOUNTAIN_FADE_SECONDS;
        iceAmount += dt / ICE_FREEZE_SECONDS;
    } else {
        iceAmount -= dt / ICE_MELT_SECONDS;
        if (iceAmount <= 0) fountainAmount += dt / FOUNTAIN_FADE_SECONDS;
    }
    iceAmount = Math.min(1, Math.max(0, iceAmount));
    fountainAmount = Math.min(1, Math.max(0, fountainAmount));
    gl.uniform1f(uIce, iceAmount);
    gl.uniform1f(uFountain, fountainAmount);

    // no snow settles under the house roof
    gl.uniform4f(uShelter, HOUSE_SHELTER.x0, HOUSE_SHELTER.z0, HOUSE_SHELTER.x1, HOUSE_SHELTER.z1);
    gl.uniform1f(uShelterY, HOUSE_SHELTER.roofBottom);
    gl.activeTexture(gl.TEXTURE0);
    for (const { mesh, texture, animatedTexture, mapping, offset } of objects) {

        // Hide celestial objects during overcast winter weather
        if (snowing && (mesh === sunMesh || mesh === moonMesh)) continue;

        // Normal day/night visibility
        if (mesh === sunMesh && !isDaytime) continue;
        if (mesh === moonMesh && isDaytime) continue;
        if (animatedTexture) updateAnimatedTexture(animatedTexture);
        // world-space model matrix for shadow calculation
        const cylinderTransform = mesh === fountainCylinderMesh
            ? multiply(translate(...offset), scale(0.15, 0.23, 0.15))
            : translate(...offset);

        gl.uniformMatrix4fv(uModel, false, cylinderTransform);
        // sun and moon is independent of the camera, so they don't rotate with it. The rest of the scene does rotate with the camera.
        if (mesh === sunMesh || mesh === moonMesh) {
            const model = multiply(cameraTurn, translate(...offset));
            gl.uniformMatrix4fv(uModelView, false, model);
        } else {
            let model;
            if (mesh === fountainCylinderMesh) {
                model = multiply(rotation,
                    multiply(translate(...offset), scale(0.15, 0.23, 0.15)));
            } else {
                model = multiply(rotation, translate(...offset));
            }
            gl.uniformMatrix4fv(uModelView, false, multiply(view, model));
        }
        gl.uniform1i(uMapping, mapping);
        gl.uniform1f(uSpecular, (mesh === mountainMesh || mesh === hillRingMesh) ? 0.0 : 1.0);   // rock is matte: no shiny highlights
        if (mesh === fountainDiskMesh || mesh === fountainCylinderMesh) {
            gl.uniform1f(uShadowStrength, 0.0);
        } else {
            gl.uniform1f(uShadowStrength, snowing ? 0.0 : 1.0);
        }
        if (mesh === pondRocksMesh) {
            gl.uniform3f(uColor, 0.34, 0.32, 0.29);
        }
        if (mesh === fountainCylinderMesh) {
            gl.uniform3f(uColor, 0.35, 0.38, 0.34);
        }
        if (mesh === pondMesh) {
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.depthMask(false);
        }

        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.bindVertexArray(mesh.vao);
        gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);

        if (mesh === pondMesh) {
            gl.depthMask(true);
            gl.disable(gl.BLEND);
        }
    }
  
  gl.uniform1f(uSpecular, 1.0);
  // trees and street lights (trees.js)
    //   drawPondRocks();
    drawForest(forest, treeParts, drawPart, WIND);
    drawDandelions(dandelions, flowerParts, drawPart, bloomAmount, WIND);   // spring flowers (daisies)
    if (walking) drawShoes(walker, shoeParts, drawPart);   // your own shoes (walking mode)
    drawLamps(lamps, treeParts, drawPart);
    drawBenches(benches, benchParts, drawPart);
    for (const d of ducks) drawDuck(d.duck, drawDuckPart);
    drawDuckEyes();
    drawDuckFood();
    drawStars(t);
    updateSmoke(t);
    drawSmoke();
    drawFountainStream(t);
    drawFountain(t);
    if(reflectionFrame++ % REFLECTION_UPDATE_EVERY === 0) updateReflectionCube(t);
    drawGlass();
    // particle systems (particles.js)
    if (snowing) {
        updateSnow(snow, dt, t, HOUSE_SHELTER, SMOKE.wind);
        drawParticles(snow);
    }
    // falling leaves: the same color as the leaves on the trees (green ... golden)
    updateFallingLeaves(fallingLeaves, dt, t, SMOKE.wind);
    const g = autumnAmount;
    fallingLeaves.color = [0.30 + 0.62 * g, 0.50 + 0.08 * g, 0.15 - 0.11 * g];
    drawParticles(fallingLeaves);
    requestAnimationFrame(render);
}
requestAnimationFrame(render);