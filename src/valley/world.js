// The valley: you start on the shoulder of a hill beside one great tree, the land falls away ahead to a tarn on
// the valley floor, wooded hills close it in on both sides and behind, and far off, past a plain of fields, are
// mountains. Plain functions of (x, z), read once by the field and by the far land.

/** The way the valley runs from the start, a unit vector (x, z). */
export const HERO = [0.6, 0.8];
const [DX, DZ] = HERO;

/** Where you start, the great tree, and the tarn: [x, z]. */
export const START = [0, 0];
export const TREE = fromValley(9, -13);
/** Where the village stands, (u, v): near enough to be seen as a village, on a rise of its own. */
export const VILLAGE = [740, -210];
export const TARN = { at: fromValley(415, 38), rx: 46, rz: 27, level: 0 };
/** 池塘那头的石圈：九块立石围成一圈，站在一座小丘的顶上。 */
export const RING = { at: fromValley(470, -112), r: 9, reach: 30 };

/** (metres down the valley, metres to the right of it) to (x, z). */
export function fromValley(u, v) {
  return [u * DX - v * DZ, u * DZ + v * DX];
}

function hash(ix, iz, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function vnoise(x, z, seed) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = hash(ix, iz, seed);
  const b = hash(ix + 1, iz, seed);
  const c = hash(ix, iz + 1, seed);
  const d = hash(ix + 1, iz + 1, seed);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

/** 0 to 1, mostly near 0.5. */
export function fbm(x, z, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * vnoise(x, z, seed + o * 17);
    norm += amp;
    amp *= 0.5;
    x = x * 2.03 + 11.7;
    z = z * 2.03 - 5.3;
  }
  return sum / norm;
}

/** Sharp crests and broad flanks, 0 to 1: mountains. */
function ridged(x, z, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const n = 1 - Math.abs(2 * vnoise(x, z, seed + o * 13) - 1);
    sum += amp * n * n;
    norm += amp;
    amp *= 0.42;
    x = x * 2.07 + 3.1;
    z = z * 2.07 - 8.9;
  }
  return sum / norm;
}

export const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 0 in the middle of the tarn, 1 at its shore, more outside. */
export function tarnDistance(x, z) {
  const dx = x - TARN.at[0];
  const dz = z - TARN.at[1];
  // its long side lies across the valley, and its shore wanders
  const u = dx * DX + dz * DZ;
  const v = -dx * DZ + dz * DX;
  const wobble = 1 + 0.16 * Math.sin(Math.atan2(u, v) * 3 + 0.7) + 0.09 * Math.sin(Math.atan2(u, v) * 7 + 2.1);
  return Math.hypot(v / TARN.rx, u / TARN.rz) / wobble;
}

/** Where the river runs: metres to the right of the valley's line, at u metres down it. */
function riverLine(u) {
  return 60 + 330 * Math.sin(u / 520 + 0.6) + 80 * Math.sin(u / 170 + 2) + 900 * Math.exp(-Math.max(u, -400) / 350);
}

/** How far (x, z) is from the middle of the river, metres. */
export function riverDistance(x, z) {
  const u = x * DX + z * DZ;
  const v = -x * DZ + z * DX;
  const slope = (330 / 520) * Math.cos(u / 520 + 0.6) + (80 / 170) * Math.cos(u / 170 + 2) - (u > -400 ? (900 / 350) * Math.exp(-u / 350) : 0);
  return Math.abs(v - riverLine(u)) / Math.sqrt(1 + slope * slope);
}

/** 溪从西北的山坡下来，在 u 246 到 404 之间横过谷坡，最后流进池塘。 */
function streamV(u) {
  const t = Math.min(1, Math.max(0, (u - 246) / 158));
  // 越往下越缓，中间带两处小弯
  return -238 + 222 * Math.pow(t, 0.82) + 8 * Math.sin((u - 246) / 16);
}
/** 溪的半宽（米）：源头窄，近了池塘宽。 */
export function streamHalfWidth(u) {
  const t = Math.min(1, Math.max(0, (u - 246) / 158));
  return 2.6 + 1.9 * t;
}
/** 溪心在 u 处的世界坐标。 */
export function streamPoint(u) {
  const v = streamV(u);
  return [u * DX - v * DZ, u * DZ + v * DX];
}
/** (x, z) 到溪心的距离，米。 */
export function streamDistance(x, z) {
  const u = x * DX + z * DZ;
  const v = -x * DZ + z * DX;
  if (u < 236 || u > 414) return 999;
  const eps = 1.5;
  const slope = (streamV(Math.min(414, u + eps)) - streamV(Math.max(236, u - eps))) / (2 * eps);
  return Math.abs(v - streamV(u)) / Math.sqrt(1 + slope * slope);
}

