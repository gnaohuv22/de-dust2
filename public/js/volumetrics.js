// Volumetric smoke, explosions and fire (the High preset; the others and old browsers keep the sprites of effects.js).
// Looks measured on Valve's CS2 footage: a sand-coloured, billowy cloud that is full size after 0.75 s and shows the sunlight that falls
// through roofs and windows as bright patches; an HE that is a small orange ball for one frame, a white-yellow burst with streaks at 0.2 s.
//
// Everything is worked out on the graphics card (the script only sets a few uniforms per effect, so it is fast without a JavaScript compiler too),
// and only while there is an effect in the world:
//   1. depth     the scene's depth alone, at full size
//   2. volumes   one box per effect, ray-marched at a part of the size into two half-float textures:
//                colour (premultiplied, linear) and (front distance, mean distance, heat, cover), each premultiplied too
//   3. lights    fires and blasts light the surfaces around them: a pass over the depth, with shadows traced through a cube map of the map
//                (drawn once when the light appears) and through the depth picture (players)
//   4. glow      the bright parts, blurred
// Two full-screen quads in the scene put it into the picture behind all other transparent effects, which fade by what the smoke covers at their
// distance (behindSmoke). finish() bends the picture where the air is hot and in the shock wave of a blast.
import * as THREE from 'three';
import { SMOKE, smokeDrop, smokeSegBlocks } from '../shared/physics.js';
import { standHeight } from '../shared/map.js';
import { NADE } from '../shared/weapons.js';

// how far a cloud has bloomed (0..1, full before it blocks sight at 0.8 s) and how much of it is left (1..0): one clock for the clouds here and the puffs of effects.js
export const smokeBloom = (age) => 1 - (1 - Math.max(0, Math.min(1, age / 0.8))) ** 3;
export const smokeLeft = (left) => { const k = Math.max(0, Math.min(1, left / 2.1)); return k * k * (3 - 2 * k); };

const LIGHTS = 4, BLASTS = 8, SHOT_S = 0.5;
const QUAD_VS = 'varying vec2 vUv;\nvoid main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const clamp01 = (x) => Math.max(0, Math.min(1, x));

// ---------------------------------------------------------------- noise: 64^3, repeats. r = soft clouds, g = small billows, b = big billows, a = fine
const NOISE_FS = `
varying vec2 vUv; uniform float uZ;
vec3 h3(vec3 p) { p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
float worley(vec3 p, float f) {
  p *= f; vec3 i = floor(p), u = fract(p); float d = 9.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 o = vec3(float(x), float(y), float(z)), r = o + h3(mod(i + o, f) + f) - u; d = min(d, dot(r, r));
  }
  return 1.0 - clamp(sqrt(d), 0.0, 1.0);
}
float g3(vec3 i, vec3 u, vec3 o, float f) { return dot(h3(mod(i + o, f) + f * 3.0) * 2.0 - 1.0, u - o); }
float perlin(vec3 p, float f) {
  p *= f; vec3 i = floor(p), u = fract(p), w = u * u * u * (u * (u * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(g3(i, u, vec3(0, 0, 0), f), g3(i, u, vec3(1, 0, 0), f), w.x), mix(g3(i, u, vec3(0, 1, 0), f), g3(i, u, vec3(1, 1, 0), f), w.x), w.y),
    mix(mix(g3(i, u, vec3(0, 0, 1), f), g3(i, u, vec3(1, 0, 1), f), w.x), mix(g3(i, u, vec3(0, 1, 1), f), g3(i, u, vec3(1, 1, 1), f), w.x), w.y), w.z);
}
void main() {
  vec3 p = vec3(vUv, uZ);
  float a = perlin(p, 4.0) + 0.5 * perlin(p, 8.0) + 0.25 * perlin(p, 16.0), b = perlin(p, 8.0) + 0.5 * perlin(p, 16.0);
  gl_FragColor = vec4(clamp(0.5 + a * 0.62, 0.0, 1.0), worley(p, 8.0) * 0.65 + worley(p, 16.0) * 0.35, worley(p, 4.0) * 0.72 + worley(p, 9.0) * 0.28, clamp(0.5 + b * 0.7, 0.0, 1.0));
}`;

