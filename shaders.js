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