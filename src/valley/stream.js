// 溪：从西北山坡下来，横过谷坡，最后流进池塘。
//
// 水面是一条跟着河床走的带子，不是一块平的水泥板——所以它顺着山势往下淌。
// 着色器和池塘那面共用一套画法（映天、映云、岸边深一线），差别只在：溪的波纹顺着流向走，
// 而且只在河床低于水面的地方才画（水永远填不满高出来的石头，那是滩）。
import * as THREE from 'three';
import { COMMON } from '../lib/index.js';
import { createStoneMaterial } from './dressing.js';
import { heightAt, streamHalfWidth, streamPoint } from './world.js';

const U0 = 246;
const U1 = 406;
const DEPTH = 1.15;

const vertex = /* glsl */ `
out vec3 vWorld;
out vec2 vUv;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const fragment = /* glsl */ `
${COMMON}
precision highp samplerCube;
layout(location = 0) out vec4 outC;
in vec3 vWorld;
in vec2 vUv;
uniform vec3 uZenith, uMid, uHorizon, uGlow;
uniform samplerCube tClouds;

vec3 skyAt(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.3, pow(h, 0.8)));
  col = mix(col, uZenith, smoothstep(0.18, 0.85, h));
  vec4 c = texture(tClouds, d);
  return col * (1.0 - c.a) + c.rgb;
}