/** 0 to 1: how much of the far land at (x, z) is ploughed and hedged, the fields round the hamlet. */
export function fieldsAt(x, z) {
  const u = x * DX + z * DZ;
  const v = -x * DZ + z * DX;
  const d = Math.hypot((u - 1350) / 1000, (v + 60) / 820) + (fbm(x / 600 + 4, z / 600 + 8, 2, 83) - 0.5) * 0.4;
  // (it begins a little way past where the walk ends)
  return (1 - smooth(0.8, 1.0, d)) * smooth(545, 640, Math.hypot(x, z));
}

/** 0 to 1: forest on the far land at (x, z). None near the walk, none on the fields or the river's banks. */
export function forestAt(x, z) {
  const r = Math.hypot(x, z);
  let f = smooth(0.44, 0.52, fbm(x / 1700 + 7.3, z / 1700 + 3.1, 4, 91) * 0.72 + fbm(x / 430 + 1.7, z / 430 + 5.9, 3, 97) * 0.28);
  // the hills carry more of it than the plain
  f = Math.max(f, smooth(55, 120, land(x, z)) * smooth(0.36, 0.5, fbm(x / 900 + 2.2, z / 900 + 6.1, 3, 101)));
  f *= smooth(820, 1500, r) * smooth(30, 170, riverDistance(x, z)) * (1 - fieldsAt(x, z));
  return f;
}

function land(x, z) {
  const u = x * DX + z * DZ;
  const v = -x * DZ + z * DX;
  const r = Math.hypot(x, z);
  // rolling ground, calmer where you start so the crest is one clean line against the sky
  let h = (fbm(x / 260 + 3.1, z / 260 - 1.7, 4, 1) - 0.5) * 20 * (0.25 + 0.75 * smooth(60, 420, r));
  h += (fbm(x / 70 + 9.3, z / 70 + 4.1, 3, 5) - 0.5) * 3.0;
  // rises and hollows a stone's throw across, so the meadow is a land of its own and not one sheet (they die away
  // on the far plain, which is too coarsely made to carry them)
  let roll = (fbm(x / 120 + 1.7, z / 120 + 6.3, 2, 13) - 0.5) * 24 * smooth(14, 90, r) * (1 - smooth(900, 1800, r));
  roll += (fbm(x / 48 + 8.1, z / 48 + 2.9, 2, 17) - 0.5) * 5.5 * smooth(10, 50, r) * (1 - smooth(500, 900, r));
  // (down the middle of the view from the start they may dip but not rise: the valley is what is to be seen, and the
  // rises stand to either side of it)
  if (roll > 0) roll *= 1 - 0.9 * Math.exp(-((v / 95) ** 2)) * smooth(0, 40, u) * (1 - smooth(300, 460, u));
  h += roll;
  // the hill you start on, a long shoulder
  h += 54 * Math.exp(-((u + 30) ** 2) / (2 * 185 ** 2) - (v * v) / (2 * 330 ** 2));
  // the village's rise
  h += 17 * Math.exp(-((u - VILLAGE[0]) ** 2 + (v - VILLAGE[1]) ** 2) / (2 * 95 ** 2));
  // the valley floor, a broad shallow dish round the tarn
  h -= 5 * Math.exp(-((u - 420) ** 2) / (2 * 160 ** 2) - ((v - 40) ** 2) / (2 * 220 ** 2));
  // the knoll on the far side of the tarn, where the stones stand: a low dome with a wide skirt, so the path up
  // it is a walk and not a climb
  h += 19 * Math.exp(-((u - 470) ** 2) / (2 * 74 ** 2) - ((v + 112) ** 2) / (2 * 66 ** 2));
  // 观景山：东侧一道 66 米高的山肩，顶上平一点，路能走上去
  h += 66 * Math.exp(-((u - 336) ** 2) / (2 * 104 ** 2) - ((v + 218) ** 2) / (2 * 92 ** 2));
  // 溪槽：沿着溪线挖下去两米四，两岸自然立住
  {
    const sd = streamDistance(x, z);
    if (sd < 16) {
      const sw = streamHalfWidth(u);
      h -= 2.1 * (1 - smooth(sw * 0.35, sw * 1.9, sd));
    }
  }
  // the orchard's slope, a long even fall to the south-east: land that was cleared and planted
  h += 5.5 * Math.exp(-((u - 292) ** 2) / (2 * 118 ** 2) - ((v - 18) ** 2) / (2 * 96 ** 2));
  // (and the shallow fold the path crosses on its way up, which keeps the knoll from reading as a bump in a field)
  h -= 3.2 * Math.exp(-((u - 442) ** 2) / (2 * 52 ** 2) - ((v + 66) ** 2) / (2 * 44 ** 2));
  // wooded hills to either side, and behind
  const side = Math.abs(v) + 160 * (fbm(u / 520 + 5, v / 520, 2, 31) - 0.5);
  h += 120 * smooth(430, 1500, side) * (0.6 + 0.8 * fbm(x / 800 + 2, z / 800 + 9, 3, 37));
  h += 95 * smooth(260, 1200, -u);
  // a river crosses the plain to the right of the walk: the land lies down to it
  const river = riverDistance(x, z);
  if (river < 420) {
    const level = -9 - u * 0.0035;
    // (only across low ground: where its line meets the hills it is lost behind them, not cut through them)
    h += (level - h) * Math.exp(-(river * river) / (2 * 150 * 150)) * (1 - smooth(22, 60, h));
  }
  return h;
}

