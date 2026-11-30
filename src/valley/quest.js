// 玩法：山谷里的光，和七座空着的石灯。
//
//   走 → 拾起散落的光（会飞到你手里）→ 走到灯座按 E，把光放进去 → 那一处亮起来；
//   天黑以后，点着的灯下会聚来萤火。七盏都亮，山谷自己会走夜路。
//
// 画的部分一行没改，这里只往场景里加会发光的东西和一点目的。
import * as THREE from 'three';
import { TARN, TREE, HERO, RING, fromValley, pathAt, pathDistance } from './world.js';
import { createLanterns } from './lanterns.js';

const N_MOTES = 9;
const COLLECT = 4.0;
const REACH = 6.5;

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,253,238,1)');
  grd.addColorStop(0.16, 'rgba(255,240,186,0.9)');
  grd.addColorStop(0.42, 'rgba(255,214,132,0.34)');
  grd.addColorStop(1, 'rgba(255,198,108,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 在两点之间找离小路最近的位置，让光点落在人会走的地方。 */
function onPath(from, to, t) {
  const x0 = from[0] + (to[0] - from[0]) * t;
  const z0 = from[1] + (to[1] - from[1]) * t;
  let best = [x0, z0];
  let bestD = pathDistance(x0, z0);
  for (let ring = 1; ring <= 4; ring++) {
    const r = ring * 1.5;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const x = x0 + Math.cos(a) * r;
      const z = z0 + Math.sin(a) * r;
      const d = pathDistance(x, z);
      if (d < bestD) {
        bestD = d;
        best = [x, z];
      }
    }
  }
  return best;
}

/** 路右边 dv 米处 */
const beside = (u, dv) => fromValley(u, pathAt(u) + dv);

// 七座灯座：一座一盏话。都放在路边看得见的地方，最后一盏在石圈外沿。
const LAMPS = [
  { name: '大树', at: [TREE[0] + 3.2, TREE[1] + 3.4], line: '把光放低一点，树影就不会太长。' },
  { name: '坡上', at: beside(150, 5.5), line: '风从这边过，火苗歪了一下，又站直了。' },
  { name: '果园口', at: beside(252, 5.5), line: '果子还没熟，先让它们看清路。' },
  { name: '果园那头', at: beside(336, 5.5), line: '一盏灯照不了多远，够走到下一盏就行。' },
  { name: '池塘', at: beside(398, 6), line: '水面替你留了一份，等你回来取。' },
  { name: '观景台', at: fromValley(336, -212), line: '从这里看下去，山谷是一整块颜色，灯是上面几个点。' },
  { name: '石圈', at: [RING.at[0] - 7, RING.at[1] + 7], line: '九块石头围住一点火，像很多人围着同一件事。' },
];

