// Automated cinema-grade footage generator for the Painted Valley AI tutorial video.
// Usage:
//   node tools/tutorial-film.mjs --stills    # Fast: exports 11 camera-locked 1080p PNGs for every layer & shader channel
//   node tools/tutorial-film.mjs --montage   # Renders a 24s 1080p progressive-reveal showcase MP4
//   node tools/tutorial-film.mjs --layers    # Renders 9 separate camera-locked 8s 1080p MP4 layers for editing in Premiere/Jianying
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';

const root = fileURLToPath(new URL('../', import.meta.url));
const tutorialDir = resolve(root, '../tutorial');
const stillsDir = join(tutorialDir, 'stills');
const footageDir = join(tutorialDir, 'footage');

const args = new Set(process.argv.slice(2));
const doStills = args.has('--stills') || (!args.has('--montage') && !args.has('--layers'));
const doMontage = args.has('--montage');
const doLayers = args.has('--layers');
const width = args.has('--720p') ? 1280 : 1920;
const height = Math.round((width * 9) / 16);
const fps = 30;

await mkdir(stillsDir, { recursive: true });
await mkdir(footageDir, { recursive: true });

const server = await preview({ root, configFile: resolve(root, 'vite.config.mjs'), preview: { host: '127.0.0.1', port: 0 } });
const chrome =
  process.env.CHROME ||
  [process.env.ProgramFiles, process.env['ProgramFiles(x86)']]
    .filter(Boolean)
    .map((dir) => join(dir, 'Google/Chrome/Application/chrome.exe'))
    .find(existsSync);

const browser = await chromium.launch({
  headless: true,
  executablePath: chrome,
  args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'],
});

function startEncoder(outPath) {
  const proc = spawn(
    'ffmpeg',
    [
      '-v', 'error', '-y',
      '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', 'pipe:0',
      '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
      '-c:v', 'libx264', '-preset', 'fast', '-crf', '16',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-movflags', '+faststart',
      outPath,
    ],
    { stdio: ['pipe', 'ignore', 'inherit'], windowsHide: true },
  );
  return { proc, done: once(proc, 'close') };
}

