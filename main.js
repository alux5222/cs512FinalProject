const VERTEX_SHADER = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
in vec3 aTangent;
in vec2 aTexCoord;

uniform mat4 uModelView;
uniform mat4 uProjection;

uniform mat4 uModel;
uniform mat4 uLightSpaceMatrix;
uniform float uTime;

out vec3 vPosition;
out vec3 vNormal;
out vec3 vTangent;
out vec2 vTexCoord;
out vec4 vLightSpacePosition;
out vec3 vWorldPos;   // world-space position (snow patches)

void main() {

  vec4 p = uModelView * vec4(aPosition, 1.0);
  vPosition = p.xyz;

  // Inverse transpose for potential non-uniform scalings
  mat3 mv = mat3(uModelView);
  vNormal = transpose(inverse(mv)) * aNormal;

  // normal offset: look up the shadow map a tiny step off the surface, toward the light,
  // so thin parts (leaves) do not shadow themselves in a blocky pattern
  vec3 worldPos = (uModel * vec4(aPosition, 1.0)).xyz;
  vec3 worldN = normalize(transpose(inverse(mat3(uModel))) * aNormal);
  if ((uLightSpaceMatrix * vec4(worldN, 0.0)).z > 0.0) worldN = -worldN;   // flip to face the light
  vLightSpacePosition = uLightSpaceMatrix * vec4(worldPos + worldN * 0.05, 1.0);
  vWorldPos = (uModel * vec4(aPosition, 1.0)).xyz;

  vTangent = mv * aTangent;
  vTexCoord = aTexCoord;
  gl_Position = uProjection * p;
}
`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec4 vLightSpacePosition;
in vec3 vWorldPos;
in vec3 vPosition;
in vec3 vNormal;
in vec3 vTangent;
in vec2 vTexCoord;

#define MAX_RIPPLES 17

uniform vec4 uRippleEvents[MAX_RIPPLES];
// x = impact X
// y = impact Z
// z = impact time
// w = impact strength

uniform highp sampler2DShadow uShadowMap;
uniform float uShadowStrength;
uniform vec3 uLightDir;
uniform sampler2D uTexture;
uniform int uMapping;  // 0 = bump mapping, 1 = normal mapping, 2 = solid color, 3 = animated texture, 4 = glowing color (lamps), 5 = aspen leaves, 6 = aspen bark
uniform vec3 uColor;   // used by modes 2 and 4
uniform float uSpecular;  // 1 = normal shine, 0 = matte (no highlights: the mountains)
uniform float uLightIntensity;
uniform float uTime;
uniform vec3 uWaterColor;

// added for moon and sun
uniform vec3 uLightColor;

// street lamps: point lights that turn on at night
const int NUM_LAMPS = 6;            // must match LAMP_ANGLES in trees.js
uniform vec3 uLampPos[NUM_LAMPS];   // bulb positions (camera space)
uniform vec3 uLampColor;            // warm yellow light
uniform float uLampStrength;        // 0 = off (day), 1 = fully on (night)

// WINTER: snow settles on everything that faces up
uniform float uSnow;                // 0 = no snow (summer) ... 1 = fully covered (winter)
uniform vec3 uUpDir;                // the world's "up" direction, in camera space
uniform float uLeaves;              // aspen leaves left on the trees: 1 = all (summer) ... 0 = bare (winter)
uniform float uAutumn;              // aspen leaf color: 0 = green (spring, summer) ... 1 = golden yellow (fall)
uniform vec4 uShelter;              // house footprint (x0, z0, x1, z1): no snow settles under the roof
uniform float uShelterY;            // ...below this height (the bottom of the roof)

// POND: freezing and the fountain
uniform float uIce;                 // 0 = open water ... 1 = frozen all the way to the middle
uniform float uFountain;            // 0 = fountain off ... 1 = fountain running (drives the ripples)

out vec4 fragColor;

const float bumpScale = 3.0;

// ---- snow helpers ----
float hash(vec2 p) {
    return fract(
        sin(dot(p, vec2(127.1, 311.7))) *
        43758.5453
    );
}

float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);

    vec2 u = f * f * (3.0 - 2.0 * f);

    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));

    return mix(
        mix(a, b, u.x),
        mix(c, d, u.x),
        u.y
    );
}
// How much snow sticks here (0..1).
//   facingUp: 1 = flat, 0 = wall.  amount: 0..1 (uSnow).  slopeK: how fast steep faces shed snow.
//   The noise makes uneven, patchy edges instead of one clean line.
//   amount 0: no snow at all.  ~0.15: first patches.  ~0.65: flat ground fully white.
//   1: fir cones and gentle mountain slopes covered too.
float snowCoverAt(vec3 pos, float facingUp, float amount, float slopeK) {
  float nz = vnoise(pos.xz * 0.35) * 0.6 + vnoise(pos.xz * 1.7 + pos.y) * 0.4;
  float s = amount * 1.9 - (1.0 - facingUp) * slopeK + (nz - 0.5) * 0.7 - 0.65;
  return smoothstep(0.0, 0.25, s);
}

// convert RGB to luminance (Rec._601 standard, https://en.wikipedia.org/wiki/Rec._601)
// or you can use a height map texture
float height(vec2 uv) {
  vec3 c = texture(uTexture, uv).rgb;
  return 1.0 - dot(c, vec3(0.299, 0.587, 0.114));
}


float calculateShadow(vec4 lightSpacePosition, vec3 N, vec3 L) {

    // Convert from clip space to normalized device coordinates
    vec3 projected = lightSpacePosition.xyz /
                     lightSpacePosition.w;

    // Convert from [-1, 1] to [0, 1]
    projected = projected * 0.5 + 0.5;

    // Outside the shadow map boundaries
    if (projected.x < 0.0 || projected.x > 1.0 ||
        projected.y < 0.0 || projected.y > 1.0 ||
        projected.z < 0.0 || projected.z > 1.0) {

        return 0.0;
    }

    float currentDepth = projected.z;

    // Prevent self-shadowing artifacts
    float bias = max(
        0.002 * (1.0 - dot(N, L)),
        0.0005
    );

    // Size of one pixel in the shadow map
    vec2 texelSize =
        1.0 / vec2(textureSize(uShadowMap, 0));

    float shadow = 0.0;

    // Percentage Closer Filtering (3x3)
    for (int x = -1; x <= 1; x++) {
        for (int y = -1; y <= 1; y++) {

            vec2 offset = vec2(x, y) * texelSize * 1.5;
            // sampler2DShadow: returns 1 if lit, 0 if in shadow (blended between texels)
            shadow += 1.0 - texture(
                uShadowMap,
                vec3(projected.xy + offset, currentDepth - bias)
            );
        }
    }

    // Average the nine shadow samples
    return shadow / 9.0;
}
// Light from the street lamps on a surface with normal N and diffuse color Kd
vec3 lampLightAt(vec3 N, vec3 Kd) {
  vec3 light = vec3(0.0);
  for (int i = 0; i < NUM_LAMPS; i++) {
    vec3 toLamp = uLampPos[i] - vPosition;
    float d = length(toLamp);
    float attenuation = 1.0 / (1.0 + 0.1 * d + 0.03 * d * d);
    light += uLampColor * Kd * max(dot(N, toLamp / d), 0.0) * attenuation;
  }
  return light;
}

float impactRipples(vec2 p, float t) {

    float rippleHeight = 0.0;
    float speed = 0.4;

    for (int i = 0; i < MAX_RIPPLES; i++) {

        vec4 event = uRippleEvents[i];

        float age = (t - event.z) * speed;

        // Allow ripples to live for 10 seconds
        if (age < 0.0 || age > 10.0) continue;

        float d = length(p - event.xy);

        // Slowly expanding circular wave
        float radius = 0.12 + age * 0.85;

        float ringDistance = d - radius;

        // Natural wave oscillation
        float wave = sin(ringDistance * 22.0);

        // Wider, softer ripple edges
        float ring = exp(-abs(ringDistance) * 4.0);

        // Very gradual energy loss
        float fade = exp(-age * 0.12);

        // Slowly disappear near the end
        float endFade = 1.0 - smoothstep(7.0, 10.0, age);

        // Gentle appearance after impact
        float startFade = smoothstep(0.0, 0.15, age);

        // Slightly reduce amplitude as the ripple expands
        float distanceFade = 1.0 / (1.0 + age * 0.25);

        rippleHeight +=
            wave *
            ring *
            fade *
            endFade *
            startFade *
            distanceFade *
            0.016 *
            event.w;
    }

    return rippleHeight;
}

float waterHeight(vec2 p, float t) {

    float h = 0.0;

    // Gentle background waves
    h += 0.015 * sin(
        dot(p, vec2(1.0, 0.5)) * 3.0 + t * 1.2
    );

    h += 0.010 * sin(
        dot(p, vec2(-0.7, 1.0)) * 4.5 + t * 1.7
    );

    // Central fountain ripples
    float centerDistance = length(p);

    float centerRipple = sin(
        centerDistance * 12.0 - t * 5.0
    );

    float centerFade = exp(-centerDistance * 1.5);

    h += centerRipple * 0.018 * centerFade * uFountain;   // no fountain, no ripples

    
    // Water impact zone around the fountain
    float impactRadius = 1.0;

    // Distance from the fountain center
    float irregularity =
        0.025 * sin(atan(p.y, p.x) * 7.0 + t * 0.8) +
        0.015 * sin(atan(p.y, p.x) * 11.0 - t * 0.5);

    float impactDistance =
        abs(centerDistance - impactRadius - irregularity);

    // Expanding circular impact waves
    float impactWave1 = sin(
        impactDistance * 35.0 - t * 9.0
    );

    float impactWave2 = sin(
        impactDistance * 55.0 - t * 12.0
    );

    float impactWave3 = sin(
        impactDistance * 75.0 - t * 15.0
    );

    // Combine waves at different frequencies
    float impactRipple =
        impactWave1 * 0.5 +
        impactWave2 * 0.3 +
        impactWave3 * 0.2;

    // Keep ripples concentrated around the impact zone
    float impactFade = exp(-impactDistance * 3.5);

    // Reduce wave strength toward the center and outer edges
    float impactStrength = smoothstep(0.0, 0.25, centerDistance);

    // Final impact ripple
    h += impactRipple *
         0.014 *
         impactFade *
         impactStrength *
         uFountain;

    // Ripples created by individual fountain droplets
    h += impactRipples(p, t);
    return h;
}
// Calculate animated water normals
vec3 calculateWaterNormal(vec2 uv, float time) {

    float e = 0.003;

    float hL = waterHeight(uv - vec2(e, 0.0), time);
    float hR = waterHeight(uv + vec2(e, 0.0), time);

    float hD = waterHeight(uv - vec2(0.0, e), time);
    float hU = waterHeight(uv + vec2(0.0, e), time);

    float dx = (hR - hL) / (2.0 * e);
    float dy = (hU - hD) / (2.0 * e);

    return normalize(vec3(-dx, -dy, 1.0));
}

void main() {
    // Glowing solid color for the lamp bulbs (no lighting yet)
    if (uMapping == 4) {
        fragColor = vec4(uColor, 1.0);
        return;
    }
    // Emissive texture for the sun
  if (uMapping == 3) {
      vec3 sun = texture(uTexture, vTexCoord).rgb;
      fragColor = vec4(sun * 1.4, 1.0);
      return;
  }
  // Tangent frame (T, B, N)
  vec3 N = normalize(vNormal);
  vec3 T = normalize(vTangent - dot(vTangent, N) * N);
  vec3 B = cross(N, T);
  mat3 TBN = mat3(T, B, N);
  vec3 baseColor;
  vec3 n;
  if (uMapping == 7) {
        // Animated water surface normals
        vec2 waterUV = (vTexCoord - vec2(0.5)) * 5.0;
        vec3 waterN = calculateWaterNormal(waterUV, uTime);

        // ICE: the pond freezes from the shore inward. fromCenter is 0 in the middle and 1 at the
        // shore; noise makes the ice edge ragged. As uIce goes 0 -> 1 the ice line moves inward.
        float fromCenter = length(vTexCoord - vec2(0.5)) * 2.0;
        float edge = fromCenter + (vnoise(vWorldPos.xz * 0.4) - 0.5) * 0.25;
        float iceLine = 1.2 - uIce * 1.4;
        float frozen = smoothstep(iceLine, iceLine + 0.05, edge);
        waterN = normalize(mix(waterN, vec3(0.0, 0.0, 1.0), frozen));   // ice is flat: no waves

        N = normalize(TBN * waterN);
        vec3 L = normalize(uLightDir);
        vec3 V = normalize(-vPosition);

        // Fresnel reflection
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 5.0);
        // Water diffuse lighting
        float diffuse = max(dot(N, L), 0.0);
        // Sunlight / moonlight reflection
        vec3 H = normalize(L + V);
        float specular = pow(max(dot(N, H), 0.0), 100.0);
        // Deep water color
        vec3 deepWater = uWaterColor;
        // Approximation of reflected sky color
        vec3 reflectedSky = mix(vec3(0.015, 0.025, 0.065),vec3(0.35, 0.60, 0.72),uLightIntensity);
        // Fresnel blending
        vec3 waterColor = mix(deepWater, reflectedSky, fresnel * 0.75);
        // Ambient lighting
        vec3 ambient = waterColor * 0.45;
        // Diffuse lighting
        vec3 diffuseLight = waterColor * uLightColor * diffuse * uLightIntensity;
        // Sharp reflective highlights
        vec3 specularLight = uLightColor * specular * uLightIntensity * 1.8;
        // Moonlight should produce softer highlights
        if (uLightIntensity < 0.3) {specularLight *= 0.35;}
        // Shadows
        float shadow = calculateShadow(vLightSpacePosition, N, L);
        shadow *= uShadowStrength;
        vec3 finalWater = ambient + (1.0 - shadow) * (diffuseLight + specularLight);

        // ICE look: pale blue-white with thin cracks, a soft shine, and snow on top in winter
        if (frozen > 0.0) {
          float crack = 1.0 - smoothstep(0.0, 0.03, abs(vnoise(vWorldPos.xz * 0.6) - 0.5));
          vec3 iceColor = mix(vec3(0.55, 0.70, 0.80), vec3(0.88, 0.94, 0.98),
                              clamp(crack * 0.7 + 0.3 * vnoise(vWorldPos.xz * 2.0), 0.0, 1.0));
          float iceSnow = snowCoverAt(vWorldPos, 1.0, uSnow * 0.9, 2.4);   // snow settles on the ice too
          iceColor = mix(iceColor, vec3(0.95, 0.97, 1.0), iceSnow);
          float iceDiff = max(dot(N, L), 0.0);
          float iceSpec = pow(max(dot(N, H), 0.0), 40.0) * 0.5 * (1.0 - iceSnow);
          vec3 iceLit = iceColor * (0.45 * (0.5 + 0.5 * uLightIntensity) + uLightColor * iceDiff * uLightIntensity * 0.8)
                      + uLightColor * iceSpec * uLightIntensity
                      + lampLightAt(N, 0.8 * iceColor) * uLampStrength;
          finalWater = mix(finalWater, iceLit, frozen);
        }
        fragColor = vec4(finalWater, 0.53);
        return;
    }
    // vec3 Ka = 0.2 * baseColor;
    // vec3 Kd = 0.8 * baseColor;
    // vec3 Ks = vec3(0.5);
    // float shininess = 32.0;
  if (uMapping == 0) {
    // Bump mapping: tilt the normal against the gradient of the height field
    vec2 du = vec2(1.0 / float(textureSize(uTexture, 0).x), 0.0);
    vec2 dv = vec2(0.0, 1.0 / float(textureSize(uTexture, 0).y));
    float dhdu = (height(vTexCoord + du) - height(vTexCoord - du)) * 0.5;
    float dhdv = (height(vTexCoord + dv) - height(vTexCoord - dv)) * 0.5;
    n = normalize(vec3(-bumpScale * dhdu, -bumpScale * dhdv, 1.0));
    baseColor = texture(uTexture, vTexCoord).rgb;
    } else if (uMapping == 2) {
    // Solid color (fir needles, lamp poles)
    n = vec3(0.0, 0.0, 1.0);
    baseColor = uColor;
  } else if (uMapping == 5) {
    // Aspen leaves: texCoord.x is a random number for each leaf (see createLeafCluster),
    // so every leaf gets its own shade of green.
    // WINTER: a leaf falls off when its random number is above uLeaves, so as uLeaves goes
    // from 1 to 0 the leaves drop one by one until the tree is bare (discard = draw nothing)
    if (vTexCoord.x >= uLeaves) discard;
    vec3 green = mix(vec3(0.20, 0.40, 0.12), vec3(0.45, 0.62, 0.20), vTexCoord.x);
    // FALL: the leaves turn golden yellow, each at its own moment (the ones that fall first turn first)
    vec3 gold = mix(vec3(0.85, 0.55, 0.06), vec3(1.0, 0.82, 0.22), vTexCoord.x);
    float start = 0.6 * (1.0 - vTexCoord.x);
    baseColor = mix(green, gold, smoothstep(start, start + 0.4, uAutumn));
    n = vec3(0.0, 0.0, 1.0);
  } else if (uMapping == 8) {

    // Sample the rock texture
    vec3 stone = texture(uTexture, vTexCoord).rgb;

    // Slightly warm natural stone color
    vec3 stoneTint = vec3(0.90, 0.87, 0.82);

    baseColor = stone * stoneTint;

    // Use the actual rock surface normals
    n = normalize(vNormal);

 } else if (uMapping == 12) {
    // Shoes: solid color
    baseColor = uColor;
    n = vec3(0.0, 0.0, 1.0);
  } else if (uMapping == 13) {
    // Lobo logo on the shoes: a picture with a see-through background (discard = draw nothing there)
    vec4 logo = texture(uTexture, vTexCoord);
    if (logo.a < 0.5) discard;
    baseColor = logo.rgb;
    n = vec3(0.0, 0.0, 1.0);
  } else {
    // Normal mapping: the texture stores the tangent-space normal in [0, 1]
    n = normalize(texture(uTexture, vTexCoord).rgb * 2.0 - 1.0);
    baseColor = vec3(0.85, 0.65, 0.3);
  }

  // SNOW COVER: snow sticks where the surface faces up (ground, roof, fir cones, mountain
  // slopes) and slides off steep faces (walls, trunks, cliffs).
  float facingUp = dot(normalize(vNormal), uUpDir);   // 1 = flat, 0 = wall
  float snowCover;
  if (uMapping == 5) {
    // leaves face every way; thin leaves catch snow on either side, a bit less overall
    snowCover = snowCoverAt(vWorldPos, abs(facingUp), uSnow * 0.8, 2.4) * 0.85;
  } else {
    snowCover = snowCoverAt(vWorldPos, facingUp, uSnow, 2.4);
  }
  // under the house roof (the floor inside) stays dry
  if (vWorldPos.x > uShelter.x && vWorldPos.x < uShelter.z &&
      vWorldPos.z > uShelter.y && vWorldPos.z < uShelter.w && vWorldPos.y < uShelterY) {
    snowCover = 0.0;
  }
  // no snow on your own shoes
  if (uMapping == 12 || uMapping == 13) snowCover = 0.0;
  // snow is a smooth white layer: it hides the color AND the bumps of the texture under it
  //   the snow is a little uneven (drifts): its brightness varies slightly from place to place
  float drift = 0.95 + 0.05 * vnoise(vWorldPos.xz * 0.8);
  baseColor = mix(baseColor, vec3(0.95, 0.97, 1.0) * drift, snowCover);
  n = normalize(mix(n, vec3(0.0, 0.0, 1.0), snowCover * 0.8));   // keep a hint of the bumps under the snow

  // snow bounces light around, so its shadows are lighter (more ambient light)
  vec3 Ka = mix(0.2, 0.45, snowCover) * baseColor;
  vec3 Kd = 0.8 * baseColor;
  vec3 Ks = vec3(0.5);
  float shininess = 08.0;

    N = normalize(TBN * n);
    vec3 L = normalize(uLightDir);
    vec3 V = normalize(-vPosition);
    vec3 R = reflect(-L, N);

    float diff = max(dot(N, L), 0.0);
    // Trees: soft lighting so parts facing away from the light don't go black.
    //   Leaves are thin, so light shows through from either side (abs).
    //   Aspen bark uses "half-Lambert": 0.5 + 0.5 * dot(N, L) instead of max(dot(N, L), 0).
    if (uMapping == 5) diff = 0.45 + 0.55 * abs(dot(N, L));
    if (uMapping == 6) diff = 0.5 + 0.5 * dot(N, L);
    float spec = pow(max(dot(V, R), 0.0), shininess);

    vec3 ambient = Ka * (0.5 + 0.5 * uLightIntensity);
    vec3 diffuse = uLightColor * Kd * diff * uLightIntensity;
    vec3 specular = uLightColor * Ks * spec * uLightIntensity * uSpecular;

    // STREET LAMPS: each bulb is a point light. Light gets weaker with distance (attenuation),
    // so every lamp lights a pool around itself.
    vec3 lampLight = vec3(0.0);
    for (int i = 0; i < NUM_LAMPS; i++) {
        vec3 toLamp = uLampPos[i] - vPosition;
        float d = length(toLamp);
        vec3 Ld = toLamp / d;
        float lampDiff = max(dot(N, Ld), 0.0);
        if (uMapping == 5) lampDiff = abs(dot(N, Ld));               // leaves: light from either side
        float attenuation = 1.0 / (1.0 + 0.1 * d + 0.03 * d * d);
        lampLight += uLampColor * Kd * lampDiff * attenuation;
    }
    float shadow = calculateShadow(vLightSpacePosition, N, L);
  // Reduce directional shadows during overcast weather
  shadow *= uShadowStrength;
  fragColor = vec4(ambient + (1.0 - shadow) * (diffuse + specular) + lampLight * uLampStrength, 1.0);
}
`;
// STAR Vertex Shader
const STAR_VERTEX_SHADER = `#version 300 es
in vec3 aPosition;
in float aSize;
in float aPhase;

uniform mat4 uModelView;
uniform mat4 uProjection;
uniform float uTime;

out float vBrightness;

void main() {
  gl_Position = uProjection * uModelView * vec4(aPosition, 1.0);

  gl_PointSize = aSize;

  // Twinkling animation
  vBrightness = 0.75 + 0.25 * sin(uTime * 2.0 + aPhase);
}
`;
// STAR Fragment Shader
const STAR_FRAGMENT_SHADER = `#version 300 es

precision mediump float;

in float vBrightness;

uniform float uVisibility;

out vec4 fragColor;

void main() {
  float dist = length(gl_PointCoord - vec2(0.5));

  if (dist > 0.5) {
    discard;
  }

  float glow = 1.0 - smoothstep(0.0, 0.5, dist);

  fragColor = vec4(vec3(0.9, 0.95, 1.0), glow * vBrightness * uVisibility);
}
`;