const tarnFloor = land(TARN.at[0], TARN.at[1]);
TARN.level = tarnFloor - 0.55;

export function heightAt(x, z) {
  let h = land(x, z);
  const t = tarnDistance(x, z);
  if (t < 2.2) {
    // level ground round the water, a bank, and a bed that deepens to the middle
    const flat = 1 - smooth(1.25, 2.2, t);
    h += (tarnFloor - h) * flat;
    h -= 2.4 * (1 - smooth(0.25, 1.06, t));
  }
  return h;
}

/** 主路在 u 处的 v（中线），果园沿它两侧排树，所以两边共用一个式子。 */
export function pathAt(u) {
  return -4 + 30 * Math.sin(u / 95) + 9 * Math.sin(u / 37 + 1.3) + (u / 372) * 22;
}

/** How far (x, z) is from the middle of the nearest footpath, metres. */
export function pathDistance(x, z) {
  const u = x * DX + z * DZ;
  const v = -x * DZ + z * DX;
  let best = 1e3;
  // one runs from the tree down to the tarn
  if (u >= -60 && u <= 372) {
    const pv = pathAt(u);
    const slope = (30 / 95) * Math.cos(u / 95) + (9 / 37) * Math.cos(u / 37 + 1.3) + 22 / 372;
    // it peters out at both ends
    const ends = Math.max(0, 14 - (u + 60), 14 - (372 - u)) * 0.12;
    best = Math.abs(v - pv) / Math.sqrt(1 + slope * slope) + ends;
  }
  // a second crosses it on the slope, from the groves on one side of the valley to those on the other
  if (v > -250 && v < 280) {
    const pu = 236 + 34 * Math.sin(v / 80 + 0.6) + 10 * Math.sin(v / 29);
    const slope = (34 / 80) * Math.cos(v / 80 + 0.6) + (10 / 29) * Math.cos(v / 29);
    const ends = Math.max(0, 14 - (v + 250), 14 - (280 - v)) * 0.12;
    best = Math.min(best, Math.abs(u - pu) / Math.sqrt(1 + slope * slope) + ends);
  }
  // and a third leaves the tarn for the road to the village
  if (u > 428 && u < 640) {
    const pv = -30 - (u - 428) * 0.7 + 9 * Math.sin(u / 24);
    const slope = -0.7 + (9 / 24) * Math.cos(u / 24);
    const ends = Math.max(0, 14 - (u - 428)) * 0.12;
    best = Math.min(best, Math.abs(v - pv) / Math.sqrt(1 + slope * slope) + ends);
  }
  // and a fourth climbs from the far bank of the tarn up to the stones on the knoll
  if (u > 418 && u < 464) {
    const pv = -28 - 1.62 * (u - 418) + 5 * Math.sin(u / 16);
    const slope = -1.62 + (5 / 16) * Math.cos(u / 16);
    // it fades in at the shore and stops a little short of the ring
    const ends = Math.max(0, 12 - (u - 418), 12 - (464 - u)) * 0.14;
    best = Math.min(best, Math.abs(v - pv) / Math.sqrt(1 + slope * slope) + ends);
  }
  // 第五条：从果园那头分岔，往北过溪，爬上观景山（这条是顺着 v 走的，所以拿 v 当参数）
  if (v < -6 && v > -226) {
    const pu = 318 + (18 * (-v - 6)) / 220 + 4 * Math.sin(v / 11);
    const slope = 18 / 220 + (4 / 11) * Math.cos(v / 11);
    const ends = Math.max(0, 12 + v + 6, 12 + 226 + v) * 0.1;
    best = Math.min(best, Math.abs(u - pu) / Math.sqrt(1 + slope * slope) + ends);
  }
  return best;
}

