// Render the grass steps at the instants the animated feet touch down.
// Wind and bird calls are synthesized here so the mix can be rebuilt offline.
export async function soundtrack(seconds) {
  const rate = 48000;
  const ctx = new OfflineAudioContext(2,seconds*rate,rate);
  const master = ctx.createGain();
  master.connect(ctx.destination);
  master.gain.setValueAtTime(0,0);
  master.gain.linearRampToValueAtTime(0.85,0.4);
  master.gain.setValueAtTime(0.85, seconds-0.8);
  master.gain.linearRampToValueAtTime(0,seconds);
  let seed = 921;
  const random = () => ((seed = (Math.imul(1664525,seed)+1013904223)>>>0) / 4294967296);
  const sound = (buffer,at,level,pan,pace=1) => {
    const src=ctx.createBufferSource(), gain=ctx.createGain(), stereo=ctx.createStereoPanner();
    src.buffer=buffer; src.playbackRate.value=pace; gain.gain.value=level; stereo.pan.value=pan;
    src.connect(gain).connect(stereo).connect(master); src.start(at);
  };
  const samples = await Promise.all([1,2,3,4,5].map(async n => {
    const data = await fetch('./audio/footstepOnGrass'+n+'Medium.ogg');
    return ctx.decodeAudioData(await data.arrayBuffer());
  }));
  window.footfalls.forEach(([t,vol],i) => sound(samples[(i*3)%5],t,vol*1.05,0.13*(-1)**i,0.95+0.12*random()));
  for (const pan of [-0.72,0.72]) {
    const wind=ctx.createBuffer(1,seconds*rate,rate), channel=wind.getChannelData(0);
    let low=0,slow=0;
    for (let i=0;i<channel.length;i++) {
      const t=i/rate, noise=random()*2-1;
      low += 0.085*(noise-low); slow += 0.012*(low-slow);
      const gust=0.50+0.27*Math.sin(t*0.63+pan)+0.18*Math.cos(t*1.09);
      channel[i]=(low-slow)*gust+0.28*slow;
    }
    sound(wind,0,0.19,pan);
  }
  for (const [start,pan] of [[0.55,-0.5],[3.8,0.3],[6.3,-0.6],[9.1,0.25],[12,-0.45],[16.7,0.55],[20.1,-0.2]]) {
    for(let j=0;j<3;j++) {
      const at=start+j*0.16, duration=0.082+0.03*random();
      const call=ctx.createBuffer(1,Math.round(duration*rate),rate), data=call.getChannelData(0);
      let phase=0; const base=2500+random()*650;
      for(let i=0;i<data.length;i++) {
        const x=i/data.length;
        phase+=2*Math.PI/rate*(base+650*Math.sin(x*3.6)-230*x);
        data[i]=Math.sin(phase)*Math.sin(Math.PI*x)**2;
      }
      sound(call,at,0.019*(1-j*0.15),pan);
    }
  }
  const result=await ctx.startRendering(), samples16=new Int16Array(result.length*2);
  for(let ch=0;ch<2;ch++) {
    const data=result.getChannelData(ch);
    for(let i=0;i<data.length;i++) samples16[i*2+ch]=Math.round(Math.max(-1,Math.min(1,data[i]))*32767);
  }
  const bytes=new Uint8Array(samples16.buffer); let binary='';
  for(let i=0;i<bytes.length;i+=16384) binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(binary);
}
