# 路线图

这份文档写给下一个动这个项目的人（也可能是三个月后的我）。
原则只有一条：**新东西必须长在这套语法里**——地形是 `land()` 的项，路是 `pathDistance()` 的曲线，
地被是 `paint()` 的遮罩，人是赛璐璐平涂加墨线。贴上去的东西一眼就假。

---

## 0. 现在有什么可以复用

| 系统 | 接口 | 位置 |
|---|---|---|
| 地形高度 | `heightAt(x, z)` / `field.heightAt` | `world.js` |
| 谷坐标 | `fromValley(u, v)`，u 顺谷向下、v 站在谷里向右 | `world.js` |
| 路 | `pathDistance(x, z)`、`pathAt(u)` | `world.js` |
| 地被 | `paint(x, z) → { dry, growth, wet, flowers }` | `world.js` |
| 赛璐璐人物 | `createWanderer(field, onProgress, clothes)`，`clothes` 覆盖 `CLOTHES` | `wanderer.js` |
| 玩法状态 | `quest.lanterns.list[i].lit`、`carried`、`lit` | `quest.js` |
| 时辰 | `setHour(h)`、`sky.hour`、`SUMMER 12.5 → SUNSET 20.3` | `sky.js` / `main.js` |
| 提示 | `note(text)`（1.4 秒）、`begin(text)`（9 秒卡片）、`#prompt`（交互提示） | `main.js` / `quest.js` |
| 水 | `stream.js` 的带子 + `water.js` 的池面，同一套着色器 | `stream.js` |

---

## 1. NPC（优先做这个）

### 为什么这件事很便宜

旅人的外观是**参数化的**：`createWanderer(field, onProgress, clothes)` 接受任意
`{ 部位: [亮面, 暗面] }` 覆盖。也就是说，**换一身配色就是一个新的人**，模型和动作都不用动：

```js
// 三个村民，三身衣服
const VILLAGERS = [
  { name: '洗菜的女人', clothes: { CLOAK: [[0.72, 0.36, 0.3], [0.4, 0.18, 0.18]],
                                  HAT:   [[0.86, 0.82, 0.7], [0.55, 0.52, 0.46]] } },
  { name: '背柴的老头', clothes: { CLOAK: [[0.36, 0.4, 0.28], [0.18, 0.2, 0.14]],
                                  HAT:   [[0.62, 0.55, 0.4], [0.36, 0.3, 0.22]] } },
  { name: '放羊的小孩', clothes: { CLOAK: [[0.9, 0.75, 0.32], [0.55, 0.42, 0.18]],
                                  HAT:   [[0.95, 0.9, 0.78], [0.6, 0.56, 0.5]] } },
];
```

### 三件事要做好

**① 走，但不寻路。**
村民沿现有小路走——`pathAt(u)` 已经给了路的中心线，让 u 按速度推进即可，
位置 = `fromValley(u, pathAt(u) + 1.2)`，朝向 = 切线方向，脚贴 `heightAt(x, z)`。
不需要 A\*、不需要导航网格，因为**山谷里本来只有一条像样的路**。

```js
npc.u += speed * dt * dir;               // 到端点掉头
const [x, z] = fromValley(npc.u, pathAt(npc.u) + npc.side);
npc.group.position.set(x, heightAt(x, z), z);
npc.group.rotation.y = Math.atan2(dirX * dir, dirZ * dir);
```

**② 远处的别画。**
超过 140 米直接 `visible = false`（站在观景台上时，山谷里同时只会有 1–2 个村民在画）。
三个人共用一个 GLB，各自一套材质，约 3 × 8k 三角面，可以忽略。

**③ 对话要"记得"你。**
这是让 NPC 不像装饰的关键。村民的台词不该是随机池，而应该读状态：

```js
lines(npc) {
  const litNear = quest.lanterns.list.filter(l => l.lit && dist(l, npc) < 120).length;
  if (litNear === 0) return npc.lines.before;          // 一盏没点：客气而疏远
  if (litNear >= 3)  return npc.lines.after;           // 灯亮起来了：话变多
  return npc.lines.mid;
}
```

配上时辰（`sky.hour > 19` 时说"天要黑了，你那些灯够亮吗"），一句话就够。
**玩家的行为被世界看见，比多十条对白都值钱。**

### 三期落地