void main() {
  vec2 xz = vWorld.xz;
  float depth = vWorld.y - groundAt(xz);
  if (depth <= 0.0) discard;   // 水填不满的地方就是滩
  vec3 V = normalize(uCamPos - vWorld);
  float dist = distance(uCamPos, vWorld);
  // 水往低处走：波纹拉长，顺流跑得比池塘快
  float U = uWind.z * (0.5 + 0.5 * gustAt(xz));
  vec2 flow = uWind.xy * uTime;
  vec2 r1 = texture(tNoiseHi, (xz - flow * 0.9) / 4.1).rg - 0.5;
  vec2 r2 = texture(tNoiseHi, (xz.yx + flow * 1.2) / 1.4 + 0.4).ba - 0.5;
  // 顺流拉长的细纹
  float streak = texture(tNoiseHi, vec2(vUv.x * 0.6, vUv.y * 26.0 - uTime * 0.9)).r - 0.5;
  vec2 rip = (r1 * vec2(1.0, 0.45) + r2 * 0.35 * vec2(1.0, 0.5)) * 0.05 * U;
  rip += vec2(streak * 0.012, streak * 0.03) * U;
  rip *= smoothstep(0.0, 0.35, depth) / (1.0 + dist * 0.012);
  vec3 N = normalize(vec3(rip.x, 1.0, rip.y));
  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  vec3 mirror = mix(skyAt(normalize(R + vec3(0.0, 0.3, 0.0))), uMid * 1.05, 0.45);
  float shore = 1.0 - smoothstep(0.015, 0.10, R.y + r1.x * 0.03);
  mirror = mix(mirror, vec3(0.03, 0.115, 0.05) * (uSkyColor + uSunColor * 0.25), shore * 0.9);
  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  float shade = cloudAt(xz);
  // 浅水看得见卵石，深一点就变墨绿
  vec3 bed = mix(vec3(0.20, 0.24, 0.16), vec3(0.03, 0.09, 0.08), smoothstep(0.0, 1.2, depth)) * (uSkyColor + uSunColor * 0.3 * shade);
  vec3 col = mix(bed, mirror, clamp(fres * 1.1 + 0.14, 0.0, 1.0));
  float glint = pow(max(dot(R, uSunDir), 0.0), 420.0) * shade;
  col += uSunColor * glint * 2.5;
  // 岸边一条深线
  col = mix(vec3(0.05, 0.12, 0.08) * (uSkyColor + uSunColor * 0.25), col, smoothstep(0.03, 0.26, depth));
  // 白水：水浅又流得急的地方泛起一线白
  float riffle = smoothstep(0.25, 0.05, depth) * (0.5 + 0.5 * sin(vUv.x * 40.0 + uTime * 3.0)) * smoothstep(0.0, 0.2, depth);
  col = mix(col, vec3(0.86, 0.9, 0.86) * (uSkyColor * 0.8 + uSunColor * 0.5), riffle * 0.35);
  float alpha = smoothstep(0.0, 0.07, depth);
  outC = vec4(applyFog(col, vWorld), alpha);
}
`;

/** 沿溪心取点，水位比河床高一点，并抹平接缝处的锯齿 */
function ribbon() {
  const N = 200;
  const pos = [];
  const uv = [];
  const idx = [];
  const level = [];
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const u = U0 + ((U1 - U0) * i) / N;
    const [x, z] = streamPoint(u);
    pts.push([x, z, u]);
    level.push(heightAt(x, z) + DEPTH);
  }
  // 水位做一次平滑：石头缝里不该一格一格地跳
  const smoothLevel = level.map((_, i) => {
    let sum = 0;
    let n = 0;
    for (let k = -4; k <= 4; k++) {
      const j = i + k;
      if (j >= 0 && j <= N) {
        sum += level[j];
        n++;
      }
    }
    return sum / n;
  });
  for (let i = 0; i <= N; i++) {
    const [x, z, u] = pts[i];
    const [xn, zn] = streamPoint(Math.min(U1, u + 1.2));
    const [xp, zp] = streamPoint(Math.max(U0, u - 1.2));
    let tx = xn - xp;
    let tz = zn - zp;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const hw = streamHalfWidth(u) * 2.3;
    pos.push(x - tz * hw, smoothLevel[i], z + tx * hw);
    pos.push(x + tz * hw, smoothLevel[i], z - tx * hw);
    uv.push(0, i / N, 1, i / N);
    if (i < N) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** 过溪的踏石：七块石板横着摆，正好一步一步踩过去 */
function steppingStones(field) {
  const material = createStoneMaterial(field);
  const group = new THREE.Group();
  const geometry = new THREE.BoxGeometry(1, 1, 1, 2, 1, 2);
  const mesh = new THREE.InstancedMesh(geometry, material, 7);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const [cx, cz] = streamPoint(331);
  // 顺着流向的切线，踏石的长边顺着它，人横着踩过去
  const [ax, az] = streamPoint(332.6);
  const [bx, bz] = streamPoint(329.4);
  let tx = ax - bx;
  let tz = az - bz;
  const len = Math.hypot(tx, tz) || 1;
  tx /= len;
  tz /= len;
  const turn = Math.atan2(tx, tz);
  for (let i = 0; i < 7; i++) {
    const t = (i / 6 - 0.5) * 8.6;
    const x = cx - tz * t + (i % 2 ? 0.18 : -0.18);
    const z = cz + tx * t;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn + (i % 2 ? 0.08 : -0.06));
    m.compose(
      new THREE.Vector3(x, heightAt(x, z) + 0.55, z),
      q,
      new THREE.Vector3(1.05, 0.36, 1.6),
    );
    mesh.setMatrixAt(i, m);
  }
  mesh.frustumCulled = false;
  group.add(mesh);
  return group;
}

export function createStream(field, sky) {
  const u = sky.uniforms;
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: {
      ...field.uniforms,
      uZenith: u.uZenith,
      uMid: u.uMid,
      uHorizon: u.uHorizon,
      uGlow: u.uGlow,
      tClouds: u.tClouds,
    },
    transparent: true,
    depthWrite: false,
    // 带子是手搓的三角形，法线朝哪边都有可能：两面都画，省得看不见
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(ribbon(), material);
  mesh.renderOrder = 5;
  mesh.frustumCulled = false;

  const group = new THREE.Group();
  group.add(mesh);
  group.add(steppingStones(field));
  return group;
}