const SHADOW_VERTEX_SHADER = `#version 300 es

in vec3 aPosition;

uniform mat4 uLightSpaceMatrix;
uniform mat4 uModel;

void main() {
    gl_Position = uLightSpaceMatrix *
                  uModel *
                  vec4(aPosition, 1.0);
}
`;

const SHADOW_FRAGMENT_SHADER = `#version 300 es

precision highp float;

void main() {
    // Depth is automatically written by WebGL
}
`;

const SKY_VERTEX_SHADER = `#version 300 es

in vec3 aPosition;

uniform mat4 uModelView;
uniform mat4 uProjection;

out vec3 vDirection;

void main() {

    vDirection = aPosition;

    gl_Position = uProjection *
                  uModelView *
                  vec4(aPosition, 1.0);

    // Keep the sky at the farthest depth
    gl_Position.z = gl_Position.w;
}
`;

const SKY_FRAGMENT_SHADER = `#version 300 es

precision highp float;

in vec3 vDirection;

uniform float uDaylight;
uniform vec3 uSunDirection;
// cloud uniforms
uniform float uTime;
uniform float uCloudCoverage;
uniform float uCloudSpeed;
uniform float uWinter;

out vec4 fragColor;

// hash: a random number 0..1 for every grid cell; vnoise: smooth random values in between
float hash3D(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);    }

float noise3D(vec3 p) {

    vec3 i = floor(p);
    vec3 f = fract(p);

    vec3 u = f * f * (3.0 - 2.0 * f);

    // Eight corners of a cube
    float a = hash3D(i + vec3(0, 0, 0));
    float b = hash3D(i + vec3(1, 0, 0));
    float c = hash3D(i + vec3(0, 1, 0));
    float d = hash3D(i + vec3(1, 1, 0));

    float e = hash3D(i + vec3(0, 0, 1));
    float f1 = hash3D(i + vec3(1, 0, 1));
    float g = hash3D(i + vec3(0, 1, 1));
    float h = hash3D(i + vec3(1, 1, 1));

    return mix(
        mix(
            mix(a, b, u.x),
            mix(c, d, u.x),
            u.y
        ),
        mix(
            mix(e, f1, u.x),
            mix(g, h, u.x),
            u.y
        ),
        u.z
    );
}

float fbm3D(vec3 p) {

    float value = 0.0;
    float amplitude = 0.5;

    for (int i = 0; i < 5; i++) {

        value += amplitude * noise3D(p);

        p *= 2.0;
        amplitude *= 0.5;
    }

    return value;
}


void main() {
    vec3 direction = normalize(vDirection);
    // 0 at the horizon, 1 directly overhead
    float height = clamp(direction.y, 0.0, 1.0);
    // Summer and winter daytime colors
    vec3 dayHorizon = mix(vec3(0.75, 0.88, 0.98),vec3(0.20, 0.21, 0.25),uWinter);
    vec3 dayZenith = mix(vec3(0.10, 0.35, 0.75),vec3(0.12, 0.14, 0.18),uWinter);
    // Nighttime colors
    vec3 nightHorizon = mix(vec3(0.04, 0.06, 0.14), vec3(0.04, 0.05, 0.07),uWinter);
    vec3 nightZenith = mix(vec3(0.005, 0.01, 0.04),vec3(0.015, 0.02, 0.03),uWinter);
    // Sunrise and sunset colors
    vec3 sunsetHorizon = mix(vec3(1.0, 0.35, 0.08),vec3(0.48, 0.45, 0.43),uWinter);
    vec3 horizon = mix(nightHorizon,dayHorizon,uDaylight);
    vec3 zenith = mix(nightZenith,dayZenith,uDaylight);

    // Sunrise and sunset intensity
    float twilight = 1.0 - smoothstep(0.0, 0.35, abs(uSunDirection.y));
    // Concentrate sunset colors toward the sun
    float sunFacing = max(dot(direction, uSunDirection), 0.0);
    horizon = mix(horizon, sunsetHorizon, twilight * pow(sunFacing, 2.0));
    // Atmospheric gradient
    vec3 skyColor = mix(horizon,zenith,pow(height, 0.6));
    //make the winter sky darker
    float horizonDarkening = 1.0 - 0.60 * uWinter * (1.0 - height);
    skyColor *= horizonDarkening;

    // Only generate clouds above the horizon
    if (direction.y > -0.15) {

    float cloudScale = mix(4.0, 2.5, uWinter);

    vec3 cloudPosition = direction * cloudScale;

    // Animate the clouds using wind
    cloudPosition += vec3(
        uTime * uCloudSpeed,
        0.0,
        uTime * uCloudSpeed * 0.3
    );

    // Generate spherical cloud formations
    float cloudNoise = fbm3D(cloudPosition);

      // Convert noise into cloud formations
      float cloud = smoothstep(
          1.0 - uCloudCoverage,
          1.0 - uCloudCoverage + 0.15,
          cloudNoise
      );

    // Extend dome clouds toward the horizon
    float horizonCloudFade = mix(
        smoothstep(-0.05, 0.10, direction.y),  // Summer
        smoothstep(-0.15, -0.02, direction.y), // Winter
        uWinter
    );

    cloud *= horizonCloudFade;

      // Cloud colors
    vec3 dayCloudColor = mix(
        vec3(0.98, 0.98, 1.0),  //summer
        vec3(0.16, 0.18, 0.21), //cwinter
        uWinter
    );

    vec3 nightCloudColor = mix(
        vec3(0.06, 0.07, 0.12),
        vec3(0.025, 0.03, 0.045),
        uWinter
    );

    vec3 sunsetCloudColor = mix(
        vec3(1.0, 0.55, 0.3),
        vec3(0.40, 0.38, 0.37),
        uWinter
    );

      vec3 cloudColor = mix(
          nightCloudColor,
          dayCloudColor,
          uDaylight
      );

      // Warm cloud colors near sunrise and sunset
      cloudColor = mix(
          cloudColor,
          sunsetCloudColor,
          twilight * sunFacing * 0.8
      );

      // Simulate variations in cloud density
      cloudColor *= 0.75 + 0.25 * cloudNoise;

      // Blend clouds with atmospheric sky
      skyColor = mix(
          skyColor,
          cloudColor,
          cloud * mix(0.9, 1.0, uWinter)
      );
      // add some additional darkness during winter
    }
    
    skyColor *= mix(1.0, 0.75, uWinter);

    fragColor = vec4(skyColor, 1.0);
}
`;

