import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';
import { soundtrack } from './valley-sound.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const fps = 30, seconds = 22;
const proof = process.argv.includes('--proof');
const work = await mkdtemp(join(tmpdir(), 'valley-film-'));
const width = proof ? 960 : 1920, height = width * 9 / 16;
const output = resolve(root, '../风过山谷.mp4');
const server = await preview({root, configFile: resolve(root, 'vite.config.mjs'), preview: {host:'127.0.0.1',port:0}});
const chrome = process.env.CHROME || [process.env.ProgramFiles, process.env['ProgramFiles(x86)']]
  .filter(Boolean).map(dir => join(dir,'Google/Chrome/Application/chrome.exe')).find(existsSync);
const browser = await chromium.launch({headless:true, executablePath:chrome, args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--mute-audio']});
let encoder;
try {
  const page = await browser.newPage({viewport:{width,height}, deviceScaleFactor:1});
  let fatal;
  page.on('pageerror', e => { fatal = e; console.error(e); });
  page.on('console', m => { if (m.type() === 'error') console.error(m.text().slice(0, 3000)); });
  await page.goto(server.resolvedUrls.local[0] + '?step&nosound&drift=0&dpr=1&wind=5.2&hour=14.9');
  await page.waitForFunction(() => window.__tg?.ready, null, {timeout:120000});
  await page.evaluate(() => {
    const tg = window.__tg;
    const road = u => -4 + 30*Math.sin(u/95) + 9*Math.sin(u/37+1.3) + u*22/372;
    const start = tg.fromValley(15,road(15));
    const base = Math.atan2(0.6,0.8);
    tg.standAt(...start,base);
    tg.view = {};
    tg.input.keys.add('KeyW');
    const smooth = x => { x = Math.max(0,Math.min(1,x)); return x*x*(3-2*x); };
    let feet = tg.walker.feet.clone(), previousShot = -1, time = -2;
    window.footfalls = [];
    tg.sounds.step = volume => { if (time >= 0) window.footfalls.push([time,volume]); };
    window.advanceFilm = t => {
      time = t;
      const shot = t < 8 ? 0 : t < 14 ? 1 : 2;
      if (shot !== previousShot) {
        tg.setHour([14.9,18.85,20.14][shot]);
        previousShot = shot;
      }
      if (t >= 19.1) tg.input.keys.delete('KeyW');
      else if (t >= 17.4) tg.input.keys.add('AltLeft');
      const at = tg.walker.feet;
      const u = at.x*0.6 + at.z*0.8, v = -at.x*0.8 + at.z*0.6;
      const [dx,dz] = tg.fromValley(4, road(u+4)-v);
      tg.follow.yaw = Math.atan2(dx,dz);
      feet.lerp(at,0.21);
      const wide = smooth((t-14)/8);
      let angle, back, side, lift, pitch, fov;
      if (shot === 0) {
        const k = smooth(t/8);
        angle = base+0.16-0.12*k; back = 5.7+1.8*k; side = 1.15; lift = 1.98+0.55*k; pitch = -0.075; fov = 51;
      } else if (shot === 1) {
        const k = smooth((t-8)/6);
        angle = base+1.26-0.23*k; back = 4.7+0.8*k; side = 0.48; lift = 1.45+0.28*k; pitch = -0.018; fov = 46;
      } else {
        angle = base+0.19-0.11*wide; back = 6.5+4.8*wide; side = 1.38+0.5*wide; lift = 1.9+1.8*wide; pitch = -0.064-0.023*wide; fov = 50;
      }
      const sn = Math.sin(angle), cs = Math.cos(angle);
      const x = feet.x-sn*back-cs*side, z = feet.z-cs*back+sn*side;
      tg.view = {x,z,y:Math.max(0.98,feet.y+lift-tg.field.heightAt(x,z)),yaw:angle-Math.PI,pitch,fov};
      tg.tick(1/60);
    };
    for(let n=0;n<90;n++) window.advanceFilm((n-90)/60);
  });
  let encoded;
  if (!proof) {
    encoder = spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate',String(fps),'-c:v','mjpeg','-i','pipe:0','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-preset','fast','-crf','16','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',join(work,'picture.mp4')], {stdio:['pipe','ignore','inherit'],windowsHide:true});
    encoded = once(encoder,'close');
  }
  for (let i=0;i<fps*seconds;i++) {
    const take = !proof || [0,120,239,240,330,419,420,540,659].includes(i);
    const frame = await page.evaluate(({i,take}) => {
      window.advanceFilm(i/30);
      window.advanceFilm(i/30+1/60);
      return take ? window.__tg.renderer.domElement.toDataURL('image/jpeg',0.96).split(',')[1] : null;
    },{i,take});
    if (fatal) throw fatal;
    if (frame) {
      const bytes = Buffer.from(frame,'base64');
      if (proof) await writeFile(join(work,'frame-'+String(i).padStart(3,'0')+'.jpg'),bytes);
      else if (!encoder.stdin.write(bytes)) await once(encoder.stdin,'drain');
    }
    if (i%150 === 0) console.log('Frame',i,'/',fps*seconds);
  }
  if (proof) console.log('Proof frames',work);
  else {
    encoder.stdin.end();
    if ((await encoded)[0] !== 0) throw Error('Picture encoding failed');
    const pcm = await page.evaluate(soundtrack, seconds);
    await writeFile(join(work,'sound.raw'),Buffer.from(pcm,'base64'));
    const mux = spawnSync('ffmpeg',['-v','error','-y','-i',join(work,'picture.mp4'),'-f','s16le','-ar','48000','-ac','2','-i',join(work,'sound.raw'),'-c:v','copy','-c:a','aac','-b:a','192k','-movflags','+faststart',output],{stdio:'inherit',windowsHide:true});
    if (mux.status !== 0) throw Error('MP4 mux failed');
    console.log(output);
    await rm(join(work,'picture.mp4'));
    await rm(join(work,'sound.raw'));
    await rm(work,{recursive:true});
  }
} finally {
  if (encoder && encoder.exitCode === null) encoder.kill();
  await browser.close();
  await server.close();
}