// ---------------------------------------------------------------- shared by the volumes and the light pass
// distance along the view axis of a depth value (perspective, or the inspector's flat top view)
const DEPTH = `
uniform highp sampler2D uDepth; uniform vec4 uCam;   // near, far, 1 = orthographic
float eyeZ(float d) { return uCam.z > 0.5 ? mix(uCam.x, uCam.y, d) : uCam.x * uCam.y / (uCam.y - d * (uCam.y - uCam.x)); }`;
const SUN = `
#include <packing>
uniform sampler2D uSunMap; uniform mat4 uSunMat; uniform vec4 uSun;   // towards the sun; w = 1: there is a shadow map
float sunAt(vec3 p) {
  if (uSun.w < 0.5) return 1.0;
  vec4 c = uSunMat * vec4(p, 1.0); vec3 s = c.xyz / c.w;
  if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0 || s.z > 1.0) return 1.0;
  return step(s.z - 0.0015, unpackRGBAToDepth(texture2D(uSunMap, s.xy)));
}`;
const VOL_VS = 'varying vec3 vW;\nvoid main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const VOL = `
precision highp sampler3D;
layout(location = 1) out highp vec4 outInfo;
varying vec3 vW;
uniform sampler3D uNoise; uniform vec2 uPx; uniform vec3 uFwd, uLo, uHi; uniform float uTime, uSteps, uFrame;
uniform vec4 uLP[${LIGHTS}]; uniform vec3 uLC[${LIGHTS}];   // the lights of fires and blasts: position and reach, colour
${DEPTH}${SUN}
const vec3 SUNCOL = vec3(1.0, 0.87, 0.67) * 2.3 / 3.1416, SKYCOL = vec3(1.0, 0.89, 0.71) * 1.65 / 3.1416;   // as world.js lights the walls
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec3 ro, rd; float t0, t1, zk;
// the part of the ray inside the box and in front of the scene
bool span() {
  bool flat2 = uCam.z > 0.5;
  rd = flat2 ? uFwd : normalize(vW - cameraPosition);
  ro = flat2 ? vW - rd * dot(vW - cameraPosition, rd) : cameraPosition;
  zk = max(dot(rd, uFwd), 0.01);
  vec3 inv = 1.0 / (rd + vec3(equal(rd, vec3(0.0))) * 1e-5), a = (uLo - ro) * inv, b = (uHi - ro) * inv, lo = min(a, b), hi = max(a, b);
  t0 = max(max(lo.x, max(lo.y, lo.z)), uCam.x); t1 = min(hi.x, min(hi.y, hi.z));
  t1 = min(t1, eyeZ(texture2D(uDepth, gl_FragCoord.xy * uPx).x) / zk);
  return t1 > t0;
}
vec3 lamps(vec3 p) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < ${LIGHTS}; i++) { if (uLP[i].w <= 0.0) continue; vec3 d = uLP[i].xyz - p; float r = dot(d, d), k = max(1.0 - r / (uLP[i].w * uLP[i].w), 0.0); c += uLC[i] * k * k / (r + 0.6); }
  return c;
}
// heat 0..1 to light, as bright as the camera can take
vec3 blaze(float h) {
  vec3 c = mix(vec3(0.5, 0.045, 0.004), vec3(1.5, 0.30, 0.02), smoothstep(0.0, 0.32, h));
  c = mix(c, vec3(2.7, 1.05, 0.12), smoothstep(0.3, 0.68, h)); return mix(c, vec3(4.6, 3.0, 1.0), smoothstep(0.68, 1.05, h));
}
// front and mean distance are worked out along the view axis, for comparing with a depth
void put(vec3 c, float T, float front, float mean, float heat) {
  float a = 1.0 - T; if (a < 0.003 && heat < 0.004) discard;
  gl_FragColor = vec4(c, a); outInfo = vec4(front * zk * a, mean * zk, heat, a);
}`;

// Smoke. uS: centre (floor), uG: radius now, dome top now, how much is left (1..0), age. The inside of the shape is exactly the volume that blocks sight in the
// sim (physics.js SMOKE); the billows only stand out of it
const SMOKE_FS = VOL + `
uniform vec4 uG; uniform vec3 uS; uniform vec4 uSeed;
uniform vec4 uHole[4], uShotA[6]; uniform vec3 uShotB[6]; uniform vec2 uCut;   // holes of HEs, the ways of bullets (from the centre; w = radius); how many
float shape(vec3 q) {
  float s = (1.0 - length(vec2(length(q.xz) / uG.x, max(q.y - uG.y * ${(SMOKE.wall / SMOKE.top).toFixed(4)}, 0.0) / (uG.y * ${(1 - SMOKE.wall / SMOKE.top).toFixed(4)})))) * 2.9 * min(1.0, uG.x / ${SMOKE.r.toFixed(3)} + 0.15);
  for (int i = 0; i < 4; i++) { if (float(i) >= uCut.x) break; s = min(s, length(q - uHole[i].xyz) - uHole[i].w); }
  for (int i = 0; i < 6; i++) { if (float(i) >= uCut.y) break; vec3 d = q - uShotA[i].xyz; s = min(s, length(d - uShotB[i] * dot(d, uShotB[i])) - uShotA[i].w); }
  return s;
}
float dens(vec3 q, float s, float fine) {
  vec3 w = q + uSeed.xyz * 40.0; w.y -= uTime * 0.10; w.xz += 0.22 * sin(vec2(uTime * 0.21, uTime * 0.17) + q.y * 0.8);
  float big = texture(uNoise, w * 0.088).b, mid = texture(uNoise, w * 0.215 - vec3(0.0, uTime * 0.02, 0.0)).b;
  float n = big * 0.6 + mid * 0.4; if (fine > 0.5) n += (texture(uNoise, w * 0.44).g - 0.5) * 0.17;
  float e = s + 0.05 + 2.1 * (n - 0.42) * uSeed.w - (1.0 - uG.z) * (2.4 - 2.6 * n);
  return clamp(e * 3.4, 0.0, 1.0);
}
void main() {
  if (!span()) discard;
  float t = t0 + ign(gl_FragCoord.xy + uFrame) * 0.12, T = 1.0, front = -1.0, mean = 0.0; vec3 C = vec3(0.0);
  float g = 0.55, mu = dot(rd, uSun.xyz), phase = 0.72 + 0.42 * pow(max(mu, 0.0), 3.0);   // brighter with the sun behind it
  for (int i = 0; i < 64; i++) {
    if (t > t1 || T < 0.012 || float(i) > uSteps) break;
    vec3 p = ro + rd * t, q = p - uS; float s = shape(q);
    if (s < -1.0) { t += max(0.12, (-s - 1.0) * 0.8); continue; }
    float d = dens(q, s, 1.0), h = 0.11 + 0.1 * (1.0 - T) + max(0.0, t - 14.0) * 0.006;
    if (d > 0.01) {
      if (front < 0.0) front = t;
      // how much smoke the sunlight has come through; the shadow of the houses falls into the cloud
      float sun = sunAt(p), od = 0.0;
      if (sun > 0.0) { vec3 l = uSun.xyz; vec3 a = q + l * 0.16, b = q + l * 0.42, c = q + l * 0.95; od = dens(a, shape(a), 1.0) * 0.26 + dens(b, shape(b), 0.0) * 0.38 + dens(c, shape(c), 0.0) * 0.6; }
      float direct = sun * (exp(-od * 4.2) * 0.86 + 0.14 * exp(-od * 0.8));
      float sky = (0.56 + 0.3 * clamp(q.y / ${SMOKE.top.toFixed(1)}, 0.0, 1.0)) * (0.5 + 0.5 * exp(-max(s + 0.5, 0.0) * 1.9));
      vec3 o = q + vec3(-0.12, 0.42, 0.1); sky *= 1.22 - 0.62 * dens(o, shape(o), 1.0);   // the sky's light comes from above
      vec3 L = vec3(0.76, 0.69, 0.585) * (SUNCOL * direct * phase * 1.2 + SKYCOL * sky + lamps(p) * 0.45);
      float a = 1.0 - exp(-d * 7.0 * h * pow(uG.z, 5.0)), w = T * a; C += w * L; mean += w * t; T -= w;
    }
    t += h;
  }
  if (T < 0.012) { C /= 1.0 - T; mean /= 1.0 - T; T = 0.0; }
  put(C, T, max(front, 0.0), mean, 0.0);
}`;

// A blast. uS: centre, uG: radius now, seconds, life of the fire, life of the smoke; uK: size, height of the floor under it, strength of the smoke, 1 = the bomb (its cloud climbs)
const BLAST_FS = VOL + `
uniform vec4 uG, uK, uSeed; uniform vec3 uS;
void main() {
  if (!span()) discard;
  float N = min(uSteps, 40.0) * (uK.w > 0.5 ? 1.5 : 1.0), h = (t1 - t0) / N, t = t0 + h * ign(gl_FragCoord.xy + uFrame), T = 1.0, front = -1.0, mean = 0.0, heat = 0.0; vec3 C = vec3(0.0);
  float R = uG.x, age = uG.y, f = age / uG.z, old = clamp(age / uG.w, 0.0, 1.0), cool = f * f * 0.55 + f * 0.62;
  float wave = uK.x * (0.4 + age * 26.0 / uK.x * 1.6), thick = uK.x * 0.12 + age * 1.5, wk = max(0.0, 1.0 - age / (0.16 + uK.x * 0.018));
  for (int i = 0; i < 60; i++) {
    if (float(i) >= N || T < 0.012) break;
    vec3 p = ro + rd * t, q = p - uS; float up = p.y - uK.y;
    if (wk > 0.0) { float sh = (length(q) - wave) / thick; heat += exp(-sh * sh * 3.0) * wk * h * 0.5; }
    // the bomb: a stem under a cap that rolls up
    if (uK.w > 0.5) { float cap = smoothstep(0.0, 1.0, up / (R * 1.1)); q.xz *= mix(1.0 + 0.75 * min(age * 0.6, 1.0), 0.94, cap); }
    float r = length(q * vec3(1.0, 0.92, 1.0)) / R;
    if (r < 1.25) {
      vec3 dir = q / max(length(q), 0.001), w = uSeed.xyz * 9.0 + q * (0.10 * pow(3.0 / uK.x, 0.75)) - dir * age * 0.35 / (1.0 + age * 2.0) - vec3(0.0, age * 0.06, 0.0);
      float big = texture(uNoise, w).b, mid = texture(uNoise, w * 2.3).g, ray = texture(uNoise, dir * 0.33 + uSeed.yzx * 5.0).r;   // ray: tongues thrown out further in some directions
      float reach = 0.52 + 0.75 * (ray - 0.32) * exp(-age * 2.5) + 0.34, n = big * 0.6 + mid * 0.4;
      float body = reach - r + (n - 0.5) * 1.5 - old * old * (1.5 - n) - old * 0.25, d = clamp(body * 4.0, 0.0, 1.0) * smoothstep(-0.25, 0.1, up);
      if (d > 0.01) {
        if (front < 0.0) front = t;
        float ht = clamp(1.0 - r * 0.6 + (mid - 0.5) * 2.0 + (big - 0.5) * 1.3 - cool, 0.0, 1.0);
        float a = 1.0 - exp(-d * h * (mix(uK.z * (1.0 - old) * (1.0 - old * 0.4), 5.0, smoothstep(0.0, 0.25, ht)) * 2.6 / uK.x)), sun = sunAt(p);
        float lit = exp(-clamp(body + 0.25, 0.0, 1.0) * 2.0);   // (its edge is in the light, its inside in its own shade)
        vec3 ws = w + uSun.xyz * 0.05; lit *= clamp(0.55 + (n - texture(uNoise, ws).b * 0.6 - texture(uNoise, ws * 2.3).g * 0.4) * 3.2, 0.08, 1.7);   // (billows: less smoke towards the sun is lighter)
        vec3 soot = mix(vec3(0.10, 0.085, 0.07), vec3(0.62, 0.52, 0.40), smoothstep(0.08, 0.5, old + n * 0.12));
        vec3 L = soot * (SUNCOL * sun * (0.12 + 0.95 * lit) + SKYCOL * (0.35 + 0.5 * lit) + lamps(p) * 0.25) + blaze(ht) * step(0.001, ht) * smoothstep(0.0, 0.12, ht);
        float wgt = T * a; C += wgt * L; mean += wgt * t; T -= wgt; heat += ht * a * 0.25;
      }
    }
    t += h;
  }
  put(C, T, max(front, 0.0), mean, heat);
}`;

// Fire on the ground. uMask: 16 x 16 cells of 1 m around the break (r = burns, g = height of its floor); uS: the mask's corner and the height of the fire;
// uG: strength, age, seconds left, 1 = on the high preset
const FIRE_FS = VOL + `
uniform sampler2D uMask; uniform vec4 uG, uSeed; uniform vec3 uS;
void main() {
  if (!span()) discard;
  float N = min(uSteps * 0.8, 44.0), h = clamp((t1 - t0) / N, 0.055, 0.6), t = t0 + h * ign(gl_FragCoord.xy + uFrame), T = 1.0, front = -1.0, mean = 0.0, heat = 0.0; vec3 C = vec3(0.0);
  for (int i = 0; i < 44; i++) {
    if (t > t1 || T < 0.02) break;
    vec3 p = ro + rd * t; vec4 m = texture2D(uMask, (p.xz - uS.xz) / 16.0);
    float up = p.y - uS.y - (m.g * 2.0 - 1.0);
    if (m.r > 0.02 && up > -0.08) {
      vec3 w = vec3(p.x, p.y - uTime * 1.9, p.z) + uSeed.xyz * 20.0;
      float slow = texture(uNoise, vec3(p.x * 0.17, uTime * 0.11, p.z * 0.17) + uSeed.xyz).r;
      vec3 bend = (texture(uNoise, vec3(p.x, p.y - uTime * 1.1, p.z) * 0.16 + uSeed.zxy).rga - 0.5) * up * 1.1;
      float a1 = texture(uNoise, (w + bend) * vec3(0.33, 0.15, 0.33)).b, a2 = texture(uNoise, (w + bend * 1.6 - vec3(0.0, uTime * 0.9, 0.0)) * vec3(0.8, 0.36, 0.8)).g;
      float tall = (0.35 + 1.5 * slow) * smoothstep(0.02, 0.6, m.r) * uG.x, n = a1 * 0.62 + a2 * 0.38;
      float ht = (n - 0.44) * 3.4 + 0.36 - max(up, 0.0) / max(tall, 0.05) * 0.8 - (1.0 - smoothstep(0.05, 0.5, m.r)) * 0.4;
      ht += 0.3 * exp(-max(up, 0.0) * 8.0) * smoothstep(0.1, 0.4, m.r) * uG.x;
      if (ht > 0.0) {
        if (front < 0.0) front = t;
        float a = 1.0 - exp(-smoothstep(0.0, 0.35, ht) * h * 3.0), wgt = T * a;
        C += wgt * blaze(min(ht * 0.8, 0.95)); mean += wgt * t; T -= wgt;
      } else {
        // thin dark smoke over the tongues
        float sm = smoothstep(0.52, 0.8, texture(uNoise, vec3(p.x, p.y - uTime * 1.0, p.z) * 0.23 + bend * 0.2 + uSeed.yzx).r + 0.1) * smoothstep(0.5, 1.2, up) * (1.0 - smoothstep(1.7, 3.0, up)) * m.r * uG.x;
        if (sm > 0.003) { float a = 1.0 - exp(-sm * h * 0.55), wgt = T * a; if (front < 0.0) front = t; C += wgt * (vec3(0.16, 0.14, 0.12) * SKYCOL + lamps(p) * 0.03); mean += wgt * t; T -= wgt; }
      }
      heat += h * m.r * uG.x * (1.0 - smoothstep(0.8, 3.0, up)) * 0.09;   // (how much the air over it bends the picture)
    }
    t += h;
  }
  put(C, T, max(front, 0.0), mean, heat);
}`;

// ---------------------------------------------------------------- the light of fires and blasts on the scene
const LIGHT_FS = `
varying vec2 vUv;
uniform mat4 uInv, uVP; uniform vec2 uTexel; uniform float uTraces, uFrame;
uniform vec4 uLP[${LIGHTS}]; uniform vec3 uLC[${LIGHTS}];
${Array.from({ length: LIGHTS }, (_, i) => `uniform samplerCube uCube${i};`).join('\n')}
${DEPTH}${SUN}
vec3 at(vec2 uv) { vec4 p = uInv * vec4(vec3(uv, texture2D(uDepth, uv).x) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// is the way from the light to the point free? The cube map holds the distance to the first wall in every direction; four rays from
// around the lamp make the edges of the shadow soft
float wallShadow(samplerCube c, vec3 d, float r, float j) {
  vec3 u = normalize(cross(d, abs(d.y) < 0.9 * r ? vec3(0, 1, 0) : vec3(1, 0, 0))), v = normalize(cross(d, u)); float s = 0.0, k = 0.022 * r;
  for (int i = 0; i < 4; i++) { float a = (float(i) + j) * 1.5708; vec3 e = d + (u * cos(a) + v * sin(a)) * k; s += step(length(e) - 0.12 - r * 0.02, textureCube(c, e).r); }
  return s * 0.25;
}
// players and dropped things: a short ray through the depth picture
float nearShadow(vec3 p, vec3 l, float r, float j) {
  float far2 = min(r - 0.3, 2.6), s = 1.0;
  for (int i = 0; i < 10; i++) {
    if (float(i) >= uTraces) break;
    vec4 q = uVP * vec4(p + l * far2 * (float(i) + 0.4 + j) / uTraces, 1.0); if (q.w <= 0.0) break;
    vec3 n = q.xyz / q.w * 0.5 + 0.5; if (n.x < 0.0 || n.x > 1.0 || n.y < 0.0 || n.y > 1.0) break;
    float gap = eyeZ(n.z) - eyeZ(texture2D(uDepth, n.xy).x);
    if (gap > 0.07 && gap < 0.55) { s = 0.25; break; }
  }
  return s;
}
void main() {
  float dz = texture2D(uDepth, vUv).x; if (dz > 0.99999) discard;
  vec3 p = at(vUv); bool any = false;
  for (int i = 0; i < ${LIGHTS}; i++) if (uLP[i].w > 0.0 && distance(uLP[i].xyz, p) < uLP[i].w) any = true;
  if (!any) discard;
  // the normal from the neighbours: on each axis the one on the same surface
  vec2 X = vec2(uTexel.x, 0.0), Y = vec2(0.0, uTexel.y); float z = eyeZ(dz);
  vec3 dx = abs(eyeZ(texture2D(uDepth, vUv + X).x) - z) < abs(eyeZ(texture2D(uDepth, vUv - X).x) - z) ? at(vUv + X) - p : p - at(vUv - X);
  vec3 dy = abs(eyeZ(texture2D(uDepth, vUv + Y).x) - z) < abs(eyeZ(texture2D(uDepth, vUv - Y).x) - z) ? at(vUv + Y) - p : p - at(vUv - Y);
  vec3 n = normalize(cross(dx, dy)); float j = ign(gl_FragCoord.xy + uFrame); vec3 E = vec3(0.0);
${Array.from({ length: LIGHTS }, (_, i) => `  if (uLP[${i}].w > 0.0) {
    vec3 d = uLP[${i}].xyz - p; float r = length(d);
    if (r < uLP[${i}].w) {
      vec3 l = d / r; float nl = max(dot(n, l), 0.0) * 0.85 + 0.15, k = 1.0 - r * r / (uLP[${i}].w * uLP[${i}].w), s = wallShadow(uCube${i}, -d, r, j);
      if (s > 0.0 && nl > 0.151) s *= nearShadow(p + n * 0.03, l, r, j);
      E += uLC[${i}] * (nl * k * k / (r * r + 0.6) * s);
    }
  }`).join('\n')}
  // compared with the daylight that is there already
  float day = 1.65 + 2.3 * sunAt(p + n * 0.06) * max(dot(n, uSun.xyz), 0.0);
  gl_FragColor = vec4(E * 3.1416 / day, z);
}`;

const GLOW_FS = `
varying vec2 vUv; uniform sampler2D uTex; uniform vec2 uStep; uniform float uFirst;
vec3 get(vec2 uv) { vec3 c = texture2D(uTex, uv).rgb; return uFirst > 0.5 ? min(max(c - 1.0, 0.0), 4.0) : c; }
void main() {
  vec3 c = get(vUv) * 0.2;
  c += (get(vUv + uStep) + get(vUv - uStep)) * 0.17 + (get(vUv + uStep * 2.2) + get(vUv - uStep * 2.2)) * 0.12 + (get(vUv + uStep * 3.8) + get(vUv - uStep * 3.8)) * 0.07 + (get(vUv + uStep * 5.6) + get(vUv - uStep * 5.6)) * 0.04;
  gl_FragColor = vec4(c, 1.0);
}`;

// from the small picture to the full one: of the four nearest points those count that lie at the same distance as this pixel
const UPSCALE = `
varying vec2 vUv; uniform vec2 uLow; ${DEPTH}
vec4 weights(out vec2 base) {
  vec2 q = vUv * uLow - 0.5, f = fract(q); base = (floor(q) + 0.5) / uLow; float z = eyeZ(texture2D(uDepth, vUv).x);
  vec4 w = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
  vec4 d = vec4(eyeZ(texture2D(uDepth, base).x), eyeZ(texture2D(uDepth, base + vec2(1.0, 0.0) / uLow).x), eyeZ(texture2D(uDepth, base + vec2(0.0, 1.0) / uLow).x), eyeZ(texture2D(uDepth, base + 1.0 / uLow).x));
  w = (w + 0.02) / (0.02 + abs(d - z) / max(z, 0.5)); return w / (w.x + w.y + w.z + w.w);
}
vec4 pick(sampler2D t, vec2 b, vec4 w) { return texture2D(t, b) * w.x + texture2D(t, b + vec2(1.0, 0.0) / uLow) * w.y + texture2D(t, b + vec2(0.0, 1.0) / uLow) * w.z + texture2D(t, b + 1.0 / uLow) * w.w; }`;
const LIT_FS = UPSCALE + `
uniform sampler2D uLight;
void main() {
  vec2 b; vec4 w = weights(b); vec3 E = pick(uLight, b, w).rgb; if (E.r < 0.004) discard;
  gl_FragColor = vec4(pow(1.0 + E, vec3(0.4545)) - 1.0, 1.0);   // the picture is multiplied by 1 + this (it is sRGB already)
}`;
const PUT_FS = UPSCALE + `
uniform sampler2D uVol, uGlow;
#include <common>
void main() {
  vec2 b; vec4 w = weights(b); vec4 v = pick(uVol, b, w); vec3 g = texture2D(uGlow, vUv).rgb;
  if (v.a < 0.004 && g.r < 0.004) discard;
  // like the scene below 0.6, above it every channel fades into white by itself: hot fire goes from orange over yellow to white
  vec3 c = v.rgb / max(v.a, 0.004), t = max(c - 0.6, 0.0); gl_FragColor = vec4(min(c, 0.6) + 0.4 * (1.0 - exp(-t * 2.0)), v.a);
  #include <colorspace_fragment>
  gl_FragColor.rgb = gl_FragColor.rgb * v.a + (1.0 - exp(-g * 0.28)) * (1.0 - v.a * 0.6);
}`;
const HAZE_FS = `
varying vec2 vUv; uniform sampler2D uPic, uInfo, uBody; uniform vec2 uStep, uDot; uniform float uTime, uAsp;
// a player at the point or right beside it (his edge is smoothed over the neighbours)
bool body(vec2 p) { return texture2D(uBody, p).r + texture2D(uBody, p + uDot).r + texture2D(uBody, p - uDot).r + texture2D(uBody, p + uDot * vec2(1.0, -1.0)).r + texture2D(uBody, p - uDot * vec2(1.0, -1.0)).r > 0.5; }
void main() {
  float h = texture2D(uInfo, vUv).b; if (h < 0.01 || body(vUv)) discard;
  vec2 g = vec2(texture2D(uInfo, vUv + vec2(uStep.x, 0.0)).b - texture2D(uInfo, vUv - vec2(uStep.x, 0.0)).b, texture2D(uInfo, vUv + vec2(0.0, uStep.y)).b - texture2D(uInfo, vUv - vec2(0.0, uStep.y)).b);
  vec2 p = vUv * vec2(uAsp, 1.0) * 34.0;
  vec2 s = vec2(sin(p.y * 2.1 - uTime * 13.0 + sin(p.x * 1.7 + uTime * 3.0) * 1.6), cos(p.y * 1.6 - uTime * 11.0 + p.x * 2.3)) * vec2(0.0017, 0.0011) * min(h, 1.0);
  vec2 q = vUv + s - clamp(g, -1.0, 1.0) * 0.018; if (body(q)) discard;   // (players keep their shape: neither bent nor smeared over what is beside them)
  gl_FragColor = vec4(texture2D(uPic, q).rgb, 1.0);
}`;

// ---------------------------------------------------------------- other effects behind and inside the smoke
// one set of uniforms for every material that passes through behindSmoke
const cover = { uCovA: { value: null }, uCovI: { value: null }, uCovR: { value: new THREE.Vector4() }, uCovN: { value: new THREE.Vector4() } };
const COVER_PARS = `uniform sampler2D uCovA, uCovI; uniform vec4 uCovR, uCovN;
float smokeLeft() {
  if (uCovR.z < 0.5) return 1.0;
  vec2 uv = gl_FragCoord.xy * uCovR.xy; vec4 i = texture2D(uCovI, uv); if (i.a < 0.01) return 1.0;
  float z = uCovN.z > 0.5 ? mix(uCovN.x, uCovN.y, gl_FragCoord.z) : uCovN.x * uCovN.y / (uCovN.y - gl_FragCoord.z * (uCovN.y - uCovN.x)), a = i.x / i.a, m = i.y / i.a;
  return 1.0 - i.a * smoothstep(a, max(a + 0.05, 2.0 * m - a), z);
}
`;
// the material fades where smoke is in front of it. premultiplied: its colour holds its cover already
export function behindSmoke(material, premultiplied = false) {
  const old = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (s, r) => {
    old.call(material, s, r); Object.assign(s.uniforms, cover);
    const i = s.fragmentShader.lastIndexOf('}');
    s.fragmentShader = COVER_PARS + s.fragmentShader.slice(0, i) + (premultiplied ? '  gl_FragColor *= smokeLeft();\n}' : '  gl_FragColor.a *= smokeLeft();\n}');
  };
  material.customProgramCacheKey = () => key + 'cover' + premultiplied;
  return material;
}

const quadGeo = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); return g; };
const over = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

// size: metres; fire / smoke: how long they last; soot: how thick the smoke is; light: strength, reach, seconds
const BLAST = {
  fire: { size: 1.5, fire: 0.42, smoke: 0.9, soot: 2, lift: 0.5, light: [18, 13, 0.5], col: [1, 0.5, 0.16] },
  he: { size: 3.0, fire: 0.42, smoke: 2.1, soot: 4, lift: 0.6, light: [48, 22, 0.45], col: [1, 0.66, 0.3] },
  c4: { size: 9.5, fire: 1.5, smoke: 7.5, soot: 11, lift: 3.2, light: [560, 75, 2.0], col: [1, 0.6, 0.26] },
};

export class Volumetrics {
  static able(r) { return r.capabilities.isWebGL2 !== false && (r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float')); }
  // root: the group of the transparent effects (hidden while the depth is drawn); extras: () => other things to hide then; bodies: () => the players' models; still: the map's meshes
  constructor(renderer, scene, root, sun, { extras, bodies, still }) {
    this.r = renderer; this.scene = scene; this.root = root; this.sun = sun; this.extras = extras; this.bodies = bodies; this.still = still;
    this.scale = 0.5; this.steps = 56; this.traces = 8; this.clock = 0; this.used = false; this.hot = false;
    this.ownDepth = new Map(); this.smokes = new Map(); this.fires = new Map(); this.blasts = []; this.lights = [];
    const half = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter };
    this.depthRT = new THREE.WebGLRenderTarget(4, 4, { depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.volRT = new THREE.WebGLRenderTarget(4, 4, { ...half, count: 2 });
    this.lightRT = new THREE.WebGLRenderTarget(4, 4, half);
    this.glowRT = [new THREE.WebGLRenderTarget(4, 4, half), new THREE.WebGLRenderTarget(4, 4, half)];
    this.pic = null;
    this.noise = new THREE.WebGL3DRenderTarget(64, 64, 64, { depthBuffer: false });
    Object.assign(this.noise.texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true;
    this.flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.tri = quadGeo(); this.full = new THREE.Mesh(this.tri); this.full.frustumCulled = false;
    this.depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    this.bodyMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, depthWrite: false, fog: false, toneMapped: false });
    this.distMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: `varying vec3 vW;\n#include <common>\nvoid main() {\n#include <begin_vertex>\n#include <project_vertex>\n vW = mvPosition.xyz; }`,
      fragmentShader: 'varying vec3 vW;\nvoid main() { gl_FragColor = vec4(min(length(vW), 900.0), 0.0, 0.0, 1.0); }' });
    // uniforms every pass shares
    const D = this.depthRT.depthTexture;
    this.u = { uDepth: { value: D }, uCam: { value: new THREE.Vector4() }, uPx: { value: new THREE.Vector2() }, uFwd: { value: new THREE.Vector3() }, uTime: { value: 0 }, uFrame: { value: 0 }, uSteps: { value: 56 }, uNoise: { value: this.noise.texture },
      uSunMap: { value: this.white }, uSunMat: { value: sun.shadow.matrix }, uSun: { value: new THREE.Vector4() }, uLow: { value: new THREE.Vector2() },
      uLP: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector4()) }, uLC: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector3()) } };
    const quad = (fragmentShader, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader, uniforms: { ...this.u, ...uniforms }, depthTest: false, depthWrite: false, toneMapped: false, ...o });
    this.volMats = {}; this.box = new THREE.BoxGeometry(1, 1, 1); this.volScene = new THREE.Scene();
    for (const [k, fs] of [['smoke', SMOKE_FS], ['blast', BLAST_FS], ['fire', FIRE_FS]]) this.volMats[k] = new THREE.ShaderMaterial({ vertexShader: VOL_VS, fragmentShader: fs, transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide, toneMapped: false, ...over });
    this.cubes = Array.from({ length: LIGHTS }, () => ({ rt: new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), of: null }));
    this.cubeCam = new THREE.CubeCamera(0.05, 700, this.cubes[0].rt);
    this.lightMat = quad(LIGHT_FS, { uInv: { value: new THREE.Matrix4() }, uVP: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2() }, uTraces: { value: 8 }, ...Object.fromEntries(this.cubes.map((c, i) => ['uCube' + i, { value: c.rt.texture }])) });
    this.glowMat = quad(GLOW_FS, { uTex: { value: null }, uStep: { value: new THREE.Vector2() }, uFirst: { value: 1 } });
    this.hazeMat = quad(HAZE_FS, { uPic: { value: null }, uInfo: { value: this.volRT.textures[1] }, uStep: { value: new THREE.Vector2() }, uAsp: { value: 1 }, uBody: { value: this.depthRT.texture }, uDot: { value: new THREE.Vector2() } });
    // in the scene, under every other transparent effect but the marks on the walls
    const put = (m, order) => { const q = new THREE.Mesh(this.tri, m); q.frustumCulled = false; q.renderOrder = order; q.visible = false; root.add(q); return q; };
    this.litQuad = put(quad(LIT_FS, { uLight: { value: this.lightRT.texture } }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor }), -1.6);
    this.putQuad = put(quad(PUT_FS, { uVol: { value: this.volRT.textures[0] }, uGlow: { value: this.glowRT[1].texture } }, { transparent: true, ...over }), -1.4);
    cover.uCovA.value = this.volRT.textures[0]; cover.uCovI.value = this.volRT.textures[1]; cover.uCovR.value.z = 0;
    this.size = new THREE.Vector2(); this.bakeNoise();
  }
  pass(material, target, layer) {
    const r = this.r; this.full.material = material; r.setRenderTarget(target, layer); r.render(this.full, this.flat);
  }
  bakeNoise() {
    const r = this.r, old = r.getRenderTarget(), m = new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: NOISE_FS, uniforms: { uZ: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false });
    for (let z = 0; z < 64; z++) { m.uniforms.uZ.value = (z + 0.5) / 64; this.pass(m, this.noise, z); }
    r.setRenderTarget(old); m.dispose();
  }
  // the graphics preset: share of the full size, steps along a ray, steps of the shadow rays
  setQuality(scale, steps, traces) { this.scale = scale; this.steps = steps; this.traces = traces; }

  // -------------------------------------------------------------- what there is
  volume(kind, uniforms) {
    const m = this.volMats[kind].clone(); m.uniforms = { ...this.u, uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() }, uS: { value: new THREE.Vector3() }, uG: { value: new THREE.Vector4() },
      uSeed: { value: new THREE.Vector4(Math.random(), Math.random(), Math.random(), 1) }, ...uniforms };
    const mesh = new THREE.Mesh(this.box, m); this.volScene.add(mesh); return mesh;
  }
  place(mesh, x0, y0, z0, x1, y1, z1) {
    const u = mesh.material.uniforms; u.uLo.value.set(x0, y0, z0); u.uHi.value.set(x1, y1, z1);
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); mesh.scale.set(x1 - x0, y1 - y0, z1 - z0);
  }
  drop(mesh) { this.volScene.remove(mesh); mesh.material.dispose(); }
  smoke(s) {   // once a frame for every cloud of the snapshot
    let c = this.smokes.get(s.id);
    if (!c) {
      const v4 = (n) => ({ value: Array.from({ length: n }, () => new THREE.Vector4()) });
      this.smokes.set(s.id, c = this.volume('smoke', { uHole: v4(4), uShotA: v4(6), uShotB: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) }, uCut: { value: new THREE.Vector2() } })); c.userData.shots = [];
    }
    // out of the can at once, slower and slower: full before it blocks sight in the sim (0.8 s)
    const u = c.material.uniforms, g = smokeBloom(s.age), k = 0.16 + 0.84 * g, R = SMOKE.r * k, top = SMOKE.top * (0.2 + 0.8 * g);
    u.uS.value.set(s.x, s.y, s.z); u.uG.value.set(R, top, smokeLeft(s.left), s.age); u.uSeed.value.w = 0.55 + 0.45 * g;
    const e = R + 1; this.place(c, s.x - e, s.y - smokeDrop(s), s.z - e, s.x + e, s.y + top + 1, s.z + e);
    c.userData.seen = this.clock; c.userData.s = s;
    const H = s.holes || [], cut = u.uCut.value; cut.x = Math.min(4, H.length);
    for (let i = 0; i < cut.x; i++) { const h = H[H.length - 1 - i]; u.uHole.value[i].set(h[0] - s.x, h[1] - s.y, h[2] - s.z, h[3] > 0.05 ? h[3] + 0.3 * Math.min(1, h[3]) : -9); }   // (the billows stand out of the shape: so the hole looks as wide as the one in the sim)
    const T = c.userData.shots; while (T.length && this.clock - T[0].t > SHOT_S) T.shift();
    cut.y = T.length; T.forEach((q, i) => { const k = (this.clock - q.t) / SHOT_S; u.uShotA.value[i].set(q.a[0] - s.x, q.a[1] - s.y, q.a[2] - s.z, 0.92 * Math.min(1, 0.7 + k * 4) * (1 - k * k) - 0.1); u.uShotB.value[i].fromArray(q.d); });
  }
  // a bullet leaves a thin tunnel in the clouds on its way. Only a look: the sim's sight does not know of it
  shot(from, to) {
    const a = [from.x, from.y, from.z], b = [to.x, to.y, to.z], L = from.distanceTo(to); if (L < 0.5) return;
    for (const c of this.smokes.values()) if (smokeSegBlocks(a, b, c.userData.s)) { const T = c.userData.shots; T.push({ a, d: [(b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L], t: this.clock }); if (T.length > 6) T.shift(); }
  }
  fire(f, cells) {
    let F = this.fires.get(f.id);
    if (!F) {
      // the burning cells as a small soft-edged picture; every cell's floor also under its neighbours, so the flames do not dip at the rim
      const N = 32, d = new Uint8Array(N * N * 4), x0 = Math.floor(f.x) - 8, z0 = Math.floor(f.z) - 8, floor = new Map();
      let lo = [1e9, 1e9], hi = [-1e9, -1e9];
      for (const [cx, cz] of cells) {
        const h = standHeight(cx + 0.5, cz + 0.5, f.y); floor.set(cz * 4096 + cx, Math.abs(h - f.y) < 0.66 ? h : f.y);
        lo = [Math.min(lo[0], cx), Math.min(lo[1], cz)]; hi = [Math.max(hi[0], cx + 1), Math.max(hi[1], cz + 1)];
      }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = x0 + (i + 0.5) / 2, z = z0 + (j + 0.5) / 2, cx = Math.floor(x), cz = Math.floor(z), n = (j * N + i) * 4; let y = floor.get(cz * 4096 + cx);
        d[n] = y === undefined ? 0 : 255;
        if (y === undefined) { let best = 9; y = f.y; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = floor.get((cz + a) * 4096 + cx + b), e = Math.hypot(cx + b + 0.5 - x, cz + a + 0.5 - z); if (q !== undefined && e < best) { best = e; y = q; } } }
        d[n + 1] = Math.round(clamp01((y - f.y) / 2 + 0.5) * 255); d[n + 3] = 255;
      }
      const map = new THREE.DataTexture(d, N, N); map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
      F = this.volume('fire', { uMask: { value: map } }); F.userData = { map, light: this.lamp(f.x, f.y + 0.75, f.z, [1, 0.46, 0.13], 0, 11) };
      F.material.uniforms.uS.value.set(x0, f.y, z0); this.place(F, lo[0] - 0.3, f.y - 0.8, lo[1] - 0.3, hi[0] + 0.3, f.y + 3.2, hi[1] + 0.3);
      F.userData.big = Math.min(1, 0.35 + cells.length / 28); this.fires.set(f.id, F);
    }
    const age = Math.max(0, NADE.fireTime - f.left), k = clamp01(f.left / 1.5) * clamp01(0.25 + age * 2.2), t = this.clock, U = F.userData;
    F.material.uniforms.uG.value.set(k, age, f.left, 1); U.seen = t;
    U.light.power = 11 * U.big * k * (0.86 + 0.1 * Math.sin(t * 17) * Math.sin(t * 7.3) + 0.08 * Math.sin(t * 31));
    U.light.pos.x = f.x + 0.12 * Math.sin(t * 5.1); U.light.pos.z = f.z + 0.12 * Math.sin(t * 6.7); U.light.keep = t;
  }
  // after all smoke() and fire() calls of a frame
  sweep() {
    for (const [id, c] of this.smokes) if (c.userData.seen !== this.clock) { this.drop(c); this.smokes.delete(id); }
    for (const [id, F] of this.fires) if (F.userData.seen !== this.clock) { this.unlamp(F.userData.light); F.userData.map.dispose(); this.drop(F); this.fires.delete(id); }
  }
  blast(p, kind) {
    const B = BLAST[kind], floor = Math.max(standHeight(p.x, p.z, p.y), p.y - 4);
    if (this.blasts.length >= BLASTS) this.drop(this.blasts.shift().mesh);
    const mesh = this.volume('blast', { uK: { value: new THREE.Vector4(B.size, floor, B.soot, kind === 'c4' ? 1 : 0) } });
    this.blasts.push({ mesh, B, x: p.x, y: Math.max(p.y, floor + B.size * 0.12), z: p.z, floor, age: 0, fresh: true });
    this.flash(p, B.col, ...B.light); this.stepBlast(this.blasts.at(-1));
  }
  stepBlast(b) {
    const B = b.B, u = b.mesh.material.uniforms, a = b.age, S = B.size;
    const R = S * (0.34 + 0.66 * (1 - Math.exp(-a * 15 / Math.sqrt(S / 3)))) * (1 + 0.18 * Math.min(1, a / B.smoke)), y = b.y + B.lift * (1 - Math.exp(-a * 1.1));
    u.uS.value.set(b.x, y, b.z); u.uG.value.set(R, a, B.fire, B.smoke);
    const e = R * 1.3, w = a < 0.35 ? S * 0.4 + a * 42 : 0, m = Math.max(e, Math.min(w, S * 2.6));   // (w: the shock wave)
    this.place(b.mesh, b.x - m, b.floor - 0.4, b.z - m, b.x + m, y + m, b.z + m);
  }
  // a light that dies away in dur seconds
  flash(p, col, power, reach, dur) { const L = this.lamp(p.x, p.y + 0.35, p.z, col, power, reach); L.p0 = power; L.dur = L.t = dur; }
  lamp(x, y, z, col, power, reach) {
    const L = { pos: new THREE.Vector3(x, y, z), at: new THREE.Vector3(x, y, z), col, power, reach, cube: -1, t: 0, dur: 0 };
    this.lights.push(L); return L;
  }
  unlamp(L) { const i = this.lights.indexOf(L); if (i >= 0) this.lights.splice(i, 1); if (L.cube >= 0) { this.cubes[L.cube].of = null; L.cube = -1; } }
  update(dt) {
    this.clock += dt;
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const b = this.blasts[i]; if (b.fresh) b.fresh = false; else b.age += Math.min(dt, 0.05);
      if (b.age >= b.B.smoke) { this.drop(b.mesh); this.blasts.splice(i, 1); } else this.stepBlast(b);
    }
    for (let i = this.lights.length - 1; i >= 0; i--) { const L = this.lights[i]; if (!L.dur) continue; L.t -= Math.min(dt, 0.05); if (L.t <= 0) this.unlamp(L); else L.power = L.p0 * (L.t / L.dur) ** 1.6; }
  }
  clear() {
    this.clock += 1; this.sweep(); for (const b of this.blasts) this.drop(b.mesh); this.blasts.length = 0;
    for (const L of [...this.lights]) this.unlamp(L);
    this.idle();
  }
  idle() { this.litQuad.visible = this.putQuad.visible = false; cover.uCovR.value.z = 0; this.hot = false; }

  // -------------------------------------------------------------- drawing
  // the distance from a new light to the walls around it, once. Only the map: a player would leave his shadow standing there
  shadowCube(L, i) {
    const r = this.r, S = this.scene, hidden = [], mat = S.overrideMaterial, auto = r.autoClear, tone = r.toneMapping, fog = S.fog;
    for (const o of S.children) if (o.visible && !o.isLight && (!this.still.has(o) || o.material?.alphaTest > 0)) { o.visible = false; hidden.push(o); }
    S.overrideMaterial = this.distMat; r.autoClear = true; S.fog = null; this.cubeCam.renderTarget = this.cubes[i].rt; this.cubeCam.position.copy(L.at);
    this.cubeCam.update(r, S);
    S.overrideMaterial = mat; r.autoClear = auto; r.toneMapping = tone; S.fog = fog; for (const o of hidden) o.visible = true;
  }
  // what a piece of the map is drawn with in the depth picture: the same sides and the same holes as in the real one (null: it has no depth, like the sky)
  depthSkin(o) {
    const own = this.ownDepth, one = (m) => {
      if (!m.depthWrite) return null;
      let d = own.get(m); if (d) return d;
      if (m.alphaTest > 0) d = new THREE.MeshBasicMaterial({ map: m.map, alphaTest: m.alphaTest, colorWrite: false, side: m.side });
      else if (o.customDepthMaterial && m.side === THREE.DoubleSide) {   // (mapbaked.js: its shadow knows the holes)
        const c = o.customDepthMaterial; d = c.clone(); d.onBeforeCompile = c.onBeforeCompile; d.customProgramCacheKey = c.customProgramCacheKey; d.colorWrite = false;
      } else d = new THREE.MeshBasicMaterial({ colorWrite: false, side: m.side });
      own.set(m, d); return d;
    };
    return Array.isArray(o.material) ? o.material.map(m => one(m) || this.depthMat) : one(o.material);
  }
  resize() {
    const s = this.r.getDrawingBufferSize(this.size), W = s.x, H = s.y;
    if (this.depthRT.width !== W || this.depthRT.height !== H) this.depthRT.setSize(W, H);
    const w = Math.max(2, Math.round(W * this.scale)), h = Math.max(2, Math.round(H * this.scale));
    if (this.volRT.width !== w || this.volRT.height !== h) { this.volRT.setSize(w, h); this.lightRT.setSize(w, h); for (const g of this.glowRT) g.setSize(Math.ceil(W / 8), Math.ceil(H / 8)); }
    this.u.uPx.value.set(1 / w, 1 / h); this.u.uLow.value.set(w, h); cover.uCovR.value.set(1 / W, 1 / H, 1, 0);
  }
  // before the scene is drawn. full: the picture is only the inside of a cloud (the game's overlay): nothing to do
  prepare(cam, full) {
    if (full || !(this.smokes.size || this.fires.size || this.blasts.length || this.lights.length)) { this.idle(); return; }
    const r = this.r, S = this.scene, u = this.u, sun = this.sun, target = r.getRenderTarget(), auto = r.autoClear;
    this.resize(); cam.updateMatrixWorld(); r.autoClear = false;
    u.uCam.value.set(cam.near, cam.far, cam.isOrthographicCamera ? 1 : 0, 0); cover.uCovN.value.copy(u.uCam.value); cam.getWorldDirection(u.uFwd.value);
    u.uTime.value = this.clock % 1000; u.uSteps.value = this.steps; u.uFrame.value = (u.uFrame.value + 5.588238) % 357.6;   // (another grain every frame: the eye averages it out)
    const map = r.shadowMap.enabled && sun.shadow.map; u.uSunMap.value = map ? map.texture : this.white;
    u.uSun.value.set(0, 0, 0, 0); { const d = this.sunDir || (this.sunDir = new THREE.Vector3().subVectors(sun.position, sun.target.position).normalize()); u.uSun.value.set(d.x, d.y, d.z, map ? 1 : 0); }
    // the four strongest lights here; each keeps its cube map as long as it is one of them
    const c = cam.position, best = this.lights.filter(L => L.power > 0.02).sort((a, b) => b.power / (4 + b.pos.distanceToSquared(c)) - a.power / (4 + a.pos.distanceToSquared(c))).slice(0, LIGHTS);
    for (let i = 0; i < LIGHTS; i++) { const q = this.cubes[i]; if (q.of && !best.includes(q.of)) { q.of.cube = -1; q.of = null; } u.uLP.value[i].set(0, 0, 0, 0); }
    for (const L of best) {
      if (L.cube < 0) { L.cube = this.cubes.findIndex(q => !q.of); this.cubes[L.cube].of = L; this.shadowCube(L, L.cube); }
      u.uLP.value[L.cube].set(L.pos.x, L.pos.y, L.pos.z, L.reach); u.uLC.value[L.cube].fromArray(L.col).multiplyScalar(L.power);
    }
    // 1: depth. Of the map only what the picture shows, or the smoke is cut off by something nobody sees: a wall seen from behind is not drawn,
    // and fences and leaves have holes. Shadows wait for the picture itself (here half the scene is hidden)
    if (!this.skins) this.skins = [...this.still].filter(o => o.material).map(o => ({ o, m: this.depthSkin(o) }));
    const mat = S.overrideMaterial, fog = S.fog, back = S.background, sm = r.shadowMap, redraw = sm.needsUpdate, autoS = sm.autoUpdate, seen = S.children.filter(o => o.visible && !o.isLight);
    const hide = [this.root, ...this.extras()].filter(o => o && o.visible); sm.needsUpdate = sm.autoUpdate = false; S.background = null;   // (a background would clear the depth between the two halves)
    for (const o of hide) o.visible = false; for (const { o } of this.skins) o.visible = false;
    S.overrideMaterial = this.depthMat; r.setRenderTarget(this.depthRT); r.clear(); r.render(S, cam); S.overrideMaterial = null;
    for (const o of seen) o.visible = false;
    const shown = new Set(seen), drawn = this.skins.filter(k => k.m && shown.has(k.o)); for (const k of drawn) { k.was = k.o.material; k.o.material = k.m; k.o.visible = true; }
    r.render(S, cam); for (const k of drawn) k.o.material = k.was;
    for (const o of seen) o.visible = true; for (const o of hide) o.visible = true;
    S.overrideMaterial = mat; S.background = back; sm.needsUpdate = redraw; sm.autoUpdate = autoS;
    const col = this.oldCol || (this.oldCol = new THREE.Color()), alpha = r.getClearAlpha(); r.getClearColor(col); r.setClearColor(0, 0);
    const burning = this.fires.size > 0 || this.blasts.some(b => b.age < b.B.fire * 1.6);
    // where the players are seen, in the colour of the depth picture: the hot air leaves them alone
    if (burning) {
      r.clear(true, false, false); const B = new Set(this.bodies().filter(o => o.visible));
      if (B.size) {
        const off = S.children.filter(o => o.visible && !o.isLight && !B.has(o)), labels = this.extras().filter(o => o && o.visible), bg = S.background, sh = r.shadowMap.autoUpdate;
        for (const o of off) o.visible = false; for (const o of labels) o.visible = false;
        S.background = null; r.shadowMap.autoUpdate = false; S.overrideMaterial = this.bodyMat; r.render(S, cam);
        S.overrideMaterial = mat; r.shadowMap.autoUpdate = sh; S.background = bg; for (const o of off) o.visible = true; for (const o of labels) o.visible = true;
      }
    }
    // 2: volumes
    r.setRenderTarget(this.volRT); r.clear(); r.render(this.volScene, cam);
    // 3: light on the scene
    this.litQuad.visible = best.length > 0;
    if (best.length) {
      const m = this.lightMat.uniforms; m.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); m.uInv.value.copy(m.uVP.value).invert(); m.uTexel.value.set(1 / this.size.x, 1 / this.size.y); m.uTraces.value = this.traces;
      r.setRenderTarget(this.lightRT); r.clear(); this.pass(this.lightMat, this.lightRT);
    }
    // 4: glow (smoke alone has none)
    const G = this.glowMat.uniforms, g = this.glowRT;
    if (burning) {
      G.uTex.value = this.volRT.textures[0]; G.uFirst.value = 1; G.uStep.value.set(1.6 / g[0].width, 0); this.pass(this.glowMat, g[0]);
      G.uTex.value = g[0].texture; G.uFirst.value = 0; G.uStep.value.set(0, 1.6 / g[0].height); this.pass(this.glowMat, g[1]);
    } else if (this.glowed !== false) { r.setRenderTarget(g[1]); r.clear(); }
    this.glowed = burning; this.hot = burning && !cam.isOrthographicCamera; this.putQuad.visible = true;
    r.setClearColor(col, alpha); r.setRenderTarget(target); r.autoClear = auto; S.fog = fog;
  }
  // after the scene, before the gun: the air over a fire and the shock wave of a blast bend what is behind them
  finish() {
    if (!this.hot) return;
    const r = this.r, W = this.size.x, H = this.size.y;
    if (!this.pic || this.pic.image.width !== W || this.pic.image.height !== H) { this.pic?.dispose(); this.pic = new THREE.FramebufferTexture(W, H); this.pic.minFilter = this.pic.magFilter = THREE.LinearFilter; }
    r.copyFramebufferToTexture(this.pic);
    const u = this.hazeMat.uniforms; u.uPic.value = this.pic; u.uStep.value.set(3 / this.volRT.width, 3 / this.volRT.height); u.uAsp.value = W / H; u.uDot.value.set(1 / W, 1 / H);
    this.pass(this.hazeMat, null);
  }
  // compile and draw everything once while the match loads
  warm(cam) {
    const at = new THREE.Vector3(72, 2, 72); this.smoke({ id: -1, x: 72, y: 2, z: 72, age: 3, left: 9 }); this.fire({ id: -1, x: 72, y: 2, z: 72, left: 4 }, [[72, 72]]); this.blast(at, 'he');
    for (const m of this.volScene.children) m.frustumCulled = false;
    this.prepare(cam, false); this.hot = true; this.finish(); this.clear();
  }
  dispose() {
    this.clear(); cover.uCovA.value = cover.uCovI.value = null;
    for (const t of [this.depthRT, this.volRT, this.lightRT, ...this.glowRT, this.noise, ...this.cubes.map(c => c.rt)]) t.dispose();
    this.depthRT.depthTexture.dispose(); this.pic?.dispose(); this.white.dispose(); this.box.dispose(); this.tri.dispose();
    for (const m of [this.depthMat, this.bodyMat, this.distMat, this.lightMat, this.glowMat, this.hazeMat, this.litQuad.material, this.putQuad.material, ...Object.values(this.volMats), ...this.ownDepth.values()]) m.dispose();
    this.root.remove(this.litQuad, this.putQuad);
  }
}