const DUCK_EYE_VERTEX_SHADER = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;

uniform mat4 uModelView;
uniform mat4 uProjection;

out vec3 vPosition;
out vec3 vNormal;
out vec3 vLocal;

void main() {

  vec4 p = uModelView * vec4(aPosition, 1.0);
  vPosition = p.xyz;
  vNormal = mat3(uModelView) * aNormal;
  vLocal = normalize(aPosition);
  gl_Position = uProjection * p;
}
`;

const DUCK_EYE_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec3 vPosition;
in vec3 vNormal;
in vec3 vLocal;

uniform mat4 uCameraTurn;
uniform samplerCube uEnvMap;
uniform float uDaylight;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform float uLightStrength;

out vec4 fragColor;

const vec3 Ka = vec3(0.015, 0.011, 0.008);
const vec3 Ks = vec3(1.0, 1.0, 1.0);
const float shininess = 200.0;
const float highlightGain = 4.0;
const float reflectionGain = 2.0;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(-vPosition);
  vec3 R = reflect(-V, N);
  vec3 L = normalize(mat3(uCameraTurn)*uLightDir);

  float g = vLocal.z;
  float irisMask = smoothstep(0.7, 0.76, g);
  float pupilMask = smoothstep(0.92, 0.94, g);
  vec3 Kd = mix(vec3(0.045, 0.03, 0.022), vec3(0.28, 0.15, 0.05), irisMask);
  Kd = mix(Kd, vec3(0.0), pupilMask);

  vec3 base = Ka * (0.4 + 0.6 * uDaylight) + Kd * uLightColor * max(dot(N, L), 0.0) * uLightStrength;

  vec3 worldR = transpose(mat3(uCameraTurn))*R;
  vec3 environment = texture(uEnvMap, worldR).rgb;
  float frensel = 0.05 + 0.95 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 reflection = environment * frensel * reflectionGain;

  float glint = pow(max(dot(R, L), 0.0), shininess) * uLightStrength;
  vec3 highlight = Ks * uLightColor * glint * highlightGain;

  fragColor = vec4(base + reflection + highlight, 1.0);
}
`;