try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  let fatal;
  page.on('pageerror', (e) => { fatal = e; console.error(e); });
  page.on('console', (m) => { if (m.type() === 'error') console.error(m.text().slice(0, 2000)); });

  await page.goto(server.resolvedUrls.local[0] + '?step&nosound&drift=0&dpr=1&wind=5.2&hour=15.0');
  await page.waitForFunction(() => window.__tg?.ready, null, { timeout: 120000 });

  // Shared deterministic camera & walker harness (re-initializable so every layer clip matches frame-for-frame!)
  await page.evaluate(() => {
    const tg = window.__tg;
    const road = (u) => -4 + 30 * Math.sin(u / 95) + 9 * Math.sin(u / 37 + 1.3) + (u * 22) / 372;
    const base = Math.atan2(0.6, 0.8);
    const smooth = (x) => {
      x = Math.max(0, Math.min(1, x));
      return x * x * (3 - 2 * x);
    };
    let feet = tg.walker.feet.clone();

    window.resetWalk = (hour = 15.0) => {
      // Open sunlit meadow overlooking the red-roof village, windmill, tarn, and towering peak (no roadside bush clipping)
      const start = tg.fromValley(72, road(72));
      tg.standAt(...start, base);
      tg.field.reset();
      tg.setHour(hour);
      tg.view = {};
      tg.input.keys.clear();
      tg.input.keys.add('KeyW');
      feet = tg.walker.feet.clone();
      // Warm up walk cycle & cloak wind for 1.5s before frame 0
      for (let n = 0; n < 90; n++) window.stepCamera((n - 90) / 60, 24);
    };

    window.stepCamera = (t, totalSec = 24) => {
      const at = tg.walker.feet;
      const u = at.x * 0.6 + at.z * 0.8;
      const v = -at.x * 0.8 + at.z * 0.6;
      const [dx, dz] = tg.fromValley(4, road(u + 4) - v);
      tg.follow.yaw = Math.atan2(dx, dz);
      feet.lerp(at, 0.21);

      const k = smooth(Math.max(0, t) / totalSec);
      const angle = base + 0.16 - 0.14 * k;
      const back = 5.4 + 1.4 * k;
      const side = 0.85 - 0.25 * k;
      const lift = 1.95 + 0.35 * k;
      const pitch = -0.055;
      const fov = 50;

      const sn = Math.sin(angle);
      const cs = Math.cos(angle);
      const x = feet.x - sn * back - cs * side;
      const z = feet.z - cs * back + sn * side;
      tg.view = {
        x,
        z,
        y: Math.max(1.05, feet.y + lift - tg.field.heightAt(x, z)),
        yaw: angle - Math.PI,
        pitch,
        fov,
      };
      tg.tick(1 / 60);
    };

    window.applyConfig = (cfg) => {
      const tg = window.__tg;
      if (cfg.stage !== undefined) tg.setStage(cfg.stage);
      if (cfg.clouds !== undefined) tg.sky.uniforms.uShowClouds.value = cfg.clouds;
      if (cfg.backdrop !== undefined) tg.sky.uniforms.uShowBackdrop.value = cfg.backdrop;
      if (cfg.paint !== undefined) tg.frame.paint = cfg.paint;
      if (cfg.inkOn !== undefined) tg.frame.inkOn = cfg.inkOn;
      if (cfg.colorGrade !== undefined) tg.frame.colorGrade = cfg.colorGrade;
      if (cfg.debugView !== undefined) tg.frame.debugView = cfg.debugView;
      if (cfg.wipe !== undefined) tg.frame.wipe = cfg.wipe;
      if (cfg.hour !== undefined) tg.setHour(cfg.hour);
    };
  });

  if (doStills) {
    console.log('Rendering 11 camera-locked 1080p tutorial stills...');
    await page.evaluate(() => {
      window.resetWalk(15.0);
      // Advance 2.5 seconds into the walk for the hero composition (big tree left, path center, village & mountains ahead)
      for (let i = 0; i < 150; i++) window.stepCamera(i / 60, 24);
    });

    const stills = [
      { name: '01_terrain_strokes.png', cfg: { stage: 1, hour: 15.0 } },
      { name: '02_grass_wind.png', cfg: { stage: 2, hour: 15.0 } },
      { name: '03a_sky_clouds.png', cfg: { stage: 3, clouds: 1, backdrop: 0, hour: 15.0 } },
      { name: '03b_sky_clouds_mountains.png', cfg: { stage: 3, clouds: 1, backdrop: 1, hour: 15.0 } },
      { name: '04_trees_village.png', cfg: { stage: 4, hour: 15.0 } },
      { name: '05_wanderer_raw.png', cfg: { stage: 5, hour: 15.0 } },
      { name: '06_debug_alpha_id.png', cfg: { stage: 6, debugView: 1, hour: 15.0 } },
      { name: '07_debug_ink_sketch.png', cfg: { stage: 6, debugView: 2, hour: 15.0 } },
      { name: '08_postprocess_wipe.png', cfg: { stage: 6, debugView: 3, wipe: 0.43, hour: 15.0 } },
      { name: '09_final_afternoon.png', cfg: { stage: 6, debugView: 0, hour: 15.0 } },
      { name: '10_final_golden.png', cfg: { stage: 6, debugView: 0, hour: 19.0 } },
      { name: '11_final_sunset.png', cfg: { stage: 6, debugView: 0, hour: 20.15 } },
    ];

    for (const s of stills) {
      const b64 = await page.evaluate((cfg) => {
        window.applyConfig(cfg);
        window.__tg.frame.render(window.__tg.scene, window.__tg.camera);
        return window.__tg.renderer.domElement.toDataURL('image/png').split(',')[1];
      }, s.cfg);
      if (fatal) throw fatal;
      await writeFile(join(stillsDir, s.name), Buffer.from(b64, 'base64'));
      console.log('Saved still:', s.name);
    }
  }

  if (doMontage) {
    const outPath = join(tutorialDir, '00_渐进生长演示片.mp4');
    const seconds = 24;
    const totalFrames = fps * seconds;
    console.log(`Rendering ${seconds}s progressive-reveal montage (${width}x${height} @ ${fps}fps)...`);
    const { proc, done } = startEncoder(outPath);

    await page.evaluate(() => window.resetWalk(15.0));

    for (let i = 0; i < totalFrames; i++) {
      const t = i / fps;
      const b64 = await page.evaluate(({ t, totalSec }) => {
        const smooth = (a, b, x) => {
          const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
          return k * k * (3 - 2 * k);
        };
        // Timeline (24s continuous silky camera track):
        //  0.0 - 2.5s : Stage 1 (Terrain + Strokes)
        //  2.5 - 5.0s : Stage 2 (+ Grass & Flowers)
        //  5.0 - 7.5s : Stage 3 (+ Clouds & Faceted Mountains)
        //  7.5 - 10.0s: Stage 4 (+ Trees, Village, Tarn)
        // 10.0 - 12.5s: Stage 5 (+ Cel Wanderer & Cloth Cloak, raw 3D)
        // 12.5 - 14.5s: Debug 1 (Alpha-ID False Color Buffer)
        // 14.5 - 16.5s: Debug 2 (Pure Warm Ink Lineart on Paper)
        // 16.5 - 19.5s: Debug 3 (Live Animated Wipe: Raw 3D -> Kuwahara + Ink + Paper Grade!)
        // 19.5 - 24.0s: Stage 6 Final (Afternoon -> Golden Hour -> Sunset!)
        if (t < 2.5) {
          window.applyConfig({ stage: 1 });
        } else if (t < 5.0) {
          window.applyConfig({ stage: 2 });
        } else if (t < 7.5) {
          const m = t > 6.2 ? 1 : 0;
          window.applyConfig({ stage: 3, clouds: 1, backdrop: m });
        } else if (t < 10.0) {
          window.applyConfig({ stage: 4 });
        } else if (t < 12.5) {
          window.applyConfig({ stage: 5 });
        } else if (t < 14.5) {
          window.applyConfig({ stage: 6, debugView: 1 });
        } else if (t < 16.5) {
          window.applyConfig({ stage: 6, debugView: 2 });
        } else if (t < 19.5) {
          const w = 1.0 - smooth(16.7, 19.2, t);
          window.applyConfig({ stage: 6, debugView: 3, wipe: w });
        } else {
          const hour = 15.0 + (20.15 - 15.0) * smooth(19.8, 23.6, t);
          window.applyConfig({ stage: 6, debugView: 0 });
          window.__tg.sky.setHour(hour, false);
        }
        window.stepCamera(t, totalSec);
        window.stepCamera(t + 1 / 60, totalSec);
        return window.__tg.renderer.domElement.toDataURL('image/jpeg', 0.96).split(',')[1];
      }, { t, totalSec: seconds });
      if (fatal) throw fatal;
      if (!proc.stdin.write(Buffer.from(b64, 'base64'))) await once(proc.stdin, 'drain');
      if (i % 60 === 0) console.log(`Montage frame ${i}/${totalFrames}`);
    }
    proc.stdin.end();
    const [code] = await done;
    if (code !== 0) throw new Error(`ffmpeg failed with code ${code}`);
    console.log('Saved montage:', outPath);
  }

  if (doLayers) {
    const layerSeconds = 8;
    const totalFrames = fps * layerSeconds;
    const layers = [
      { file: '01_terrain_strokes.mp4', cfg: { stage: 1, hour: 15.0 } },
      { file: '02_grass_wind.mp4', cfg: { stage: 2, hour: 15.0 } },
      { file: '03_sky_clouds_mountains.mp4', cfg: { stage: 3, clouds: 1, backdrop: 1, hour: 15.0 } },
      { file: '04_trees_village.mp4', cfg: { stage: 4, hour: 15.0 } },
      { file: '05_wanderer_raw.mp4', cfg: { stage: 5, hour: 15.0 } },
      { file: '06_debug_alpha_id.mp4', cfg: { stage: 6, debugView: 1, hour: 15.0 } },
      { file: '07_debug_ink_sketch.mp4', cfg: { stage: 6, debugView: 2, hour: 15.0 } },
      { file: '08_postprocess_wipe.mp4', wipeAnim: true, cfg: { stage: 6, debugView: 3, hour: 15.0 } },
      { file: '09_final_afternoon_to_sunset.mp4', sunsetAnim: true, cfg: { stage: 6, debugView: 0 } },
    ];

    for (const layer of layers) {
      const outPath = join(footageDir, layer.file);
      console.log(`Rendering layer ${layer.file} (${layerSeconds}s, ${width}x${height})...`);
      const { proc, done } = startEncoder(outPath);
      await page.evaluate((hour) => window.resetWalk(hour ?? 15.0), layer.cfg.hour);
      for (let i = 0; i < totalFrames; i++) {
        const t = i / fps;
        const b64 = await page.evaluate(({ t, totalSec, layer }) => {
          const smooth = (a, b, x) => {
            const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
            return k * k * (3 - 2 * k);
          };
          window.applyConfig(layer.cfg);
          if (layer.wipeAnim) {
            window.__tg.frame.wipe = 1.0 - smooth(0.8, totalSec - 0.8, t);
          }
          if (layer.sunsetAnim) {
            const hour = 15.0 + (20.15 - 15.0) * smooth(0.5, totalSec - 0.5, t);
            window.__tg.sky.setHour(hour, false);
          }
          window.stepCamera(t, totalSec);
          window.stepCamera(t + 1 / 60, totalSec);
          return window.__tg.renderer.domElement.toDataURL('image/jpeg', 0.96).split(',')[1];
        }, { t, totalSec: layerSeconds, layer });
        if (fatal) throw fatal;
        if (!proc.stdin.write(Buffer.from(b64, 'base64'))) await once(proc.stdin, 'drain');
      }
      proc.stdin.end();
      const [code] = await done;
      if (code !== 0) throw new Error(`ffmpeg failed on ${layer.file} with code ${code}`);
      console.log('Saved layer:', outPath);
    }
  }
} finally {
  await browser.close();
  await server.close();
}
