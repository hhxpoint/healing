# 涂色山谷 · Healing

> 一个能走进去的夏天。手绘动画电影背景的画法，全部由代码画出来——
> 平涂的少色阶、笔触的草、堆起来的云、每一面都画过的远山。
> 背景是"画"的，人是赛璐璐平涂加墨线，这个差别就是整幅画的观感。

![山谷](docs/screenshots/valley-hill.png)

这是一个 **three.js 实时场景 + 一层玩法**：你在一个约两公里宽的夏日山谷里走，
把散落的光拾起来，放回路边空着的石灯里。每放下一盏，天色就往黄昏推一点。

- 原作：[`patch.gg/blendi/painted-valley`](https://patch.gg/blendi/painted-valley)（代码 MIT / 美术 CC0 1.0）
- 这份在原作上加了**玩法层**和**三块新地貌**，渲染部分一行没改。
- 网页版 / Windows 客户端都能跑，不联网。

---

## 直接玩

| | |
|---|---|
| **网页** | <https://hhxpoint.github.io/healing/> —— 点开就玩，不用装东西 |
| **Windows** | 到 [Releases](https://github.com/hhxpoint/healing/releases) 下载 `healing-win64-1.0.0.zip`，解压后双击 `涂色山谷.exe` |

网页版每次推 `main` 自动构建部署；客户端是绿色版，280 MB（Electron 运行时占大头），
不需要装 Node、不联网、不写注册表。

> 首次进入要画地形、堆云、烧远山，几秒到几十秒，看显卡。之后就有缓存了。

---

## 玩法（30 秒看懂）

| | |
|---|---|
| **拾光** | 山谷里散着 9 束光，走近会自己飞到你手里 |
| **点灯** | 路边立着 7 座空石灯，走近按 `E` 放一束进去 |
| **天色跟着晚** | 每点亮一盏，时辰推进半小时。你放下的光越多，山谷越暗、灯越亮 |
| **七盏全亮** | 光落在石圈中间，山谷自己会走夜路 |

`W A S D` 走 · `Shift` 跑 · `Space` 跳 · `E` 拾光/点灯 · `V` 第一/第三人称 ·
`T` 换时辰（`1–4` 直接跳） · `P` 开关画笔滤镜 · `F11` 全屏

![石灯](docs/screenshots/lantern.png)

---

## 三处创新

### 1. 进度写在天色里，不写在数字里

收集类玩法通常把进度放进一个 UI 计数。这里把**进度交给环境**：
每点亮一盏灯，`setHour(hour + 0.5)`。于是——

- 你走得越远、放下的光越多，山谷就越暗；
- 天越暗，灯的可见度越高（`dark` 系数同时驱动灯火、光晕和萤火）；
- 最后七盏全亮时，天正好入夜，**结局是光照出来的，不是弹窗弹出来的**。

数字还在（右上角 7 个灯），但你抬头看到的天才是真正的进度条。

### 2. 地貌是函数，不是模型

溪、山、果园、石圈，**没有一个模型文件、没有一张地形贴图**。
它们都是 `world.js` 里**有名字的项**：

```js
// 一座 66 米高、能走上去的山肩
h += 66 * Math.exp(-((u - 336) ** 2) / (2 * 104 ** 2) - ((v + 218) ** 2) / (2 * 92 ** 2));

// 溪槽：沿着溪线挖下去两米一
if (sd < 16) h -= 2.1 * (1 - smooth(sw * 0.35, sw * 1.9, sd));
```

改一行高斯，草、路、树、石头、灯、玩家的脚**同时**跟着变——因为它们读的都是同一个
`heightAt`。这是这个项目最值钱的设计，也是我加地貌时唯一遵守的规则。

### 3. 同一种画法，两种水

池塘是静水，溪是流水，**用的是同一套着色器**（映天、映云、岸边一条深线）。
差别只在两处：溪的波纹顺着流向拉长；水浅又流急的地方泛一线白。
水面本身不是平板，是**沿河床逐点采样出来的一条带子**，所以它自动跟着山势往下淌。

![溪](docs/screenshots/stream.png)

---

## 相对原作的改动

| 方向 | 改动 | 位置 |
|---|---|---|
| 玩法 | 拾光 → 点灯 → 天色推进 → 入夜 | `src/valley/quest.js`（新） |
| 玩法 | 七座石灯笼（五件套 + 镂空火袋）、萤火、灯火跳动 | `src/valley/lanterns.js`（新） |
| 地貌 | 溪流、踏石、水面着色器 | `src/valley/stream.js`（新） |
| 地貌 | 溪谷地形、观景山、第五条上山小路、溪边湿土 | `src/valley/world.js` |
| 地貌 | 果园（按行距排的果树）、石圈（九块立石）、山顶石堆 | `trees.js` / `dressing.js` |
| 界面 | 灯数/手持光数、交互提示、中文文案 | `index.html` |
| 客户端 | Electron 外壳 + 内置静态服务 + 冒烟测试 | `client/`（新） |

原作没有动的地方：`sky.js`、`clouds.js`、`backdrop.js`、`lib/`（草、花、地面、后处理）、
`wanderer.js`（旅人的赛璐璐外观）。

---

## 快速开始

### 网页

```bash
npm install
npm run dev      # http://127.0.0.1:5384
npm run build    # 产物在 dist/
npm run serve    # 起一个静态服务跑 dist/
```

需要 WebGL2。首次进入要画地形、堆云、烧远山，几秒到几十秒（看显卡）。

### Windows 客户端

`client/` 是一个 Electron 外壳：窗口里跑一个只读 `dist` 的本机静态服务，
避开 `file://` 的 CORS 限制，双击即玩。

```bash
cd client
npm install
npm start
```

打包成绿色版见 `client/README.md`。

---

## 目录

```
src/valley/        山谷本身：地形、天空、云、远山、村子、树、水、旅人
  world.js         ★ 地形与调色板的唯一出处（heightAt / pathDistance / paint）
  quest.js         ★ 玩法：拾光与点灯
  lanterns.js      ★ 石灯笼与萤火
  stream.js        ★ 溪流与踏石
src/lib/           草、花、地面、后处理（原作）
src/figure/        旅人的模型与动作（原作）
public/            模型、地面贴图、脚步音
docs/              地图作法、玩法、路线图、截图
client/            Electron 客户端
tools/             无头截图、帧率、冷启动等工具（原作）
```

---

## 扩展方向

完整路线图在 **[docs/ROADMAP.md](docs/ROADMAP.md)**，里面有 NPC 系统的详细设计。摘要：

- **NPC**：复用旅人的赛璐璐材质，给三个村民不同配色；沿 `pathAt(u)` 巡走；
  对话按"你点过哪几盏灯"和时辰变化——**他们会记得你做过的事**。
- **地貌**：海岸线（要动 `backdrop.js`）、瀑布、雪线、洞窟、梯田。
- **系统**：存档（localStorage）、四季、天气、观景模式（自由相机 + 截图）。
- **工程**：把 `quest.js` 拆成事件总线，让玩法可以像插件一样加。

---

<!-- project-chart:start -->

## Project Composition

<a href="assets/project-composition.svg"><img src="assets/project-composition.svg" alt="File type composition of hhxpoint/healing" width="100%"></a>

<sub>104 files by type · snapshot 2026-12-02</sub>
<!-- project-chart:end -->

## 许可与致谢

- 代码 **MIT**，美术 **CC0 1.0**，出自 [Patch](https://patch.gg/blendi/painted-valley) / `Majveia`。
- 旅人模型来自 Patch 的 starter man（MakeHuman, CC0），动作来自 Quaternius 的
  Universal Animation Library（CC0）；物理 Rapier（Apache-2.0）。
- 逐项来源见 [LICENCE-NOTES.md](LICENCE-NOTES.md)；原作 README 保留在
  [README.upstream.md](README.upstream.md)。
- 本仓新增的玩法层、三块地貌、客户端外壳同样以 MIT 释出。

如果这个项目让你想走进画里，那它就做对了。