const GLASS_VERTEX_SHADER = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;

uniform mat4 uModelView;
uniform mat4 uProjection;

out vec3 vPosition;
out vec3 vNormal;

void main() {

  vec4 p = uModelView * vec4(aPosition, 1.0);
  vPosition = p.xyz;
  vNormal = mat3(uModelView) * aNormal;
  gl_Position = uProjection * p;
}
`;
const GLASS_FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec3 vPosition;
in vec3 vNormal;
uniform mat4 uCameraTurn;
uniform samplerCube uEnvMap;
uniform float uDaylight;
out vec4 fragColor;
void main() {
  vec3 N = normalize(vNormal);
  vec3 I = normalize(vPosition);
  if(dot(N, I) > 0.0) N=-N;
  vec3 R = reflect(I, N);
  vec3 worldR = transpose(mat3(uCameraTurn))*R;
  vec3 reflection = texture(uEnvMap, worldR).rgb;
  float frensel = pow(1.0 - max(dot(N, -I), 0.0), 4.0);
  vec3 tint = vec3(0.15, 0.2, 0.2) * (0.3+0.7*uDaylight);

  vec3 color = mix(tint, reflection, mix(0.8, 1.0, frensel));
  float alpha = mix(0.08, 0.95, frensel);
  fragColor = vec4(color, alpha);
}`;

