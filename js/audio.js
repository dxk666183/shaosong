/* ============ 绍宋 · 音效与雅乐（程序合成，无外部素材） ============ */
(function(){
'use strict';
const SS = window.SS = window.SS || {};
let ctx=null, master=null, ambBus=null, bgmBus=null, sfxBus=null;
let whiteBuf=null, brownBuf=null, started=false;
let ambCur=null, ambNodes=[], bgmTimer=null, bgmCur=null, lastType=0;

function mkBuf(kind){
  const len=ctx.sampleRate*2, buf=ctx.createBuffer(1,len,ctx.sampleRate), d=buf.getChannelData(0);
  let last=0;
  for(let i=0;i<len;i++){ const w=Math.random()*2-1;
    if(kind==='brown'){ last=(last+0.02*w)/1.02; d[i]=last*3.2; } else { d[i]=w; } }
  return buf;
}
function noise(kind){ const s=ctx.createBufferSource(); s.buffer = kind==='brown'?brownBuf:whiteBuf; s.loop=true; return s; }
function filt(type,freq,q){ const f=ctx.createBiquadFilter(); f.type=type; f.frequency.value=freq; if(q) f.Q.value=q; return f; }
function gain(v){ const g=ctx.createGain(); g.gain.value=v; return g; }

function pluck(freq,t,vol,dur,bus){
  const o=ctx.createOscillator(); o.type='triangle'; o.frequency.setValueAtTime(freq,t);
  const o2=ctx.createOscillator(); o2.type='sine'; o2.frequency.setValueAtTime(freq*2.01,t);
  const g2=gain(0.22); o2.connect(g2);
  const f=filt('lowpass',Math.min(freq*7,7000));
  f.frequency.setValueAtTime(Math.min(freq*7,7000),t);
  f.frequency.exponentialRampToValueAtTime(Math.max(freq*1.4,180),t+dur);
  const g=ctx.createGain(); g.gain.setValueAtTime(0.0001,t);
  g.gain.exponentialRampToValueAtTime(Math.max(vol,0.0002),t+0.014);
  g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  o.connect(f); g2.connect(f); f.connect(g); g.connect(bus||bgmBus);
  o.start(t); o2.start(t); o.stop(t+dur+0.05); o2.stop(t+dur+0.05);
}
function thud(t,freq,vol,dur,bus){
  const o=ctx.createOscillator(); o.type='sine';
  o.frequency.setValueAtTime(freq,t); o.frequency.exponentialRampToValueAtTime(freq*0.4,t+dur);
  const g=ctx.createGain(); g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  o.connect(g); g.connect(bus||sfxBus); o.start(t); o.stop(t+dur+0.05);
}
function burst(t,dur,vol,type,freq,q){
  const s=noise('white'), f=filt(type||'bandpass',freq||1200,q||1), g=ctx.createGain();
  g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t); s.stop(t+dur+0.02);
}

const SCALES={ palace:[0,2,4,7,9], sorrow:[0,3,5,7,10], war:[0,2,3,7,8], triumph:[0,2,4,7,9,12] };
const BGMCFG={ palace:{base:196,gap:2.9,vol:0.16,dur:3.2}, sorrow:{base:174.6,gap:4.2,vol:0.15,dur:4.0},
  war:{base:146.8,gap:1.35,vol:0.14,dur:1.6,drum:true}, triumph:{base:261.6,gap:1.9,vol:0.17,dur:2.4} };

const A = SS.audio = {
  get ready(){ return !!ctx; },
  init(){
    if(started){ A.resume(); return; }
    started=true;
    const AC=window.AudioContext||window.webkitAudioContext; if(!AC) return;
    try{ ctx=new AC(); }catch(e){ return; }
    master=gain(SS.settings&&SS.settings.vol!=null?SS.settings.vol:0.5); master.connect(ctx.destination);
    ambBus=gain(0); ambBus.connect(master);
    bgmBus=gain(0.30); bgmBus.connect(master);
    sfxBus=gain(0.55); sfxBus.connect(master);
    whiteBuf=mkBuf('white'); brownBuf=mkBuf('brown');
    A.resume();
    if(ambCur) A.ambient(ambCur,true);
    if(bgmCur) A.bgm(bgmCur,true);
  },
  resume(){ if(ctx && ctx.state==='suspended') ctx.resume(); },
  setVol(v){ if(master) master.gain.value=v; },
  ambient(mood,force){
    ambCur=mood; if(!ctx) return;
    if(!force && A._ambOn===mood) return;
    A._ambOn=mood;
    ambNodes.forEach(function(n){ try{ if(n.g) n.g.gain.setTargetAtTime(0.0001,ctx.currentTime,0.4); if(n.s.stop) n.s.stop(ctx.currentTime+1.6);}catch(e){} });
    ambNodes=[];
    if(!mood||mood==='none'){ return; }
    function mk(kind,fType,freq,vol,q){
      const s=noise(kind), f=filt(fType,freq,q), g=ctx.createGain();
      g.gain.setValueAtTime(0.0001,ctx.currentTime); g.gain.setTargetAtTime(vol,ctx.currentTime,1.1);
      s.connect(f); f.connect(g); g.connect(ambBus); s.start(); ambNodes.push({s:s,g:g,f:f}); return {s:s,g:g,f:f};
    }
    function thudAmb(dur,vol){ const now=ctx.currentTime;
      const o=ctx.createOscillator(); o.type='sine'; o.frequency.setValueAtTime(110,now);
      o.frequency.exponentialRampToValueAtTime(46,now+dur);
      const g=ctx.createGain(); g.gain.setValueAtTime(vol,now); g.gain.exponentialRampToValueAtTime(0.0001,now+dur);
      o.connect(g); g.connect(ambBus); o.start(now); o.stop(now+dur+0.05); }
    function burstAmb(vol){ const now=ctx.currentTime; const s=noise('white'), f=filt('highpass',2600), g=ctx.createGain();
      g.gain.setValueAtTime(vol,now); g.gain.exponentialRampToValueAtTime(0.0001,now+0.06);
      s.connect(f); f.connect(g); g.connect(ambBus); s.start(now); s.stop(now+0.09); }
    if(mood==='rain'){ mk('white','lowpass',1100,0.16); mk('white','highpass',2400,0.03);
      var drop=function(){ if(A._ambOn!=='rain'||!ctx)return; pluck(1200+Math.random()*1800,ctx.currentTime,0.02,0.25,ambBus); setTimeout(drop,900+Math.random()*2600); };
      setTimeout(drop,1200);
    } else if(mood==='wind'){ var n=mk('brown','bandpass',420,0.20,0.8);
      var lfo=ctx.createOscillator(); lfo.frequency.value=0.07; var lg=ctx.createGain(); lg.gain.value=220;
      lfo.connect(lg); lg.connect(n.f.frequency); lfo.start(); ambNodes.push({s:lfo,g:lg});
    } else if(mood==='court'){ mk('brown','lowpass',200,0.075); mk('white','bandpass',3200,0.006,2);
      var bell=function(){ if(A._ambOn!=='court'||!ctx)return; var now=ctx.currentTime;
        [523.25,659.25,784].forEach(function(f,i){ pluck(f*0.5,now+i*0.02,0.045,5.5,ambBus); });
        setTimeout(bell,42000+Math.random()*30000); }; setTimeout(bell,9000);
    } else if(mood==='camp'){ mk('brown','lowpass',300,0.12); mk('white','bandpass',600,0.02,0.7);
      var dr=function(){ if(A._ambOn!=='camp'||!ctx)return; thudAmb(0.5,0.05); setTimeout(dr,7000+Math.random()*9000); }; setTimeout(dr,4000);
    } else if(mood==='battle'){ mk('brown','lowpass',260,0.15);
      var bd=function(){ if(A._ambOn!=='battle'||!ctx)return; thudAmb(0.42,0.13); setTimeout(bd,780); }; bd();
    } else if(mood==='candle'){ mk('brown','lowpass',340,0.085);
      var cr=function(){ if(A._ambOn!=='candle'||!ctx)return; burstAmb(0.03); setTimeout(cr,300+Math.random()*2500); }; setTimeout(cr,800);
    } else { mk('brown','lowpass',180,0.05); }
  },
  bgm(mode,force){
    bgmCur=mode; if(!ctx) return;
    if(bgmTimer){ clearInterval(bgmTimer); bgmTimer=null; }
    if(!mode||mode==='none'||(SS.settings&&!SS.settings.bgm)){ bgmBus.gain.setTargetAtTime(0.0001,ctx.currentTime,0.6); return; }
    var cfg=BGMCFG[mode]||BGMCFG.palace, sc=SCALES[mode]||SCALES.palace, step=0, next=ctx.currentTime+0.6;
    bgmBus.gain.setTargetAtTime(0.30,ctx.currentTime,1.2);
    bgmTimer=setInterval(function(){
      if(!ctx) return;
      while(next < ctx.currentTime + 1.6){
        var oct = Math.random()<0.22 ? 2 : (Math.random()<0.18 ? 0.5 : 1);
        var deg = sc[Math.floor(Math.random()*sc.length)];
        var f = cfg.base*Math.pow(2,deg/12)*oct;
        if(Math.random()>=0.26) pluck(f,next,cfg.vol*(0.7+Math.random()*0.5),cfg.dur);
        if(Math.random()<0.30) pluck(cfg.base*0.5,next+cfg.gap*0.5,cfg.vol*0.5,cfg.dur*1.4);
        if(cfg.drum && step%2===0) thud(next,96,0.13,0.26,bgmBus);
        next += cfg.gap*(0.8+Math.random()*0.5); step++;
      }
    },420);
  },
  sfx(name){
    if(!ctx || (SS.settings && !SS.settings.sfx)) return;
    var t=ctx.currentTime;
    if(name==='click'){ burst(t,0.07,0.10,'bandpass',1800,1.2); }
    else if(name==='page'){ burst(t,0.30,0.07,'lowpass',900); }
    else if(name==='brush'){ var now=performance.now(); if(now-lastType<110) return; lastType=now; burst(t,0.035,0.03,'highpass',3200); }
    else if(name==='seal'){ thud(t,92,0.42,0.34); burst(t+0.01,0.09,0.16,'lowpass',700); }
    else if(name==='chime'){ [523.25,784,1046.5].forEach(function(f,i){ pluck(f,t+i*0.07,0.11,4.2,sfxBus); }); }
    else if(name==='drum'){ thud(t,120,0.5,0.3); }
    else if(name==='gain'){ [523.25,659.25,880].forEach(function(f,i){ pluck(f,t+i*0.09,0.13,1.5,sfxBus); }); }
    else if(name==='bad'){ [196,207.65].forEach(function(f){ var o=ctx.createOscillator(),g=ctx.createGain();
        o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(0.16,t);g.gain.exponentialRampToValueAtTime(0.0001,t+1.4);
        o.connect(g);g.connect(sfxBus);o.start(t);o.stop(t+1.5);}); }
    else if(name==='sword'){ var o=ctx.createOscillator(),f=filt('bandpass',1600,6),g=ctx.createGain();
      o.type='square'; o.frequency.setValueAtTime(1500,t); o.frequency.exponentialRampToValueAtTime(380,t+0.28);
      g.gain.setValueAtTime(0.14,t); g.gain.exponentialRampToValueAtTime(0.0001,t+0.3);
      o.connect(f);f.connect(g);g.connect(sfxBus);o.start(t);o.stop(t+0.34); burst(t,0.16,0.10,'highpass',2600); }
    else if(name==='bell'){ [392,523.25,659.25,1046.5].forEach(function(f,i){ pluck(f,t+i*0.03,0.075,5.0,sfxBus); }); }
  }
};
})();