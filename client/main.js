// 涂色山谷 · 客户端
//
// 页面本身是一堆 ES 模块加 glb / ogg / jpg，用 file:// 打开会被 CORS 拦住，
// 所以窗口里跑的是一个只服务本机的小静态服务器（127.0.0.1 上的随机端口）。
// 这样双击 exe 就能玩，不需要装任何东西，也不需要联网。
const { app, BrowserWindow, globalShortcut, shell } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
};

/** 只服务本机、只读 dist 的静态服务器，端口让系统给。 */
function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let pathname;
      try {
        pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      } catch {
        return void res.writeHead(400).end();
      }
      let file = path.normalize(path.join(ROOT, pathname));
      if (!file.startsWith(ROOT)) return void res.writeHead(403).end();
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!fs.existsSync(file)) return void res.writeHead(404).end('not found');
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      fs.createReadStream(file).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

const smokeArg = process.argv.find((a) => a.startsWith('--smoke='));
const smokeFile = smokeArg ? smokeArg.slice('--smoke='.length) : null;

let win = null;

async function createWindow(port) {
  win = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    backgroundColor: '#dfeaf0',
    title: '涂色山谷',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  win.setMenuBarVisibility(false);
  win.loadURL(`http://127.0.0.1:${port}/`);
  win.once('ready-to-show', () => {
    if (!smokeFile) win.show();
  });
  // 页面里要的鼠标锁定、全屏都在渲染进程里做；外链一律交给系统浏览器
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
  return win;
}

async function runSmoke(port) {
  // 冒烟测试：等页面说 ready，截一张图存下来，然后退出。用来在没有人盯着的时候验证打包结果。
  const w = await createWindow(port);
  const started = Date.now();
  let ready = false;
  while (Date.now() - started < 240000) {
    await new Promise((r) => setTimeout(r, 1500));
    try {
      ready = await w.webContents.executeJavaScript("document.body.classList.contains('ready')");
    } catch {
      ready = false;
    }
    if (ready) break;
  }
  await new Promise((r) => setTimeout(r, 2500));
  const image = await w.webContents.capturePage();
  fs.writeFileSync(path.resolve(smokeFile), image.toPNG());
  console.log(`smoke: ready=${ready} -> ${path.resolve(smokeFile)}`);
  app.exit(ready ? 0 : 1);
}

app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

app.whenReady().then(async () => {
  const port = await startServer();
  if (smokeFile) return void runSmoke(port);

  await createWindow(port);
  // F11 全屏；Esc 由页面处理（退出鼠标锁定），再按一次 F11 退出全屏
  globalShortcut.register('F11', () => {
    if (win) win.setFullScreen(!win.isFullScreen());
  });
  globalShortcut.register('Alt+Return', () => {
    if (win) win.setFullScreen(!win.isFullScreen());
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(port);
  });
});

app.on('window-all-closed', () => app.quit());