export function createQuest({ scene, field, player, note, setHour, hourOf }) {
  const tex = glowTexture();
  const group = new THREE.Group();
  scene.add(group);

  const lanterns = createLanterns(
    field,
    LAMPS.map((l, i) => ({ x: l.at[0], z: l.at[1], name: l.name, turn: i * 1.1 })),
  );
  scene.add(lanterns.group);

  // ---- 散落的光 ----
  const motes = [];
  for (let i = 0; i < N_MOTES; i++) {
    let p;
    if (i < 3) {
      const d = 6.5 + i * 5.5;
      p = [HERO[0] * d, HERO[1] * d];
    } else if (i < 7) {
      p = onPath([0, 0], TARN.at, 0.20 + ((i - 3) / 4) * 0.62);
    } else {
      p = onPath(TARN.at, RING.at, 0.5 + (i - 7) * 0.3);
    }
    const [x, z] = p;
    const y = field.heightAt(x, z) + 1.45 + (i % 3) * 0.14;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        opacity: 0.9,
      }),
    );
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(1.1);
    group.add(sprite);
    motes.push({ sprite, x, y, z, phase: i * 0.9, got: false, grow: 0 });
  }

  const $ = (id) => document.getElementById(id);
  const elLit = $('lcount');
  const elCarry = $('ccount');
  const say = $('say');
  const prompt = $('prompt');

  let sayTimer = 0;
  function begin(text) {
    say.textContent = text;
    say.classList.add('on');
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => say.classList.remove('on'), 9000);
  }

  let audio = null;
  function chime(n) {
    if (!audio) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audio = new AC();
    }
    const ctx = audio;
    if (ctx.state === 'suspended') ctx.resume();
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const f = scale[n % scale.length] * (n >= scale.length ? 2 : 1);
    const t = ctx.currentTime;
    [1, 2.004].forEach((mult, k) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * mult;
      const g = ctx.createGain();
      g.gain.value = 0.0001;
      o.connect(g);
      g.connect(ctx.destination);
      g.gain.exponentialRampToValueAtTime(k === 0 ? 0.075 : 0.028, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (k === 0 ? 2.2 : 1.4));
      o.start(t);
      o.stop(t + 2.4);
    });
  }

  let carried = 0;
  let lit = 0;
  let ended = false;
  let clock = 0;
  let near = null;
  let promptShown = '';

  function refresh() {
    if (elLit) elLit.textContent = lit;
    if (elCarry) elCarry.textContent = carried;
  }

  function setPrompt(text) {
    if (text === promptShown) return;
    promptShown = text;
    if (!prompt) return;
    if (text) {
      prompt.textContent = text;
      prompt.classList.add('on');
    } else {
      prompt.classList.remove('on');
    }
  }

  function update(dt) {
    clock += dt;
    const px = player.x;
    const pz = player.z;

    // 看得见的那点光会自己飞过来
    for (const m of motes) {
      if (m.got) {
        if (m.grow > 0) {
          m.grow = Math.max(0, m.grow - dt * 2.0);
          m.sprite.scale.setScalar(1.1 + (1 - m.grow) * 5);
          m.sprite.material.opacity = m.grow;
          if (m.grow === 0) m.sprite.visible = false;
        }
        continue;
      }
      m.sprite.position.y = m.y + Math.sin(clock * 1.3 + m.phase) * 0.16;
      const pulse = 0.7 + 0.3 * Math.sin(clock * 2.4 + m.phase);
      m.sprite.material.opacity = 0.45 + 0.4 * pulse;
      m.sprite.scale.setScalar(1.0 + 0.15 * pulse);

      const d = Math.hypot(px - m.x, pz - m.z);
      if (d < COLLECT && Math.abs(player.y + 1.1 - m.y) < 3.4) {
        m.got = true;
        m.grow = 1;
        carried += 1;
        refresh();
        chime(carried + lit);
        note(carried === 1 ? '一束光' : `${carried} 束光在手`);
        if (carried === 1 && lit === 0) {
          setTimeout(() => {
            if (lit === 0) begin('路边立着一座空灯。走近，按 E 把光放进去。');
          }, 2600);
        }
      }
    }

    // 灯
    near = lanterns.nearest(px, pz, REACH);
    if (near && !ended) {
      setPrompt(near.lit ? 'E · 看看这盏灯' : carried > 0 ? 'E · 点灯' : 'E · 灯里是空的');
    } else {
      setPrompt('');
    }

    const hour = hourOf ? hourOf() : 18;
    const dark = Math.min(1, Math.max(0, (hour - 18.15) / 1.5));
    lanterns.update(dt, dark);
  }

  document.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyE' || !near) return;
    const lamp = LAMPS[near.i];
    if (near.lit) {
      begin(`${lamp.name} · ${lamp.line}`);
      return;
    }
    if (carried <= 0) {
      begin('灯里是空的。要去山谷里把光找回来。');
      return;
    }
    carried -= 1;
    if (lanterns.light(near.i)) {
      lit += 1;
      refresh();
      chime(5 + lit);
      begin(`${lamp.name} · ${lamp.line}`);
      // 每放下一束光，天色就往黄昏推一点：山谷的进度写在光里，不是写在数字里
      const before = hourOf ? hourOf() : 18;
      const after = Math.min(20.2, before + 0.5);
      setHour(after);
      if (before < 18.3 && after >= 18.3) note('天色晚了');
      if (lit >= LAMPS.length && !ended) {
        ended = true;
        setTimeout(() => {
          begin('七盏都亮了。山谷自己会走夜路。');
          note('七盏');
          setHour(20.2);
        }, 1500);
      }
    }
  });

  setTimeout(() => {
    if (carried === 0 && lit === 0) begin('沿着山路走，把散落的光拾起来。路边有空着的灯。');
  }, 5200);

  refresh();

  return { update, motes, lanterns };
}