| 期 | 内容 | 预估 |
|---|---|---|
| 1 | 一个不会动的 NPC，站在果园口，按 E 说一句话；配色不同 | 半天 |
| 2 | 沿路来回走 + 到点停下；转头看你（朝向插值到玩家） | 一天 |
| 3 | 三态对话（没点灯 / 点了 / 全亮）+ 夜里回家（走到村口消失） | 一天 |

三期做完，山谷就从"布景"变成"有人住的地方"。

### 已知的坑

- `createWanderer` 会建布料的物理（`Cloak`），三个人三份布料，成本不低。
  **NPC 用简化版：不加 `Cloak`，斗篷用固定的摆动**（一个 sin 驱动的 `rotateX`），
  反正村民不会跑。
- 动画状态机在 `figure/animator.js`，NPC 只用到 `idle` / `walk` 两个 clip。
- 别让 NPC 挡住路：`pathAt(u) + side` 的 side 取 1.2–1.8 米，站在路肩。

---

## 2. 地貌

| 想法 | 怎么做 | 代价 |
|---|---|---|
| **海岸线** | 动 `backdrop.js`：把东南一侧的远山条带换成海平线；`land()` 里给一段向海的缓坡；沙滩用 `paint()` 的 `dry` 拉满 | 大。等于换一张画，山谷要开一个口子 |
| **瀑布** | 溪的上游加一级陡坎（`land()` 里一个窄而高的负高斯），水带在那里断成两层；白色泡沫用溪着色器里已有的 `riffle` 项 | 中。几何要分成两段 |
| **雪线** | 观景山抬到 180 米以上，`paint()` 里按高度给 `dry` 加权，草色转灰白 | 中。但 `paint()` 没有"海拔"输入，要加一路 |
| **洞窟** | 山体里挖一个负空间：`land()` 用 `smoothstep` 在洞口处压出一个穹顶；洞内没有天光，需要一盏局部光 | 大。光照体系不支持局部光源 |
| **梯田** | `paint()` 里按等高线画带状 `dry`，地形加台阶（`floor(h / 4) * 4` 的软混合） | 中。视觉收益高，适合放在村子那一侧 |

**建议先做梯田**：不需要改渲染，纯 `land()` + `paint()`，而且和"有人住"的叙事一致。

---

## 3. 系统与体验

- **存档**：`localStorage` 存 `{ lit: [bool×7], carried, hour }`，进游戏时恢复。
  二十行，收益很大——现在退出就全没了。
- **四季**：`paint()` 输出加一个 `season` 参数，草色、花密度、树的叶色各一套常数。
  最省的做法是换调色板，不动几何。
- **天气**：雨需要粒子 + 地面变湿（`wet` 拉满）+ 天空压暗；雾只需要改 `applyFog` 的两个常数。
  **先做雾**，成本几乎为零，氛围提升明显。
- **观景模式**：`__tg.view` 已经能自由放相机（我就是用它截的图）。做成按一下键进自由相机、
  隐藏 UI、`canvas.toDataURL()` 存图。需要把 renderer 的 `preserveDrawingBuffer` 打开。
- **一盏灯一个音**：现在是五声音阶的 chime，可以给七盏灯各一个音，集齐时组成一个和弦。

---

## 4. 工程

- **事件总线**：`quest.js` 现在直接调 `setHour`、`note`。抽一个 `bus.emit('lamp:lit', i)`，
  玩法就能像插件一样加（成就、存档、NPC 对话都去订阅，不用改 quest）。
- **把 `main.js` 里的中文文案抽出来**：现在散在 `quest.js` / `lanterns.js` 里，
  以后要做多语言会疼。建一个 `strings.zh.js`。
- **性能档位**：`?quality=low|medium|high` 已有，但玩法层（灯、萤火、NPC）没有跟着降级。
  加一个 `QUALITY` 常量，低档位少算萤火。
- **回归测试**：`tools/` 里已经有 Playwright 的无头工具。玩法也该有一个：
  传送到第 1 盏灯 → 捡光 → 按 E → 断言 `#lcount === "1"`。三十行，防回归。

---

## 优先级

| 顺序 | 事项 | 理由 |
|---|---|---|
| 1 | NPC 一期（一个会说话的人） | 收益最大：山谷从布景变成有人住 |
| 2 | 存档 | 现在退出就白玩，是体验上的硬伤 |
| 3 | 梯田 | 纯地形 + 地被，便宜且好看 |
| 4 | NPC 二三期（走 + 记得你） | 让"人"活起来 |
| 5 | 雾 | 几乎零成本 |
| 6 | 海岸线 | 大工程，值得单独一个分支 |
