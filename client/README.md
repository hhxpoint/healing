# 客户端（Windows）

一个 Electron 外壳：窗口里跑一个**只读 `dist` 的本机静态服务**（127.0.0.1 随机端口），
这样就不受 `file://` 的 CORS 限制——页面里的 ES 模块、`.glb`、`.ogg` 都能正常加载。

双击 exe 即玩，不需要装 Node、不需要联网。

## 开发

```bash
cd client
npm install
npm run build:site   # 先构建站点（会拷到 client/dist）
npm start
```

## 打包成绿色版（免安装）

```bash
# 1. 先把站点构建进来
npm run build:site

# 2. 手工组装（比 electron-packager 稳，不依赖联网校验）
mkdir -p ../release && cp -r node_modules/electron/dist ../release/涂色山谷
mv ../release/涂色山谷/electron.exe ../release/涂色山谷/涂色山谷.exe
rm -f ../release/涂色山谷/resources/default_app.asar
mkdir -p ../release/涂色山谷/resources/app
cp main.js icon.png ../release/涂色山谷/resources/app/
cp -r dist ../release/涂色山谷/resources/app/dist
printf '{"name":"painted-valley","version":"1.0.0","main":"main.js"}\n' \
  > ../release/涂色山谷/resources/app/package.json

# 3. 换图标和版本信息
node_modules/rcedit/bin/rcedit-x64.exe ../release/涂色山谷/涂色山谷.exe \
  --set-icon icon.ico \
  --set-version-string ProductName "涂色山谷" \
  --set-version-string FileDescription "涂色山谷 · Healing"
```

产物约 280 MB（Electron 运行时占大头）。

## 冒烟测试

```bash
npm run smoke     # 后台加载页面，等 ready，截图存 smoke.png，退出
```

打包后的 exe 也支持：`涂色山谷.exe --smoke=out.png`。
在没有显示器的机器上也能验证"能不能跑起来"。

## 快捷键

`F11` / `Alt+Enter` 全屏 · `Esc` 放开鼠标 · `Alt+F4` 退出

> 注意：如果所在环境设置了 `ELECTRON_RUN_AS_NODE=1`，Electron 会退化成纯 Node
> （`require('electron')` 返回路径字符串），启动会报 `Cannot read properties of undefined (reading 'commandLine')`。
> 启动前 `unset ELECTRON_RUN_AS_NODE` 即可。