// ---------------------------------------------------------------- sparks, embers and clods: flown on the graphics card, written once when they start
const BITS = 768;
export class Bits {
  constructor(root) {
    const g = this.geo = new THREE.InstancedBufferGeometry(), slot = (n) => new THREE.InstancedBufferAttribute(new Float32Array(BITS * n), n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = BITS;
    g.setAttribute('ia', this.a = slot(4)); g.setAttribute('ib', this.b = slot(4)); g.setAttribute('ic', this.c = slot(4)); g.setAttribute('id', this.d = slot(4));
    // ia: start, time; ib: speed, life; ic: colour, 1 = glows / 0 = a clod; id: floor, width, gravity, drag
    this.mesh = new THREE.Mesh(g, behindSmoke(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, ...over, uniforms: { uTime: { value: 0 }, uPx: { value: 0 } }, vertexShader: `
attribute vec4 ia, ib, ic, id; uniform float uTime, uPx; varying vec3 vC; varying vec2 vP; varying float vK;
vec3 at(float t) { float e = (1.0 - exp(-id.w * t)) / id.w; vec3 p = ia.xyz + ib.xyz * e; p.y -= id.z * (t - e) / id.w; p.y = max(p.y, id.x + 0.02); return p; }
void main() {
  float t = uTime - ia.w, k = t / ib.w; vC = vec3(0.0); vP = position.xy; vK = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (ib.w <= 0.0 || t < 0.0 || k >= 1.0) return;
  bool hot = ic.w > 0.5; vec3 p = at(t), q = at(max(t - (hot ? 0.035 : 0.012), 0.0));
  vec4 a = viewMatrix * vec4(p, 1.0), b = viewMatrix * vec4(q, 1.0); if (a.z > -0.12 || b.z > -0.12) return;
  vec2 d = a.xy / a.z - b.xy / b.z; float L = length(d); d = L > 1e-5 ? -d / L : vec2(0.0, 1.0);
  float w = max(id.y, uPx * -a.z * 0.7); vec4 v = mix(b, a, position.x); v.xy += d * (position.x * 2.0 - 1.0) * w + vec2(-d.y, d.x) * position.y * w;
  gl_Position = projectionMatrix * v; vP.x = position.x * 2.0 - 1.0; vK = hot ? 1.0 : 0.0;
  vC = hot ? mix(ic.rgb, ic.rgb * vec3(0.75, 0.28, 0.12), k) * min(1.0, (1.0 - k) * 2.5) * min(1.0, id.y / w * 1.5) : ic.rgb * min(1.0, (1.0 - k) * 4.0);
  if (!hot) vK = -min(1.0, (1.0 - k) * 4.0);
}`, fragmentShader: `
varying vec3 vC; varying vec2 vP; varying float vK;
void main() { float e = 1.0 - smoothstep(vK > 0.0 ? 0.1 : 0.7, 1.0, abs(vP.y)); if (vK > 0.0) { e *= 1.0 - smoothstep(0.5, 1.0, -vP.x); gl_FragColor = vec4(vC * e, 0.35 * e); } else gl_FragColor = vec4(vC * e, -vK * e); }` }), true));
    this.mesh.frustumCulled = false; this.mesh.visible = false; root.add(this.mesh); this.i = 0; this.t = 0; this.end = 0;
  }
  add(x, y, z, vx, vy, vz, col, life, { hot = true, floor = -99, w = 0.012, g = 9.8, drag = 1.2 } = {}) {
    const i = this.i++ % BITS, k = i * 4; this.a.array.set([x, y, z, this.t], k); this.b.array.set([vx, vy, vz, life], k); this.c.array.set([col[0], col[1], col[2], hot ? 1 : 0], k); this.d.array.set([floor, w, g, drag], k);
    for (const at of [this.a, this.b, this.c, this.d]) { at.addUpdateRange(k, 4); at.needsUpdate = true; }
    this.end = Math.max(this.end, this.t + life); this.mesh.visible = true;
  }
  update(dt, cam) {
    if (!this.mesh.visible) return;
    this.t += Math.min(dt, 0.05); if (this.t > this.end) { this.mesh.visible = false; return; }   // (the clock never goes back: the old bits are still on the graphics card and would fly again)
    const u = this.mesh.material.uniforms; u.uTime.value = this.t; u.uPx.value = 2 * Math.tan((cam.fov || 60) * Math.PI / 360) / Math.max(1, innerHeight);
  }
  dispose() { this.geo.dispose(); this.mesh.material.dispose(); }
}