const SMOKE_VERTEX_SHADER = `#version 300 es
in vec2 aCorner;
in vec3 aCenter;
in vec3 aParams;

uniform mat4 uView;
uniform mat4 uProjection;

out vec2 vUV;
out float vAge;
out float vSeed;

void main() {
  vec4 p = uView * vec4(aCenter, 1.0);
  p.xy += aCorner * aParams.x;
  vUV = aCorner;
  vAge = aParams.y;
  vSeed = aParams.z;
  gl_Position = uProjection * p;
}
`;
const SMOKE_FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 vUV;
in float vAge;
in float vSeed;
uniform vec3 uLightColor;
uniform float uLightStrength;
out vec4 fragColor;
void main() {
  float r = length(vUV);
  float angle = atan(vUV.y, vUV.x + 0.0001);
  float wobble = 0.10 * sin(3.0 * angle + vSeed * 6.28) + 0.07 * sin(5.0 * angle - vSeed * 9.0);
  float shape = 1.0 - smoothstep(0.25, 1.0, r + wobble);
  if(shape <= 0.0) discard;
  float fadeIn = smoothstep(0.0, 0.1, vAge);
  float fadeOut = 1.0 - smoothstep(0.35, 1.0, vAge);
  vec3 base = mix(vec3(0.3), vec3(0.78), vAge);
  vec3 light = mix(vec3(0.25, 0.28, 0.38), uLightColor, uLightStrength);
  fragColor = vec4(base*light, shape*fadeIn*fadeOut*0.55);
}`;
const FOUNTAIN_VERTEX_SHADER = `#version 300 es
precision highp float;
in float aParticleID;
uniform mat4 uModelView;
uniform mat4 uProjection;
uniform float uTime;
uniform float uStrength;   // 1 = full fountain ... 0 = off (winter): the arcs shrink as it winds down
out float vAlpha;

