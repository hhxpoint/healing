// 石灯：山谷里七座空着的灯座。把拾到的光放进去，那一处就亮起来，天黑时萤火会聚到灯下。
// 造型是「石灯笼」——基座、柱、火袋、笠、宝顶五件，和石头用同一套着色器，所以是同一幅画里的东西。
import * as THREE from 'three';
import { createStoneMaterial } from './dressing.js';

// 一件一件摞起来，一共一米三六：到人的腰上面一点，像山路边会有的那种石灯笼。
// 火袋是四根角柱围出来的空笼子，光从四面透出来——实心的盒子会把灯芯挡死。
const PARTS = [
  { w: 0.60, h: 0.15, d: 0.60, y: 0.075, ox: 0, oz: 0 }, // 基座
  { w: 0.20, h: 0.50, d: 0.20, y: 0.40, ox: 0, oz: 0 }, // 柱
  { w: 0.46, h: 0.07, d: 0.46, y: 0.69, ox: 0, oz: 0 }, // 火袋底盘
  { w: 0.08, h: 0.28, d: 0.08, y: 0.865, ox: 0.19, oz: 0.19 }, // 角柱 ×4
  { w: 0.08, h: 0.28, d: 0.08, y: 0.865, ox: -0.19, oz: 0.19 },
  { w: 0.08, h: 0.28, d: 0.08, y: 0.865, ox: 0.19, oz: -0.19 },
  { w: 0.08, h: 0.28, d: 0.08, y: 0.865, ox: -0.19, oz: -0.19 },
  { w: 0.52, h: 0.17, d: 0.52, y: 1.06, ox: 0, oz: 0, cone: true }, // 笠（四坡顶）
  { w: 0.12, h: 0.14, d: 0.12, y: 1.15, ox: 0, oz: 0 }, // 宝顶
];

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,252,232,1)');
  grd.addColorStop(0.14, 'rgba(255,236,178,0.92)');
  grd.addColorStop(0.4, 'rgba(255,206,120,0.34)');
  grd.addColorStop(1, 'rgba(255,190,96,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * @param places [{ x, z, name }] 灯座的位置
 * @returns group 要 add 进场景；list 每座灯的状态；light(i) 点灯；nearest(x, z) 找离得最近的一座
 */
export function createLanterns(field, places) {
  const group = new THREE.Group();
  const material = createStoneMaterial(field);
  const matrix = new THREE.Matrix4();
  const q = new THREE.Quaternion();

  // 五件各一个 InstancedMesh：所有灯座一共五次 draw
  for (const part of PARTS) {
    // 笠是四坡顶：一块方锥，比方板更像石灯笼的帽子
    const geometry = part.cone
      ? new THREE.ConeGeometry(part.w * 0.72, part.h, 4, 1).rotateY(Math.PI / 4)
      : new THREE.BoxGeometry(part.w, part.h, part.d, 1, 2, 1);
    const mesh = new THREE.InstancedMesh(geometry, material, places.length);
    places.forEach((p, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.turn || 0);
      // 角柱跟着灯的朝向转，所以先转到本地坐标再转回去
      const ox = (part.ox || 0) * Math.cos(p.turn || 0) - (part.oz || 0) * Math.sin(p.turn || 0);
      const oz = (part.ox || 0) * Math.sin(p.turn || 0) + (part.oz || 0) * Math.cos(p.turn || 0);
      matrix.compose(
        new THREE.Vector3(p.x + ox, field.heightAt(p.x, p.z) + part.y - 0.04, p.z + oz),
        q,
        new THREE.Vector3(1, 1, 1),
      );
      mesh.setMatrixAt(i, matrix);
    });
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  const tex = glowTexture();
  const list = places.map((p, i) => {
    const y = field.heightAt(p.x, p.z) + 0.865;
    // 灯芯：一点实的暖色（平涂的画法里，火是一块颜色，不是一团雾）
    const flame = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, color: 0xffd98a, depthWrite: false, transparent: true, opacity: 0 }),
    );
    flame.position.set(p.x, y, p.z);
    flame.scale.setScalar(0.3);
    // 外面再加一层加色的光
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }),
    );
    glow.position.set(p.x, y, p.z);
    glow.scale.setScalar(0.62);
    // 外面一圈光晕
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }),
    );
    halo.position.set(p.x, y + 0.1, p.z);
    halo.scale.setScalar(4.6);
    group.add(flame, glow, halo);
    return { ...p, i, y, flame, glow, halo, lit: 0, want: 0, pulse: i * 1.7 };
  });

  // 萤火：一盏灯四条，只在天黑后出来，绕着自己的灯打转。全部用一个 Points 画。
  const FLIES = 4;
  const total = places.length * FLIES;
  const positions = new Float32Array(total * 3);
  const phases = new Float32Array(total);
  const radii = new Float32Array(total);
  const heights = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    phases[i] = Math.random() * Math.PI * 2;
    radii[i] = 0.7 + Math.random() * 1.3;
    heights[i] = 0.8 + Math.random() * 0.9;
  }
  const flyGeo = new THREE.BufferGeometry();
  flyGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const flyMat = new THREE.PointsMaterial({
    map: tex,
    size: 0.115,
    sizeAttenuation: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0,
  });
  const flies = new THREE.Points(flyGeo, flyMat);
  flies.frustumCulled = false;
  group.add(flies);

  let clock = 0;
  let count = 0;

  return {
    group,
    list,
    get count() {
      return count;
    },
    /** 点一盏灯。已经亮着的返回 false。 */
    light(index) {
      const l = list[index];
      if (!l || l.lit) return false;
      l.lit = 1;
      l.want = 1;
      count += 1;
      return true;
    },
    /** 离 (x, z) 最近、且在 reach 以内的灯座 */
    nearest(x, z, reach) {
      let best = null;
      let bestD = reach;
      for (const l of list) {
        const d = Math.hypot(x - l.x, z - l.z);
        if (d < bestD) {
          bestD = d;
          best = l;
        }
      }
      return best;
    },
    /** @param dark 0 白天到 1 天黑：决定灯火和萤火的亮度 */
    update(dt, dark) {
      clock += dt;
      for (const l of list) {
        if (!l.lit) continue;
        // 灯芯微微跳，像风从旁边过
        const flick = 0.86 + 0.14 * Math.sin(clock * 7.3 + l.pulse) * Math.sin(clock * 2.1 + l.pulse);
        const strength = 0.35 + 0.65 * dark;
        l.flame.material.opacity = 0.95 * flick;
        l.flame.scale.setScalar(0.42 + 0.05 * flick);
        l.glow.material.opacity = 0.5 * flick * strength;
        l.glow.scale.setScalar(0.75 + 0.1 * flick + 0.6 * dark);
        l.halo.material.opacity = (0.1 + 0.32 * dark) * flick;
        l.halo.scale.setScalar(2.8 + 1.8 * dark);
      }
      if (count === 0 || dark < 0.04) {
        flyMat.opacity = 0;
        return;
      }
      flyMat.opacity = Math.min(1, dark * 1.4);
      let k = 0;
      for (const l of list) {
        for (let f = 0; f < FLIES; f++, k++) {
          const i3 = k * 3;
          if (!l.lit) {
            // 没点灯的萤火藏在地底下，省得画
            positions[i3 + 1] = -999;
            continue;
          }
          const a = clock * (0.35 + 0.12 * f) + phases[k];
          const r = radii[k] * (0.8 + 0.2 * Math.sin(clock * 0.6 + phases[k]));
          positions[i3] = l.x + Math.cos(a) * r;
          positions[i3 + 2] = l.z + Math.sin(a * 0.9) * r;
          positions[i3 + 1] = l.y + heights[k] + Math.sin(clock * 1.3 + phases[k] * 2) * 0.22;
        }
      }
      flyGeo.attributes.position.needsUpdate = true;
    },
  };
}