export function paint(x, z) {
  // lush nearly everywhere: summer. A little straw on the driest shoulders.
  const dry = 0.1 + 0.34 * smooth(0.52, 0.78, fbm(x / 90 + 2.2, z / 90 + 8.1, 3, 21));
  const t = tarnDistance(x, z);
  let wet = Math.max(smooth(0.66, 0.74, fbm(x / 47 + 5.5, z / 47 + 9.9, 2, 33)) * 0.6, 1 - smooth(1.0, 1.7, t));
  // 溪边一圈是湿的：颜色更深，草更亮
  const sd = streamDistance(x, z);
  const sw = streamHalfWidth(x * DX + z * DZ);
  if (sd < sw * 5) wet = Math.max(wet, 1 - smooth(sw * 1.2, sw * 5, sd));
  let growth = 1;
  const u = x * DX + z * DZ;
  const v = -x * DZ + z * DX;
  // a footpath worn to earth, its edges ragged
  const path = pathDistance(x, z);
  growth = Math.min(growth, smooth(0.42, 1.1, path + (fbm(x / 2.7, z / 2.7, 2, 61) - 0.5) * 0.7));
  // nothing grows under the water
  growth = Math.min(growth, smooth(0.8, 0.86, t + (fbm(x / 3.3, z / 3.3, 2, 67) - 0.5) * 0.04));
  // 溪边被水冲过的地方、观景山顶，草稀一些，石头才露得出来
  const bare = Math.max(
    1 - smooth(sw * 0.9, sw * 3.2, sd),
    0.55 * Math.exp(-((u - 336) ** 2) / (2 * 30 ** 2) - ((v + 218) ** 2) / (2 * 26 ** 2)),
  );
  // the orchard floor is grazed short, and few flowers come up in it
  const orchard = Math.exp(-((u - 292) ** 2) / (2 * 62 ** 2) - ((v - 18) ** 2) / (2 * 46 ** 2));
  growth *= 1 - 0.35 * orchard;
  growth *= 1 - 0.25 * bare;
  // the floor of the stone ring is trodden bare, the grass coming back in at its edge
  growth *= 0.6 + 0.4 * smooth(RING.r * 0.55, RING.r + 7, Math.hypot(x - RING.at[0], z - RING.at[1]) + (fbm(x / 2.4, z / 2.4, 2, 71) - 0.5) * 2.2);
  // flowers in drifts, thickest on the slope below the start and round the tarn
  const slope = Math.exp(-((u - 150) ** 2) / (2 * 80 ** 2) - ((v + 70) ** 2) / (2 * 120 ** 2));
  const shore = Math.exp(-((u - 390) ** 2) / (2 * 80 ** 2) - ((v - 50) ** 2) / (2 * 120 ** 2));
  // a drift round the knoll, thickest on the way up to the stones
  const ring = Math.exp(-((u - 466) ** 2) / (2 * 58 ** 2) - ((v + 104) ** 2) / (2 * 46 ** 2));
  const flowers = Math.min(1, smooth(0.4, 0.68, fbm(x / 38 - 6, z / 38 + 3, 2, 55)) * 0.75 + slope * 0.9 + shore * 0.7 + ring * 0.85) * (1 - 0.75 * orchard) * (1 - bare);
  return { dry: dry * (1 - wet), growth, wet, flowers };
}