void main() {
    float id = aParticleID;
    // Distribute particles around the fountain
    float angle = id * 2.399963;
    // Alternate between central jet and outer sprays
    float sprayType = step(0.65, fract(id * 0.37));
    float lifetime = mix(1.7, 1.95, fract(id * 0.83));   // about the time a drop takes to fall back
    float t = mod(uTime * 0.9 + id * 0.13, lifetime);
    // Central stream
    float centralSpeed = 7.0;
    // Outer spray
    float spraySpeed = 5.0;
    float horizontalSpeed = mix(0.0, 3.5, sprayType) * (0.8 + 0.4 * fract(id * 0.61)) * uStrength;   // outer spray reaches ~6 units out
    float speed = 1.5 + fract(id * 0.37) * 2.0;
    // Gravity
    float y = 9.0 * uStrength * t - 4.9 * t * t;   // launched at 9 units/s: peaks about 4 units high
    // Outward movement
    float distance = horizontalSpeed * t;
    // Slightly curved spray trajectories
    float x = cos(angle) * distance;
    float z = sin(angle) * distance;
    // Slight horizontal turbulence
    x += 0.08 * sin(t * 5.0 + id * 2.0);
    z += 0.08 * cos(t * 4.0 + id * 1.5);
    // Hide droplets below the water
    if (y < 0.0) {
        y = -100.0;
    }
    vec3 position = vec3(x, y, z);
    vec4 viewPosition = uModelView * vec4(position, 1.0);
    gl_Position = uProjection * viewPosition;
    // Larger particles near the camera
    gl_PointSize = clamp(250.0 / max(-viewPosition.z, 1.0), 2.0, 16.0);   // ~6 px from the default camera
    vAlpha = (1.0 - smoothstep(0.0, lifetime, t)) * uStrength;
}`;
const FOUNTAIN_FRAGMENT_SHADER = `#version 300 es
precision highp float;
in float vAlpha;
out vec4 fragColor;
void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    uv.y *= 1.7;
    float dist = length(uv);
    if (dist > 0.5) discard;
    // Soft, translucent edges
    float center = 1.0 - smoothstep(0.0, 0.3, dist);
    float edge = 1.0 - smoothstep(0.15, 0.5, dist);
    // Pale, nearly transparent water
    vec3 waterColor = mix(
    vec3(0.85, 0.93, 0.97),
    vec3(1.0, 1.0, 1.0),
    center
);

    float alpha = edge * vAlpha * 0.7;
    fragColor = vec4(waterColor, alpha);
}`;
const FOUNTAIN_STREAM_VERTEX_SHADER = `#version 300 es
precision highp float;
uniform mat4 uModelView;
uniform mat4 uProjection;
uniform float uTime;
uniform float uStrength;   // the stream gets shorter as the fountain turns off
out float vAcross;
out float vHeight;
void main() {
    // Six vertices form a camera-facing vertical strip
    vec2 corners[6] = vec2[6](
        vec2(-1.0, 0.0),
        vec2( 1.0, 0.0),
        vec2(-1.0, 1.0),
        vec2(-1.0, 1.0),
        vec2( 1.0, 0.0),
        vec2( 1.0, 1.0)
    );
    vec2 corner = corners[gl_VertexID];
    float height = corner.y * 4.2 * uStrength;
    // Narrower toward the top
    float width = mix(0.30, 0.07, corner.y);
    // Subtle stream movement
    float wobble = sin(corner.y * 8.0 - uTime * 5.0) * 0.04 * corner.y;
    vec4 position = uModelView * vec4(0.0, height, 0.0, 1.0);
    // Offset horizontally in camera space
    position.x += corner.x * width + wobble;
    gl_Position = uProjection * position;
    vAcross = corner.x;
    vHeight = corner.y;
}`;
const FOUNTAIN_STREAM_FRAGMENT_SHADER = `#version 300 es
precision highp float;
in float vAcross;
in float vHeight;
out vec4 fragColor;
void main() {
    // Soft transparent edges
    float edge = 1.0 - smoothstep(0.25, 1.0, abs(vAcross));
    // Narrow, subtle central highlight
    float highlight = exp(-vAcross * vAcross * 12.0);
    // Lower overall opacity
    float alpha = edge * (0.12 + highlight * 0.22);
    // Fade near the top
    alpha *= 1.0 - 0.3 * vHeight;
    // Light blue-white water
    vec3 waterColor = mix(
        vec3(0.72, 0.86, 0.93),
        vec3(1.0, 1.0, 1.0),
        highlight
    );
    fragColor = vec4(waterColor, alpha);
}`;
// PARTICLES (snow, and later the fountain): every particle is drawn as a point (gl.POINTS),
// a soft round dot
const PARTICLE_VERTEX_SHADER = `#version 300 es
in vec3 aPosition;
uniform mat4 uModelView;
uniform mat4 uProjection;
uniform float uPointSize;
void main() {
  vec4 p = uModelView * vec4(aPosition, 1.0);
  gl_Position = uProjection * p;
  gl_PointSize = uPointSize / -p.z;     // closer particles are bigger
}`;
const PARTICLE_FRAGMENT_SHADER = `#version 300 es
precision mediump float;
uniform vec3 uColor;        // white for snow, light blue for water...
uniform float uBrightness;  // darker at night
out vec4 fragColor;
void main() {
  float d = length(gl_PointCoord - vec2(0.5));   // distance from the middle of the point
  if (d > 0.5) discard;                          // cut the square point into a circle
  fragColor = vec4(uColor * uBrightness, 1.0 - d * 2.0);   // see-through at the edge
}`;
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
const program = createProgram(VERTEX_SHADER,FRAGMENT_SHADER);
const starProgram = createProgram(STAR_VERTEX_SHADER,STAR_FRAGMENT_SHADER);
const shadowProgram = createProgram(SHADOW_VERTEX_SHADER,SHADOW_FRAGMENT_SHADER);
const skyProgram = createProgram(SKY_VERTEX_SHADER,SKY_FRAGMENT_SHADER);
const duckEyeProgram = createProgram(DUCK_EYE_VERTEX_SHADER,DUCK_EYE_FRAGMENT_SHADER);
const glassProgram = createProgram(GLASS_VERTEX_SHADER,GLASS_FRAGMENT_SHADER);
const smokeProgram = createProgram(SMOKE_VERTEX_SHADER, SMOKE_FRAGMENT_SHADER);
const particleProgram = createProgram(PARTICLE_VERTEX_SHADER,PARTICLE_FRAGMENT_SHADER);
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
const uTime = gl.getUniformLocation(program,"uTime");
const uWaterColor = gl.getUniformLocation(program,"uWaterColor");
const starUniforms = {uModelView: gl.getUniformLocation(starProgram, "uModelView"),uProjection: gl.getUniformLocation(starProgram, "uProjection"),uTime: gl.getUniformLocation(starProgram, "uTime"),uVisibility: gl.getUniformLocation(starProgram, "uVisibility")};
const shadowUniforms = {uLightSpaceMatrix: gl.getUniformLocation(shadowProgram, "uLightSpaceMatrix"),uModel: gl.getUniformLocation(shadowProgram, "uModel")};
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
const fountainProgram = createProgram(FOUNTAIN_VERTEX_SHADER,FOUNTAIN_FRAGMENT_SHADER);
const fountainStreamProgram = createProgram(
    FOUNTAIN_STREAM_VERTEX_SHADER,
    FOUNTAIN_STREAM_FRAGMENT_SHADER
);
const fountainStreamUniforms = {
    uModelView: gl.getUniformLocation(fountainStreamProgram, "uModelView"),
    uProjection: gl.getUniformLocation(fountainStreamProgram, "uProjection"),
    uTime: gl.getUniformLocation(fountainStreamProgram, "uTime" ),
    uStrength: gl.getUniformLocation(fountainStreamProgram, "uStrength")
};
const fountainUniforms = {uModelView: gl.getUniformLocation(fountainProgram, "uModelView"),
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
    gl.bufferData(gl.ARRAY_BUFFER,particles,gl.STATIC_DRAW);
    const location = gl.getAttribLocation(fountainProgram, "aParticleID");
    gl.vertexAttribPointer(location, 1, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(location);
    gl.bindVertexArray(null);
    return {vao,count};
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
        gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
        gl.vertexAttribPointer(location,size,gl.FLOAT,false,0,0);
        gl.enableVertexAttribArray(location);
    }
    bind("aPosition", starData.positions, 3);
    bind("aSize", starData.sizes, 1);
    bind("aPhase", starData.phases, 1);
    gl.bindVertexArray(null);
    return {vao: vao,count: starData.count};
}
function createShadowMap(size) {
    const framebuffer = gl.createFramebuffer();
    const depthTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, depthTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24,size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    // LINEAR + compare mode: the GPU compares 4 neighbouring depths and blends the results,
    // so shadow edges are smooth instead of blocky squares
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D, depthTexture, 0);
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
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0, 100, 200, 255]));
    // Texture parameters
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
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
    return {texture: texture,video: video,lastTime: -1};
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
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,video);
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
const pondRocksMesh = createMesh(createPondRocks(PondRadius-0.5, PondRadius-0.5, 200));
const mountainMesh = createMesh(createMountain(300, 30, 220));
const hillRingMesh = createMesh(createHillRing(146, 175, 260, 256, 40));   // starts inside the ground edge (150)
const sunMesh = createMesh(createSphere(100,23.5));
const moonMesh = createMesh(createSphere(100,23.5));
const starMesh = createStarMesh(createStars(2500, 700));
const skyMesh = createMesh(createSphere(64, 900));
const benchMesh = createMesh(createCube());
const duckFoodMesh = createMesh(createSphere(6,1.0));
const fountainDiskMesh = createMesh(createDisk(PondRadius,128));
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

const buildings =[
    {house: house1, offset: HOUSE_OFFSET[0]},
    {house: house2, offset: HOUSE_OFFSET[1]},
    {house: house2, offset: HOUSE_OFFSET[2]},
    {house: house4, offset: HOUSE_OFFSET[3]},
    {house: house4, offset: HOUSE_OFFSET[4]},
    {house: house3, offset: HOUSE_OFFSET[5]},
    {house: house3, offset: HOUSE_OFFSET[6]},
    {house: house3, offset: HOUSE_OFFSET[7]},
    {house: house4, offset: HOUSE_OFFSET[8]},
    {house: house4, offset: HOUSE_OFFSET[9]},
    {house: house5, offset: HOUSE_OFFSET[10]},
    {house: house2, offset: HOUSE_OFFSET[11]},
    {house: house2, offset: HOUSE_OFFSET[12]},
    {house: house4, offset: HOUSE_OFFSET[13]},
    {house: house4, offset: HOUSE_OFFSET[14]},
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

for(const building of buildings)
{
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

    if(building.house.width == 20 && building.house.depth == 30)
    {
        wallTexture = loadTexture("images/wall.webp");
        roofTexture = loadTexture("images/roof.avif");
        floorTexture = loadTexture("images/floor.avif");
    }
    else if(building.house.width == 30 && building.house.depth == 40)
    {
        wallTexture = loadTexture("images/wall_2.avif");
        roofTexture = loadTexture("images/roof_2.jfif");
        floorTexture = loadTexture("images/floor_2.jfif");
    }
    else if(building.house.width == 40 && building.house.depth == 40)
    {
        wallTexture = loadTexture("images/wall_5.webp");
        roofTexture = loadTexture("images/roof_5.jfif");
        floorTexture = loadTexture("images/floor_5.jfif");
    }
    else if(building.house.width == 25 && building.house.depth == 50)
    {
        wallTexture = loadTexture("images/wall_4.jpg");
        roofTexture = loadTexture("images/roof_4.jfif");
        floorTexture = loadTexture("images/floor_4.jfif");
    }
    else if(building.house.width == 50 && building.house.depth == 25)
    {
        wallTexture = loadTexture("images/wall_3.jfif");
        roofTexture = loadTexture("images/roof_3.jfif");
        floorTexture = loadTexture("images/floor_3.jfif");
    }
    else
    {
        wallTexture = loadTexture("images/wall.webp");
        roofTexture = loadTexture("images/roof.avif");
        floorTexture = loadTexture("images/floor.avif");
    }

    objects.push({ mesh: wallMesh, texture: wallTexture, mapping: BUMP_MAPPING, offset: OFFSET });
    objects.push({ mesh: floorMesh, texture: floorTexture, mapping: BUMP_MAPPING, offset: OFFSET });
    objects.push({ mesh: roofMesh, texture: roofTexture, mapping: BUMP_MAPPING, offset: OFFSET });
    objects.push({ mesh: chimneyMesh, texture: wallTexture, mapping: BUMP_MAPPING, offset: OFFSET });
    objects.push({ mesh: flueMesh, texture: flueTexture, mapping: BUMP_MAPPING, offset: OFFSET });
    
    glassObjects.push({mesh: glassMesh, offset: OFFSET});
}
// ---------- Tree parts (trees.js builds the trees and street lights out of these) ----------
const TREE_COLOR = 2, GLOW_COLOR = 4, ASPEN_LEAVES = 5, ASPEN_BARK = 6;
const coneMesh = createMesh(createCone(24, 2));
const branchMesh = createMesh(createCylinder(16, 1));
const ballMesh = createMesh(createSphere(10, 1));
const aspenBarkTexture = loadTexture("images/aspen_bark.jpg");
const firBarkTexture = loadTexture("images/fir_bark.jpg");

const treeParts = {
  aspenTrunk:  { mesh: branchMesh, texture: aspenBarkTexture, mapping: ASPEN_BARK,   color: [1, 1, 1] },
  aspenBranch: { mesh: branchMesh, texture: aspenBarkTexture, mapping: ASPEN_BARK,   color: [1, 1, 1] },
  // three different leaf crowns (random leaves), so the aspens don't all look the same
  aspenCrowns: [
    { mesh: createMesh(createLeafCluster(750, 1.3, 2.3, 1.3)), texture: aspenBarkTexture, mapping: ASPEN_LEAVES, color: [1, 1, 1] },
    { mesh: createMesh(createLeafCluster(750, 1.3, 2.3, 1.3)), texture: aspenBarkTexture, mapping: ASPEN_LEAVES, color: [1, 1, 1] },
    { mesh: createMesh(createLeafCluster(750, 1.3, 2.3, 1.3)), texture: aspenBarkTexture, mapping: ASPEN_LEAVES, color: [1, 1, 1] }
  ],
  firTrunk:    { mesh: branchMesh, texture: firBarkTexture,   mapping: BUMP_MAPPING, color: [1, 1, 1] },
  firNeedles:  { mesh: coneMesh,   texture: firBarkTexture,   mapping: TREE_COLOR,   color: [0.12, 0.30, 0.16] },
  lampPole:    { mesh: branchMesh, texture: firBarkTexture,   mapping: TREE_COLOR,   color: [0.15, 0.20, 0.17] },
  lampGlow:    { mesh: ballMesh,   texture: firBarkTexture,   mapping: GLOW_COLOR,   color: [1.0, 0.97, 0.85] }
};

const forest = createForest();
const lamps = createLamps();
const benches = createBenches();

// ---------- Spring flowers (white daisies like the spring icon, see trees.js) ----------
const dandelions = createDandelions(250, forest);
const flowerParts = {
  stem:  { mesh: branchMesh, texture: firBarkTexture, mapping: TREE_COLOR, color: [0.20, 0.42, 0.12] },
  leaf:  { mesh: ballMesh,   texture: firBarkTexture, mapping: TREE_COLOR, color: [0.42, 0.68, 0.30] },  // icon green
  head:  { mesh: ballMesh,   texture: firBarkTexture, mapping: TREE_COLOR, color: [0.96, 0.72, 0.20] },  // icon yellow
  petal: { mesh: ballMesh,   texture: firBarkTexture, mapping: TREE_COLOR, color: [0.97, 0.97, 0.95] }   // white
};

// ---------- Shoe parts (walking mode, see player.js) ----------
const SHOE = 12, SHOE_LOGO = 13;
const cubeMesh = createMesh(createCube());
const loboTexture = loadTexture("images/lobo.png");
const shoeParts = {
  sole:  { mesh: cubeMesh, texture: loboTexture, mapping: SHOE,      color: [0.92, 0.92, 0.90] },   // white
  upper: { mesh: cubeMesh, texture: loboTexture, mapping: SHOE,      color: [0.73, 0.05, 0.18] },   // Lobo cherry red
  toe:   { mesh: ballMesh, texture: loboTexture, mapping: SHOE,      color: [0.73, 0.05, 0.18] },
  heel:  { mesh: cubeMesh, texture: loboTexture, mapping: SHOE,      color: [0.62, 0.63, 0.64] },   // silver
  lace:  { mesh: cubeMesh, texture: loboTexture, mapping: SHOE,      color: [0.95, 0.95, 0.95] },
  logo:  { mesh: createMesh(createDecal()), texture: loboTexture, mapping: SHOE_LOGO, color: [1, 1, 1] }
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
const HOUSE_SHELTER = { x0: HOUSE_OFFSET[0][0] - 11, x1: HOUSE_OFFSET[0][0] + 11,
                        z0: HOUSE_OFFSET[0][2] - 16, z1: HOUSE_OFFSET[0][2] + 16,
                        roofBottom: 0.3 + 10, roofTop: 0.3 + 10 + 0.4 };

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
  if(snowing)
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
    case "w": case "arrowup":    walkKeys.forward = down; break;
    case "s": case "arrowdown":  walkKeys.back = down; break;
    case "a": case "arrowleft":  walkKeys.left = down; break;
    case "d": case "arrowright": walkKeys.right = down; break;
    case "shift":                walkKeys.run = down; break;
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

    gl.uniform3fv(uLightDir,transformPoint(cameraTurn, lightPosition));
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
    const lightProjection = orthographic(-80, 80,-80, 80,0.1, 300);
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
    gl.uniform1f(skyUniforms.uWinter,snowing ? 1.0 : 0.0);

    // Increase cloud coverage during winter
    gl.uniform1f(skyUniforms.uCloudCoverage,snowing ? 0.98 : 0.55);

    // Clouds move with the shared wind (stronger in winter, see updateWind)
    gl.uniform1f(skyUniforms.uCloudSpeed, 0.01 + 0.06 * WIND.strength);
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
    gl.drawArrays(gl.POINTS,0,starMesh.count);
    // Restore WebGL settings
    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    // Return to the original shader
    gl.useProgram(program);
}
// function drawGlass(){

const eyeQueue = [];
function drawDuckPart(part, model)
{
    if(part.isEye)
    {
        eyeQueue.push({part, model});
        return;
    }
    drawPart(part, model);
}

function drawDuckEyes()
{
    if(eyeQueue.length === 0)
        return;

    gl.useProgram(duckEyeProgram);
    gl.uniformMatrix4fv(duckEyeUniforms.uProjection, false, projection);
    gl.uniformMatrix4fv(duckEyeUniforms.uCameraTurn, false, cameraTurn);
    gl.uniform1f(duckEyeUniforms.uDaylight, getDaylight());

    const lightPosition = isDaytime? sunPosition : moonPosition;
    const lightLength = Math.hypot(...lightPosition);
    gl.uniform3fv(duckEyeUniforms.uLightDir, lightPosition.map(v => v / lightLength));
    gl.uniform3fv(duckEyeUniforms.uLightColor, isDaytime? [1, 0.95, 0.8] : [0.45, 0.55, 0.85]);
    gl.uniform1f(duckEyeUniforms.uLightStrength, isDaytime? getDaylight() : 0.18*Math.min(1.0, moonPosition[1]/20));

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
function drawGlass()
{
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
const smokeData = new Float32Array(SMOKE_MAX*6);

const smoke = {
    particles: [],
    emitters: [],
    lastTime: null,
    vao: gl.createVertexArray(),
    buffer: gl.createBuffer(),
};

function initiateSmoke()
{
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

for(const top of house1.chimneyTops)
{
    smoke.emitters.push({
        position: [top[0]+HOUSE_OFFSET[0][0], top[1]+HOUSE_OFFSET[0][1], top[2]+HOUSE_OFFSET[0][2]],
        carry: Math.random(),
    });
}

const smokeRand = (a,b) => a + Math.random() * (b-a);

function updateSmoke(t)
{
    const dt = smoke.lastTime === null? 0: Math.min(t-smoke.lastTime, 0.05);
    smoke.lastTime = t;
    if(dt === 0) return;

    for(const emitter of smoke.emitters)
    {
        emitter.carry += SMOKE.rate * dt;
        while(emitter.carry >= 1 && smoke.particles.length < SMOKE_MAX)
        {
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

    for(let i = smoke.particles.length-1; i>=0; i--)
    {
        const p = smoke.particles[i];
        p.age += dt;
        if(p.age >= p.life)
        {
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
    gl.uniformMatrix4fv(fountainUniforms.uProjection,false, projection);
    // Fountain is positioned at the pond center
    const fountainModel = translate(0, 0, 0);
    gl.uniformMatrix4fv(fountainUniforms.uModelView,false,multiply(view,multiply(rotation, fountainModel)));
    gl.uniform1f(fountainUniforms.uTime, t);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.bindVertexArray(fountainParticles.vao);
    gl.drawArrays(gl.POINTS,0, fountainParticles.count);
    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.useProgram(program);
}
function drawFountainStream(t) {
    if (fountainAmount <= 0.0) return;
    gl.useProgram(fountainStreamProgram);
    gl.uniform1f(fountainStreamUniforms.uStrength, fountainAmount);
    gl.uniformMatrix4fv(fountainStreamUniforms.uProjection,false,projection);
    const model = translate(0, -0.1, 0);
    gl.uniformMatrix4fv(fountainStreamUniforms.uModelView,false,multiply(view,multiply(rotation, model)));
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
        x,0,0,0,
        0,y,0,0,
        0,0,z,0,
        0,0,0,1
    ];
}
const ROCK_COLOR = [0.62, 0.48, 0.32];
function drawPondRocks() {
    gl.uniformMatrix4fv(uModel, false, translate(0, 0, 0));
    gl.uniformMatrix4fv(uModelView,false,multiply(view, multiply(rotation, translate(0, 0, 0))));
    gl.uniform1i(uMapping, 2);
    gl.uniform3fv(uColor, ROCK_COLOR);
    gl.bindVertexArray(pondRocksMesh.vao);
    gl.drawElements(gl.TRIANGLES,pondRocksMesh.count,gl.UNSIGNED_SHORT,0);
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
const reflection = {texture: gl.createTexture(),framebuffer: gl.createFramebuffer(),depth: gl.createRenderbuffer(),};
function initiateReflection(){
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, reflection.texture);
    for(let i=0; i<6; i++)
    gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X+i, 0, gl.RGBA8, REFLECTION_SIZE, REFLECTION_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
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
function updateReflectionCube(t){
  const saved = {view, rotation, cameraTurn, projection};
  gl.bindFramebuffer(gl.FRAMEBUFFER, reflection.framebuffer);
  gl.viewport(0, 0, REFLECTION_SIZE, REFLECTION_SIZE);
  gl.enable(gl.DEPTH_TEST);
  gl.depthMask(true);
  for(let face=0; face<6; face++){
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X+face, reflection.texture, 0);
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
    for(const {mesh, texture, mapping, offset} of objects){
      if(houseMeshes.has(mesh)) continue;
      if(mesh === sunMesh && !isDaytime) continue;
      if(mesh === moonMesh && isDaytime) continue;
      gl.uniformMatrix4fv(uModel, false, translate(...offset));
      if(mesh === sunMesh || mesh === moonMesh){
        gl.uniformMatrix4fv(uModelView, false, multiply(cameraTurn, translate(...offset)));
      }else{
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
  ({view, rotation, cameraTurn, projection} = saved);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.bindVertexArray(null);
}

const DUCK_RAD = Math.PI/180;
const duckScale = (x, y, z) => [x,0,0,0, 0,y,0,0, 0,0,z,0, 0,0,0,1];
const duckRotx = a => {const c = Math.cos(a), s = Math.sin(a); return [1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1];};
const duckRotY = a => {const c = Math.cos(a), s = Math.sin(a); return [c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1];};
const duckRotZ = a => {const c = Math.cos(a), s = Math.sin(a); return [c,s,0,0, -s,c,0,0, 0,0,1,0, 0,0,0,1];};

function drawDuckNode(node, parentWorld, draw)
{
    const {part, joint = [0,0,0], angles = [0,0,0], offset = [0,0,0], tilt = [0,0,0], scale = [1,1,1], children = []} = node;

    const jointMatrix = multiply(translate(...joint),
                        multiply(duckRotZ(angles[2]*DUCK_RAD), 
                        multiply(duckRotY(angles[1]*DUCK_RAD), duckRotx(angles[0]*DUCK_RAD))));
    
    const world = multiply(parentWorld, jointMatrix);

    if(part)
    {
        const shape = multiply(translate(...offset),
                      multiply(duckRotZ(tilt[2]*DUCK_RAD), 
                      multiply(duckRotY(tilt[1]*DUCK_RAD), 
                      multiply(duckRotx(tilt[0]*DUCK_RAD), duckScale(...scale)))));
        draw(part, multiply(world, shape));
    }

    for(const child of children)
        drawDuckNode(child, world, draw);
}

function drawDuck(duck, draw)
{
    const root = multiply(translate(...duck.position),
                 multiply(duckRotY(duck.heading*DUCK_RAD), duckScale(duck.scale, duck.scale, duck.scale)));
    drawDuckNode(duck.body, root, draw);
}

function findNode(node, name)
{
    if(node.name === name)
        return node;
    for(const child of node.children || [])
    {
        const found = findNode(child, name);
        if(found)
            return found;
    }
    return null;
}

const duckMix = (a, b, t) => a.map((v,i) => v+(b[i]-v)*t);
const duckSmooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function createDuckTexture(colorAt, scaleSize = 16)
{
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
    cylinder: createMesh(createCylinder(16,1)),
    cone: createMesh(createCone(20, 1)),
    torus: createMesh(createTorus(1, 0.22, 24, 12)),
};
const duckParts = {
    body: { mesh: duckMeshes.sphere,   texture: duckTextures.body, mapping: BUMP_MAPPING, color: [1, 1, 1] },
    head: { mesh: duckMeshes.sphere,   texture: duckTextures.head, mapping: BUMP_MAPPING, color: [1, 1, 1] },
    neck: { mesh: duckMeshes.cylinder, texture: duckTextures.head, mapping: BUMP_MAPPING, color: [1, 1, 1] },
    wing: { mesh: duckMeshes.sphere,   texture: duckTextures.wing, mapping: BUMP_MAPPING, color: [1, 1, 1] },
    tail: { mesh: duckMeshes.cone,     texture: duckTextures.tail, mapping: BUMP_MAPPING, color: [1, 1, 1] },
    ring: { mesh: duckMeshes.torus,    texture: duckTextures.head, mapping: TREE_COLOR,   color: [0.95, 0.95, 0.92] },
    bill: { mesh: duckMeshes.sphere,   texture: duckTextures.head, mapping: TREE_COLOR,   color: [0.85, 0.72, 0.15] },
    leg:  { mesh: duckMeshes.cylinder, texture: duckTextures.head, mapping: TREE_COLOR,   color: [0.92, 0.48, 0.10] },
    foot: { mesh: duckMeshes.cone,     texture: duckTextures.head, mapping: TREE_COLOR,   color: [0.92, 0.48, 0.10] },
    eye:  { mesh: duckMeshes.sphere,   isEye: true },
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
const duckRand = (a, b) => a + Math.random()*(b-a);
addDuck( 8, 0,  90, "swim");
addDuck(-7, 6, 200, "swim");
addDuck( 0, -20, 0, "walk"); 
addDuck(-5, 6, 50, "swim");
addDuck( 2, -20, 100, "walk"); 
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

function updateDuck(d, dt, t)
{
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
    for (let i = 0; i < ducks.length; i++) 
    {
        for (let j = i + 1; j < ducks.length; j++) 
        {
        const a = ducks[i].duck, b = ducks[j].duck;
            const minDist = 2.2 * (a.scale + b.scale) / 2;
            const dx = b.position[0] - a.position[0], dz = b.position[2] - a.position[2];
            const dist = Math.hypot(dx, dz) || 0.001;
            if (dist < minDist) 
            {
                const push = (minDist - dist) / 2;
                a.position[0] -= dx / dist * push;  a.position[2] -= dz / dist * push;
                b.position[0] += dx / dist * push;  b.position[2] += dz / dist * push;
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

function feedDucks(target)
{
    const i = Math.floor(Math.random() * ducks.length);
    ducks[i].ai.mode = "toFood";
    ducks[i].ai.dipTarget  = 1;
    ducks[i].dipTimer = 2;
    ducks[i].ai.target = [target.x, target.z];
    ducks[i].ai.custom = true;
    ducks[i].ai.stuck = 0;
}
function duckShelter(d, target)
{
    d.ai.target = target;
    d.ai.dipTarget  = 0;
    d.ai.custom = true;
    d.ai.holdAfter = true;
    d.ai.holding = false;
    d.ai.stuck = 0;
}
function duckRelease() {
    console.log("releasing ducks from shelter");
    for(const d of ducks)
    {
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
function sendDucksToShelter()
{   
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
  gl.uniformMatrix4fv(uLightSpaceMatrix,false,lightSpaceMatrix);
  // Bind the shadow map to texture unit 1
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D,shadowMap.depthTexture);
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