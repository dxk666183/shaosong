/* ============ 绍宋 · 朕的建炎 —— 引擎 ============ */
(function(){
'use strict';
const SS = window.SS = window.SS || {};
const $ = s => document.querySelector(s);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const rnd=(a,b)=>a+Math.random()*(b-a);
const SAVE_KEY='shaosong.save.v1', SET_KEY='shaosong.set.v1';

/* ---------- 设置 ---------- */
const DEF_SET={typeSpeed:18,vol:0.5,sfx:true,bgm:true,amb:true,vertical:true,historian:false,fontSize:17,typeSfx:false};
SS.settings=Object.assign({},DEF_SET);
try{ const s=JSON.parse(localStorage.getItem(SET_KEY)||'{}'); Object.assign(SS.settings,s); }catch(e){}
function saveSet(){ try{ localStorage.setItem(SET_KEY,JSON.stringify(SS.settings)); }catch(e){} }
SS.saveSet=saveSet;

/* ---------- 状态 ---------- */
SS.state=null; SS.scenes={}; SS.chapters=[]; SS.curScene=null;
let curChoices=[], typing=null, memStore=null;

function initStats(){ const o={}; SS.data.stats.forEach(s=>o[s.key]=s.init); return o; }
function initPersons(){ const o={}; Object.keys(SS.data.persons).forEach(function(k){ const p=SS.data.persons[k];
  o[k]={trust:p.trust!=null?p.trust:50,status:p.status||'在朝',met:false}; }); return o; }

SS.newGame=function(){
  SS.state={ v:1, scene:null, chapter:(SS.chapters[0]||{}).id, route:null,
    stats:initStats(), persons:initPersons(), flags:{}, log:[], ach:[], date:'五月初一',
    era:'建炎元年', place:'南京应天府', turn:0, battles:0, wins:0, started:Date.now() };
  $('#titleScreen').classList.add('hidden'); $('#game').classList.remove('hidden');
  SS.goto(SS.chapters[0].scenes[0].id);
};

/* ---------- 文本模板 ---------- */
function statDef(k){ return SS.data.stats.find(s=>s.key===k); }
SS.statDef=statDef;
function fmtStat(k){ const d=statDef(k), v=SS.state.stats[k]; if(!d) return v; return d.unit? (v+' '+d.unit) : String(Math.round(v)); }
SS.fmtStat=fmtStat;
SS.tpl=function(str){
  if(str==null) return '';
  return String(str)
    .replace(/\{\{date\}\}/g,SS.state.date).replace(/\{\{era\}\}/g,SS.state.era).replace(/\{\{place\}\}/g,SS.state.place)
    .replace(/\{\{s:([^}]+)\}\}/g,function(m,k){ return fmtStat(k.trim()); })
    .replace(/\{\{t:([^}]+)\}\}/g,function(m,k){ const p=SS.state.persons[k.trim()]; return p?String(Math.round(p.trust)):'—'; })
    .replace(/\{\{if:([^}|]+)\}\}([\s\S]*?)\{\{\/if\}\}/g,function(m,k,b){ return SS.state.flags[k.trim()]?b:''; })
    .replace(/\{\{nf:([^}|]+)\}\}([\s\S]*?)\{\{\/nf\}\}/g,function(m,k,b){ return SS.state.flags[k.trim()]?'':b; })
    .replace(/\{\{f:([^}]+)\}\}/g,function(m,k){ return SS.state.flags[k.trim()]||''; });
};
function parseInline(str){
  const out=[], re=/(\*\*[^*]+\*\*|〔[^〕]*〕|「[^」]*」|《[^》]*》)/g; let last=0,m;
  while((m=re.exec(str))){
    if(m.index>last) out.push({t:'txt',s:str.slice(last,m.index)});
    const s=m[0];
    if(s.indexOf('**')===0) out.push({t:'b',s:s.slice(2,-2)});
    else if(s.indexOf('〔')===0) out.push({t:'em',s:s});
    else if(s.indexOf('「')===0) out.push({t:'q',s:s});
    else out.push({t:'b',s:s.slice(1,-1)});
    last=re.lastIndex;
  }
  if(last<str.length) out.push({t:'txt',s:str.slice(last)});
  return out;
}
function fillStatic(box,text){
  const p=document.createElement('p');
  parseInline(text).forEach(function(s){
    let el;
    if(s.t==='em'){ el=document.createElement('em'); el.className='think'; }
    else if(s.t==='b'){ el=document.createElement('b'); }
    else if(s.t==='q'){ el=document.createElement('span'); el.className='say'; }
    else el=document.createElement('span');
    el.textContent=s.s; p.appendChild(el);
  });
  box.appendChild(p);
}

/* ---------- 打字机 ---------- */
function typeParas(box,paras,done){
  box.innerHTML='';
  const list=(paras||[]).map(function(p){
    if(p && typeof p==='object' && !Array.isArray(p)) return {text:SS.tpl(p.text),head:!!p.head};
    const s=String(p);
    if(s.indexOf('##')===0) return {text:SS.tpl(s.slice(2).trim()),head:true};
    return {text:SS.tpl(s),head:false};
  }).filter(function(p){ return p.text!=null && p.text!==''; });
  let i=0, dead=false;
  function nextPara(){
    if(dead) return;
    if(i>=list.length){ typing=null; if(done) done(); return; }
    const item=list[i++], p=document.createElement('p');
    if(item.head) p.className='head';
    box.appendChild(p);
    if(box.parentNode) box.parentNode.scrollTop=box.parentNode.scrollHeight;
    typeOne(p,item.text,nextPara);
  }
  function typeOne(p,text,cb){
    const segs=parseInline(text);
    const nodes=segs.map(function(s){
      let el;
      if(s.t==='em'){ el=document.createElement('em'); el.className='think'; }
      else if(s.t==='b'){ el=document.createElement('b'); }
      else if(s.t==='q'){ el=document.createElement('span'); el.className='say'; }
      else el=document.createElement('span');
      p.appendChild(el); return {el:el,s:s.s,i:0};
    });
    if(!nodes.length){ cb(); return; }
    const cur=document.createElement('span'); cur.className='cursor'; p.appendChild(cur);
    const sp=SS.settings.typeSpeed;
    if(sp<=0){ nodes.forEach(function(n){ n.el.textContent=n.s; }); cur.remove(); cb(); return; }
    let k=0; const per = sp<8?4:(sp<16?2:1);
    const step=function(){
      if(dead){ cur.remove(); return; }
      let b=per;
      while(b>0 && k<nodes.length){
        const n=nodes[k]; n.el.textContent+=n.s.charAt(n.i++); b--;
        if(SS.settings.typeSfx) SS.audio.sfx('brush');
        if(n.i>=n.s.length) k++;
      }
      if(box.parentNode) box.parentNode.scrollTop=box.parentNode.scrollHeight;
      if(k>=nodes.length){ cur.remove(); setTimeout(cb, sp<10?110:210); return; }
      typing.timer=setTimeout(step,sp);
    };
    typing={ flush:function(){ dead=true; clearTimeout(typing.timer);
        nodes.forEach(function(n){ n.el.textContent=n.s; }); cur.remove();
        while(i<list.length){ const it=list[i++]; fillStatic(box,it.text); const q=box.lastChild; if(it.head) q.className='head'; }
        typing=null; if(done) done(); }, timer:null };
    step();
  }
  nextPara();
}
SS.typeParas=typeParas;

/* ---------- 效果 ---------- */
SS.applyEffects=function(eff,silent){
  if(!eff) return '';
  const st=SS.state, parts=[];
  if(eff.stat) Object.keys(eff.stat).forEach(function(k){
    if(st.stats[k]==null) return;
    const d=statDef(k), v=eff.stat[k];
    st.stats[k]=Number((st.stats[k]+v).toFixed(2));
    if(d) st.stats[k]=clamp(st.stats[k],d.min,d.max);
    parts.push((v>0?'+':'')+v+' '+k);
    if(!silent) SS.toast((v>0?'+':'')+v+'　'+k, v>0?'up':'down');
  });
  if(eff.person) Object.keys(eff.person).forEach(function(k){
    const p=st.persons[k]; if(!p) return; const o=eff.person[k];
    if(o.trust!=null){ p.trust=clamp(p.trust+o.trust,0,100);
      parts.push(k+' 信任'+(o.trust>0?'+':'')+o.trust);
      if(!silent) SS.toast(k+'　信任 '+(o.trust>0?'+':'')+o.trust, o.trust>0?'up':'down'); }
    if(o.status) p.status=o.status;
    if(o.met) p.met=true;
  });
  if(eff.flag) Object.keys(eff.flag).forEach(function(k){ st.flags[k]=eff.flag[k]; });
  if(eff.route) st.route=eff.route;
  if(eff.date) st.date=eff.date;
  if(eff.era) st.era=eff.era;
  if(eff.place) st.place=eff.place;
  if(eff.ach) eff.ach.forEach(function(a){ SS.giveAch(a); });
  SS.renderStats(); SS.checkEndings();
  return parts.join('　');
};
SS.log=function(text,eff){
  const st=SS.state; if(!st) return;
  st.log.unshift({n:st.log.length+1,time:st.era+' '+st.date,place:st.place,text:text,eff:eff||''});
  if(st.log.length>400) st.log.length=400;
};

/* ---------- 成就 / 结局 ---------- */
SS.giveAch=function(id){
  const st=SS.state, def=SS.data.achievements[id];
  if(!def || st.ach.indexOf(id)>=0) return;
  st.ach.push(id); SS.toast('得　「'+def.name+'」','up'); SS.audio.sfx('chime');
};
SS.checkEndings=function(){
  const st=SS.state; if(!st) return;
  if(st.stats['疑心']>=100) return SS.ending('end_reveal');
  if(st.stats['御体']<=0) return SS.ending('end_death');
  if(st.stats['军心']<=12 && st.stats['威望']<=28) return SS.ending('end_coup');
  if(st.stats['金势']>=98 && st.stats['兵力']<=6) return SS.ending('end_capture');
  if(st.stats['国用']<=-40 && st.stats['军心']<=25) return SS.ending('end_broke');
};
SS.ending=function(id){
  const e=SS.data.endings[id]; if(!e) return;
  SS.audio.bgm('sorrow'); SS.audio.sfx('bad'); if(SS.settings.amb) SS.audio.ambient('candle');
  $('#chapText').textContent='终'; $('#sceneTitle').textContent=e.title; $('#moodTag').textContent='结局';
  $('#choices').innerHTML=''; $('#panelBox').classList.add('hidden');
  $('#replyBox').classList.add('hidden'); $('#reportBox').classList.add('hidden');
  typeParas($('#sceneText'), e.text(SS.state), function(){
    const c=$('#choices'), b=document.createElement('button');
    b.className='choice';
    b.innerHTML='<span class="num">终</span><span class="cbody"><span class="ctext">'+e.epitaph+'</span></span>';
    b.onclick=function(){ SS.audio.sfx('click'); SS.title(); };
    c.appendChild(b);
  });
};

/* ---------- 条件 ---------- */
function meets(req){
  if(!req) return {ok:true,miss:[]};
  const st=SS.state, miss=[];
  if(req.stat) Object.keys(req.stat).forEach(function(k){ if((st.stats[k]||0)<req.stat[k]) miss.push(k+'≥'+req.stat[k]); });
  if(req.maxStat) Object.keys(req.maxStat).forEach(function(k){ if((st.stats[k]||0)>req.maxStat[k]) miss.push(k+'≤'+req.maxStat[k]); });
  if(req.flag) Object.keys(req.flag).forEach(function(k){ if(st.flags[k]!==req.flag[k]) miss.push('需「'+k+'」'); });
  if(req.notFlag) Object.keys(req.notFlag).forEach(function(k){ if(st.flags[k]===req.notFlag[k]) miss.push('不可有「'+k+'」'); });
  if(req.person) Object.keys(req.person).forEach(function(k){ const p=st.persons[k];
    if(!p||p.trust<(req.person[k].trust||0)) miss.push(k+'信任≥'+req.person[k].trust); });
  if(req.route && st.route!==req.route) miss.push('路线：'+req.route);
  return {ok:miss.length===0,miss:miss};
}
SS.meets=meets;
function choiceList(sc){
  let ch = typeof sc.choices==='function'? sc.choices(SS.state) : (sc.choices||[]);
  ch = ch.filter(function(c){ return !(c.hidden && !meets(c.requires).ok); });
  return ch.map(function(c){ return Object.assign({_r:meets(c.requires)},c); });
}

/* ---------- 渲染 ---------- */
SS.routeName=function(r){ return {north:'北幸东京',mid:'留守应天',south:'南渡淮扬'}[r]||'未定'; };
SS.renderStats=function(){
  const box=$('#statBars'); if(!box||!SS.state) return;
  if(!box.children.length){
    SS.data.stats.forEach(function(d){
      const el=document.createElement('div'); el.className='stat'; el.setAttribute('data-k',d.key); el.title=d.desc;
      el.innerHTML='<span class="s-lab">'+d.label+'</span><span class="s-bar"><i class="s-fill"></i></span><span class="s-val"></span>';
      box.appendChild(el);
    });
  }
  SS.data.stats.forEach(function(d){
    const el=box.querySelector('.stat[data-k="'+d.key+'"]'); if(!el) return;
    const v=SS.state.stats[d.key];
    const pct=(d.max<=100&&d.min>=0)? clamp(v/d.max*100,0,100) : clamp(v/100*100,0,100);
    el.querySelector('.s-fill').style.width=Math.max(2,pct)+'%';
    el.querySelector('.s-fill').style.background=d.color||'#c8a25a';
    el.querySelector('.s-val').textContent=d.unit?String(v):String(Math.round(v));
    const bad = d.bad ? v>=(d.max*0.75) : (d.min>=0&&d.max<=100 ? v<=(d.max*0.2) : false);
    el.classList.toggle('danger',!!bad);
  });
  $('#eraText').textContent=SS.state.era;
  $('#dateText').textContent=SS.state.date;
  $('#placeText').textContent=SS.state.place;
  const st=SS.state;
  $('#statusLine').textContent='第 '+st.turn+' 回　｜　路线：'+SS.routeName(st.route)+'　｜　战 '+st.battles+' 胜 '+st.wins+
    '　｜　成就 '+st.ach.length+'/'+Object.keys(SS.data.achievements).length;
};

SS.goto=function(id,skipTrans){
  const sc=SS.scenes[id];
  if(!sc){ SS.toast('场景缺失：'+id,'down'); return; }
  SS.state.turn++; SS.state.scene=id;
  const go=function(){
    SS.curScene=sc;
    if(sc.era) SS.state.era=sc.era;
    if(sc.date) SS.state.date=sc.date;
    if(sc.place) SS.state.place=sc.place;
    const ch=SS.chapters.filter(function(c){return c.id===sc.chapter;})[0];
    $('#chapText').textContent=ch?ch.label:'—';
    $('#sceneTitle').textContent=sc.title||'—';
    $('#moodTag').textContent=(sc.time||'')+(sc.placeShort?('　·　'+sc.placeShort):'');
    $('#replyBox').classList.add('hidden'); $('#reportBox').classList.add('hidden'); $('#panelBox').classList.add('hidden');
    SS.renderStats();
    if(SS.settings.amb) SS.audio.ambient(sc.mood||'candle');
    SS.audio.bgm(sc.bgm||'palace');
    SS.audio.sfx('page');
    if(sc.flag) Object.keys(sc.flag).forEach(function(k){ SS.state.flags[k]=sc.flag[k]; });
    if(sc.onEnter){ const e=SS.applyEffects(sc.onEnter,true); if(e) SS.log('〔'+(sc.title||'')+'〕'+e); }
    if(sc.ach) sc.ach.forEach(function(a){ SS.giveAch(a); });
    const text = typeof sc.text==='function'? sc.text(SS.state) : sc.text;
    $('#choices').innerHTML=''; $('#btnSkip').classList.remove('hidden');
    typeParas($('#sceneText'), text, function(){ renderAfter(sc); });
    SS.autosave();
  };
  const v=$('#inkVeil');
  if(skipTrans){ go(); }
  else { v.classList.add('on'); setTimeout(function(){ go(); setTimeout(function(){ v.classList.remove('on'); },200); },430); }
};

function renderAfter(sc){
  $('#btnSkip').classList.add('hidden');
  if(sc.type==='battle') return renderBattle(sc);
  if(sc.type==='check') return renderCheck(sc);
  if(sc.type==='stage') return renderStage(sc);
  curChoices=choiceList(sc); if(curChoices.length && !curChoices.some(function(c){ return c._r.ok; }) && !sc.next){ curChoices=[{_r:{ok:true,miss:[]},text:'（此路已绝）收卷回京',act:'title',log:'路绝收卷。'}]; }
  const box=$('#choices'); box.innerHTML='';
  if(!curChoices.length && sc.next){ addContinue(sc.next); return; }
  curChoices.forEach(function(c,i){
    const b=document.createElement('button');
    b.className='choice'+(c._r.ok?'':' locked'); b.style.animationDelay=(i*0.06)+'s';
    let h='<span class="num">'+(i+1)+'</span><span class="cbody"><span class="ctext">'+SS.tpl(c.text)+'</span>';
    if(c.tag) h+='<span class="ctag">'+c.tag+'</span>';
    if(!c._r.ok && c._r.miss.length) h+='<span class="cneed">未足：'+c._r.miss.join('　')+'</span>';
    else if(c.need) h+='<span class="cneed">'+SS.tpl(c.need)+'</span>';
    if(SS.settings.historian && c.effects){ const p=predict(c.effects); if(p) h+='<span class="cpred">史官模式：'+p+'</span>'; }
    h+='</span>';
    b.innerHTML=h;
    b.onclick=function(){ if(c._r.ok) SS.choose(i); else { SS.audio.sfx('bad'); SS.toast('此时还不能这样做','down'); } };
    box.appendChild(b);
  });
}
function predict(eff){
  const p=[];
  if(eff.stat) Object.keys(eff.stat).forEach(function(k){ p.push(k+(eff.stat[k]>0?'+':'')+eff.stat[k]); });
  if(eff.person) Object.keys(eff.person).forEach(function(k){ if(eff.person[k].trust) p.push(k+'信任'+(eff.person[k].trust>0?'+':'')+eff.person[k].trust); });
  return p.join(' ');
}
function addContinue(target,label){
  const box=$('#choices'), b=document.createElement('button');
  b.className='choice';
  b.innerHTML='<span class="num">▶</span><span class="cbody"><span class="ctext">'+(label||'继续')+'</span></span>';
  b.onclick=function(){ SS.audio.sfx('click'); if(target) SS.goto(target); };
  box.appendChild(b);
}
SS.addContinue=addContinue;

SS.choose=function(i){
  const c=curChoices[i]; if(!c||!c._r.ok) return;
  const sc=SS.curScene;
  SS.audio.sfx(c.sound||'click');
  const eff=c.effects?SS.applyEffects(c.effects):'';
  SS.log(c.log||String(c.text).replace(/\*\*/g,''), eff);
  if(c.ach) c.ach.forEach(function(a){ SS.giveAch(a); });
  $('#choices').innerHTML=''; curChoices=[];
  const target = typeof c.goto==='function'? c.goto(SS.state) : c.goto;
  const finish=function(){ if(c.act==='title') return SS.title(); if(c.act==='export'){ SS.exportLog(); return renderAfter(sc); } if(c.end) return SS.ending(c.end); if(target) SS.goto(target); else if(sc.defaultGoto) SS.goto(sc.defaultGoto); else renderAfter(sc); };
  if(c.reply){
    const rb=$('#replyBox'); rb.classList.remove('hidden');
    const rep = typeof c.reply==='function'? c.reply(SS.state) : c.reply;
    typeParas(rb, Array.isArray(rep)?rep:[rep], function(){
      addContinue(null,'继续');
      $('#choices').firstChild.onclick=function(){ SS.audio.sfx('click'); finish(); };
    });
  } else finish();
};
/* ---------- 掷签判定 ---------- */
function renderCheck(sc){
  const cf=sc.check, box=$('#panelBox'), st=SS.state;
  box.classList.remove('hidden');
  box.innerHTML='<h4>'+SS.tpl(cf.label)+'</h4>'+
    (cf.desc?'<p style="font-size:.93em;color:var(--ink-2)">'+SS.tpl(cf.desc)+'</p>':'')+
    '<p style="font-size:.93em">所凭：<b>'+cf.stat+'</b> 现为 <b>'+SS.fmtStat(cf.stat)+'</b>　·　所求：<b>'+cf.dc+'</b>　（另有 ±15 天时）</p>';
  const b=document.createElement('button'); b.className='btn btn-primary'; b.textContent='掷　签';
  b.onclick=function(){
    SS.audio.sfx('drum');
    let bonus=0;
    if(cf.bonusFlag) Object.keys(cf.bonusFlag).forEach(function(k){ if(st.flags[k]) bonus+=cf.bonusFlag[k]; });
    const roll=Math.round((st.stats[cf.stat]||0)+bonus+rnd(-15,15));
    const ok=roll>=cf.dc;
    const rb=$('#reportBox'); rb.classList.remove('hidden');
    rb.innerHTML='<h4>'+(ok?'〔成〕':'〔不成〕')+'　签数 '+roll+' / '+cf.dc+'</h4>';
    typeParas(rb, ok?cf.successText:cf.failText, function(){
      const e=SS.applyEffects(ok?cf.successEffects:cf.failEffects);
      SS.log((cf.logLabel||cf.label)+'：'+(ok?'成':'不成')+'（'+roll+'/'+cf.dc+'）', e);
      box.innerHTML=''; box.classList.add('hidden');
      addContinue(ok?cf.successTo:cf.failTo);
    });
  };
  box.appendChild(b);
}

/* ---------- 战役推演 ---------- */
function renderBattle(sc){
  const bt=sc.battle, box=$('#panelBox'), sel={cmd:null,plan:null};
  box.classList.remove('hidden');
  let h='<h4>'+SS.tpl(bt.title)+'</h4><p style="font-size:.93em">'+SS.tpl(bt.intro)+'</p>';
  h+='<p style="font-size:.93em;color:var(--red)">敌：'+bt.enemy.name+'　约 '+bt.enemy.force+' 万骑　其意在于「'+bt.enemy.plan+'」</p>';
  h+='<div style="font-family:var(--kai);letter-spacing:2px;margin:12px 0 2px">择　帅</div>';
  bt.commanders.forEach(function(c,i){
    const p=SS.state.persons[c.id], r=meets(c.need), avail=r.ok;
    h+='<button class="cmd-card" data-cmd="'+i+'" '+(avail?'':'disabled style="opacity:.5"')+'>'+
       '<span class="cn">'+c.id+'</span> <span class="cd">战才 '+c.atk+(p?'　·　信任 '+Math.round(p.trust):'')+'</span>'+
       '<div class="cd">'+SS.tpl(c.desc)+(avail?'':'　·　未足：'+r.miss.join('　'))+'</div></button>';
  });
  h+='<div style="font-family:var(--kai);letter-spacing:2px;margin:12px 0 2px">择　方略</div>';
  bt.plans.forEach(function(p,i){
    h+='<button class="cmd-card" data-plan="'+i+'"><span class="cn">'+p.name+'</span><div class="cd">'+SS.tpl(p.desc)+'</div></button>';
  });
  h+='<div class="row"><button class="btn btn-primary" id="btnFight" disabled>进　兵</button>'+
     '<span class="cd" style="font-size:12px;color:var(--ink-3)">胜负取决于兵力、军心、主将战才、方略相克与天时</span></div>';
  box.innerHTML=h;
  function upd(){ const f=$('#btnFight'); if(f) f.disabled=!(sel.cmd!=null&&sel.plan!=null); }
  box.querySelectorAll('[data-cmd]').forEach(function(el){ el.onclick=function(){ if(el.disabled) return;
    sel.cmd=+el.getAttribute('data-cmd'); box.querySelectorAll('[data-cmd]').forEach(function(x){x.classList.remove('sel');});
    el.classList.add('sel'); upd(); SS.audio.sfx('click'); }; });
  box.querySelectorAll('[data-plan]').forEach(function(el){ el.onclick=function(){
    sel.plan=+el.getAttribute('data-plan'); box.querySelectorAll('[data-plan]').forEach(function(x){x.classList.remove('sel');});
    el.classList.add('sel'); upd(); SS.audio.sfx('click'); }; });
  $('#btnFight').onclick=function(){ resolveBattle(bt,sel); };
}
function resolveBattle(bt,sel){
  const st=SS.state, cmd=bt.commanders[sel.cmd], plan=bt.plans[sel.plan], p=st.persons[cmd.id];
  let my = st.stats['兵力']*2.0 + st.stats['军心']*0.6 + cmd.atk*0.5 + (plan.bonus||0) + (p?p.trust*0.05:0) + rnd(-12,12);
  if(st.flags['选锋']) my+=6; if(st.flags['补饷']) my+=5; if(st.flags['天子在军']) my+=8; if(st.flags['招义军']) my+=4;
  if(plan.counter && plan.counter===bt.enemy.plan) my+=14; if(plan.need && !meets(plan.need).ok) my-=20;
  const en = bt.enemy.force*10 + st.stats['金势']*0.45 + rnd(-10,10);
  const ratio=my/Math.max(en,1);
  let grade = ratio>=1.30?'great':(ratio>=1.06?'win':(ratio>=0.93?'draw':'loss'));
  if(plan.risk && Math.random()<plan.risk) grade=(grade==='great'||grade==='win')?'draw':'loss';
  const effMap={
    great:{stat:{'军心':13,'威望':11,'金势':-7,'兵力':-1,'民心':8},ach:['a_first_win']},
    win:{stat:{'军心':8,'威望':6,'金势':-4,'兵力':-2,'民心':4},ach:['a_first_win']},
    draw:{stat:{'军心':-3,'威望':-2,'兵力':-3,'金势':1}},
    loss:{stat:{'军心':-11,'威望':-8,'金势':6,'兵力':-5,'御体':-5,'民心':-6}}
  };
  st.battles++; if(grade==='great'||grade==='win') st.wins++;
  SS.audio.sfx(grade==='loss'?'bad':'sword');
  if(grade==='great') setTimeout(function(){ SS.audio.sfx('chime'); },700);
  SS.audio.bgm(grade==='loss'?'sorrow':'war');
  const rep=$('#reportBox'); rep.classList.remove('hidden');
  const lines=(bt.report&&bt.report[grade])?bt.report[grade]:['战报未详。'];
  rep.innerHTML='<h4>'+({great:'大　捷',win:'克　捷',draw:'相　持',loss:'败　绩'})[grade]+'　·　'+SS.tpl(bt.title)+'</h4>'+
    '<p style="font-size:.9em;color:var(--ink-3)">主将 '+cmd.id+'　方略「'+plan.name+'」　敌 '+bt.enemy.name+'　　战力比 '+ratio.toFixed(2)+'</p>';
  typeParas(rep, lines.map(function(x){ return SS.tpl(x); }), function(){
    const e=SS.applyEffects(effMap[grade]);
    if(cmd.after) SS.applyEffects(typeof cmd.after==='function'?cmd.after(grade):cmd.after);
    SS.log('〔战〕'+SS.tpl(bt.title)+'：'+cmd.id+'以「'+plan.name+'」当'+bt.enemy.name+'——'+({great:'大捷',win:'胜',draw:'相持',loss:'败'})[grade], e);
    if(p) p.met=true;
    const pb=$('#panelBox'); pb.innerHTML=''; pb.classList.add('hidden');
    const nx=bt.outcomes[grade]||bt.outcomes.any;
    addContinue(typeof nx==='function'?nx(grade):nx);
  });
}

/* ---------- 卷末结算 ---------- */
function gradeOf(d,v){
  if(d.bad) return v>=80?'危':(v>=55?'忧':(v>=30?'平':'安'));
  if(d.min<0) return v<0?'匮':(v<25?'窘':'裕');
  return v>=80?'盛':(v>=60?'隆':(v>=40?'平':(v>=22?'衰':'危')));
}
function judge(st){
  let score=0;
  score += st.stats['威望']*0.8 + st.stats['民心']*1.0 + st.stats['军心']*1.0 - st.stats['金势']*0.9 - st.stats['疑心']*0.5;
  score += st.stats['兵力']*2 + st.stats['国用']*0.4 + st.wins*12 - st.battles*2;
  if(st.flags['幸东京']) score+=22; if(st.flags['南幸']) score-=22;
  if(st.flags['杀士']) score-=25; if(st.flags['存士']) score+=18;
  if(st.flags['留李纲']) score+=12; if(st.flags['罢李纲']) score-=8;
  if(st.flags['罢黄汪']) score+=6;
  const t = score>=150?'中兴之基，已在这一年间悄悄立下。史官搁笔时叹道：「使宋室不亡者，其在此乎。」'
    : score>=90?'局面尚可为。朝中有人，军中有气，只是钱粮与敌骑两头都在催命。'
    : score>=30?'勉强支撑。你下的每一步棋都对，只是棋盘已经斜了。'
    : '这一年，你几乎把还能输的都输了一遍。史官写道：「建炎元年，帝南走，中原遂亡。」';
  return {score:score,text:t};
}
function renderStage(sc){
  const st=SS.state, box=$('#panelBox'), g=judge(st);
  box.classList.remove('hidden');
  let h='<h4>史官总评　<span style="font-size:12px;color:var(--ink-3)">（评 '+Math.round(g.score)+' 分）</span></h4><p style="font-size:.95em">'+g.text+'</p>';
  h+='<table><tr><th>项</th><th>值</th><th>评</th></tr>';
  SS.data.stats.forEach(function(d){ const v=st.stats[d.key];
    h+='<tr><td>'+d.label+'</td><td>'+(d.unit?v+' '+d.unit:Math.round(v))+'</td><td>'+gradeOf(d,v)+'</td></tr>'; });
  h+='</table><h4>成就</h4><div>';
  Object.keys(SS.data.achievements).forEach(function(k){ const a=SS.data.achievements[k], got=st.ach.indexOf(k)>=0;
    h+='<span class="ach'+(got?' got':'')+'" title="'+a.desc+'">'+(got?a.name:'？？？')+'</span>'; });
  h+='</div>';
  if(sc.stage&&sc.stage.summary) h+='<h4>本卷结语</h4><p style="font-size:.95em">'+SS.tpl(typeof sc.stage.summary==='function'?sc.stage.summary(st):sc.stage.summary)+'</p>';
  box.innerHTML=h;
  SS.audio.sfx('bell');
  if(sc.stage&&sc.stage.next){ if(sc.stage.nextLabel) h=''; addContinue(sc.stage.next, sc.stage.nextText||'展　卷　下　一　章'); }
  else addContinue(null,'收　卷');
}

/* ---------- 存档 ---------- */
function store(){ if(memStore) return memStore; try{ return JSON.parse(localStorage.getItem(SAVE_KEY)||'{}'); }catch(e){ return {}; } }
function putStore(o){ memStore=o; try{ localStorage.setItem(SAVE_KEY,JSON.stringify(o)); }catch(e){} }
function pack(){ const st=SS.state, sc=SS.scenes[st.scene]||SS.curScene;
  return {ts:Date.now(), meta:{chapter:st.chapter,route:st.route,title:sc?sc.title:'',date:st.era+' '+st.date,place:st.place,turn:st.turn,ach:st.ach.slice()},
    state:JSON.parse(JSON.stringify(st))}; }
SS.autosave=function(){ if(!SS.state||!SS.state.scene) return; const s=store(); s.auto=pack(); putStore(s); };
SS.saveSlot=function(n){ const s=store(); s['s'+n]=pack(); putStore(s); SS.toast('已存入「档 '+n+'」','up'); SS.audio.sfx('seal'); };
SS.loadSlot=function(n){ const s=store(), d=s[n==='auto'?'auto':'s'+n]; if(!d) return false;
  SS.state=JSON.parse(JSON.stringify(d.state));
  $('#titleScreen').classList.add('hidden'); $('#game').classList.remove('hidden');
  applySettings(); SS.goto(SS.state.scene,true); SS.toast('已续旧档','up'); return true; };
SS.slotInfo=function(n){ return store()[n==='auto'?'auto':'s'+n]; };

/* ---------- Toast ---------- */
SS.toast=function(msg,kind){
  const w=$('#toasts'); if(!w) return;
  const el=document.createElement('div'); el.className='toast '+(kind||''); el.textContent=msg; w.appendChild(el);
  setTimeout(function(){ el.classList.add('fade'); },2200);
  setTimeout(function(){ if(el.parentNode) el.remove(); },2900);
  while(w.children.length>6) w.firstChild.remove();
};

/* ---------- 面板 ---------- */
function openModal(title,html){ $('#modalTitle').textContent=title; $('#modalBody').innerHTML=html; $('#modal').classList.remove('hidden'); SS.audio.sfx('page'); }
function closeModal(){ $('#modal').classList.add('hidden'); }
SS.openModal=openModal;

function panelPersons(){
  const st=SS.state; let h='';
  [['文','文臣宰执'],['武','武将'],['宗','宗室 · 内廷'],['敌','金人 · 伪命']].forEach(function(cp){
    const list=Object.keys(SS.data.persons).filter(function(k){ return SS.data.persons[k].camp===cp[0]; });
    if(!list.length) return;
    h+='<h3>'+cp[1]+'</h3>';
    list.forEach(function(k){
      const d=SS.data.persons[k], p=st.persons[k]||{trust:0,status:'未遇'};
      const cls=d.camp==='武'?'wu':(d.camp==='敌'?'di':(d.camp==='宗'?'zong':''));
      h+='<div class="person '+cls+'"><div class="avatar">'+k.charAt(0)+'</div><div class="pinfo">'+
         '<div class="pname">'+k+'　<span class="ptitle">'+d.title+'</span></div>'+
         (d.camp==='敌'?'':'<div class="pbar"><i style="width:'+clamp(p.trust,0,100)+'%"></i></div><div class="ptitle">信任 '+Math.round(p.trust)+'　·　'+p.status+'</div>')+
         '<div class="pnote">'+SS.tpl(d.note)+'</div></div></div>';
    });
  });
  openModal('人物录',h);
}
SS.exportLog=function(){ const st=SS.state; if(!st||!st.log.length) return SS.toast('起居注尚空','down'); const NL=String.fromCharCode(10); const txt='《起居注》　绍宋 · 朕的建炎'+NL+NL+st.log.slice().reverse().map(function(l){ return l.time+'　'+(l.place||'')+NL+'　　'+l.text+(l.eff?NL+'　　（'+l.eff+'）':''); }).join(NL+NL); const blob=new Blob([txt],{type:'text/plain;charset=utf-8'}), a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='起居注.txt'; document.body.appendChild(a); a.click(); a.remove(); SS.toast('《起居注》已导出','up'); };
function panelLog(){
  const st=SS.state;
  let h='<div class="row"><button class="btn btn-small" id="expLog">导出《起居注》</button><span style="font-size:12px;color:var(--ink-3)">共 '+st.log.length+' 条</span></div>';
  h+=st.log.slice().reverse().map(function(l){
    return '<div class="log-item"><div class="lt">'+l.time+'　·　'+(l.place||'')+'</div><div>'+SS.tpl(l.text)+'</div>'+
      (l.eff?'<div class="le">'+l.eff+'</div>':'')+'</div>';
  }).join('');
  openModal('起居注',h);
  $('#expLog').onclick=function(){
    const txt='《起居注》　绍宋 · 朕的建炎\n\n'+st.log.slice().reverse().map(function(l){
      return l.time+'　'+(l.place||'')+'\n　　'+l.text+(l.eff?'\n　　（'+l.eff+'）':''); }).join('\n\n');
    const blob=new Blob([txt],{type:'text/plain;charset=utf-8'}), a=document.createElement('a');
    a.href=URL.createObjectURL(blob); a.download='起居注.txt'; document.body.appendChild(a); a.click(); a.remove();
  };
}
function panelNote(){
  const sc=SS.curScene, n=sc&&sc.note;
  if(!n) return openModal('史海钩沉','<p>本回暂无考据附注。</p>');
  let h='<h3>'+n.title+'</h3>';
  if(n.hist) h+='<div class="note-block"><div class="nl">史</div><p>'+n.hist+'</p></div>';
  if(n.novel) h+='<div class="note-block"><div class="nl">《绍宋》</div><p>'+n.novel+'</p></div>';
  if(n.game) h+='<div class="note-block"><div class="nl">本作</div><p>'+n.game+'</p></div>';
  openModal('史海钩沉',h);
}
function panelSave(){
  let h='<div class="row"><button class="btn btn-small" id="svAuto">读取自动档</button><span style="font-size:12px;color:var(--ink-3)">每入一回自动存一次</span></div>';
  [1,2,3].forEach(function(n){
    const d=SS.slotInfo(n);
    h+='<div class="slot"><div class="sinfo"><div class="sname">档 '+n+'　'+(d?d.meta.date+'　'+d.meta.title:'（空）')+'</div>'+
       (d?'<div style="font-size:12px;color:var(--ink-3)">'+new Date(d.ts).toLocaleString()+'　·　'+SS.routeName(d.meta.route)+'　·　第 '+d.meta.turn+' 回</div>':'')+'</div>'+
       '<button class="btn btn-small" data-sv="'+n+'">存</button><button class="btn btn-small" data-ld="'+n+'" '+(d?'':'disabled')+'>读</button></div>';
  });
  h+='<h3>携档出宫（导出 / 导入）</h3><textarea id="ioBox" placeholder="导出的存档文本会出现在这里；也可把旧存档文本粘贴进来导入"></textarea>'+
     '<div class="row"><button class="btn btn-small" id="btnExp">导出</button><button class="btn btn-small" id="btnImp">导入</button>'+
     '<button class="btn btn-small" id="btnWipe" style="border-color:#9c2b20;color:#9c2b20">尽毁存档</button></div>';
  openModal('存档 · 读档',h);
  $('#svAuto').onclick=function(){ const d=SS.slotInfo('auto'); if(!d) return SS.toast('尚无自动档','down'); closeModal(); SS.loadSlot('auto'); };
  document.querySelectorAll('[data-sv]').forEach(function(b){ b.onclick=function(){ SS.saveSlot(+b.getAttribute('data-sv')); closeModal(); panelSave(); }; });
  document.querySelectorAll('[data-ld]').forEach(function(b){ b.onclick=function(){ closeModal(); SS.loadSlot(+b.getAttribute('data-ld')); }; });
  $('#btnExp').onclick=function(){ const s=SS.slotInfo('auto'); if(!s) return SS.toast('尚无存档','down');
    $('#ioBox').value=btoa(unescape(encodeURIComponent(JSON.stringify(s)))); };
  $('#btnImp').onclick=function(){ try{ const o=JSON.parse(decodeURIComponent(escape(atob($('#ioBox').value.trim()))));
    const s=store(); s.s3=o; putStore(s); SS.toast('已导入至档 3','up'); closeModal(); panelSave(); }catch(e){ SS.toast('存档文本无法识别','down'); } };
  $('#btnWipe').onclick=function(){ if(confirm('确定毁去所有存档？')){ putStore({}); closeModal(); panelSave(); } };
}
function panelSettings(){
  const s=SS.settings;
  const h='<h3>阅读</h3>'+
   '<div class="row"><label>字显之速 <input type="range" id="spRange" min="0" max="45" value="'+s.typeSpeed+'"></label><span id="spVal">'+s.typeSpeed+'</span></div>'+
   '<div class="row"><label>字号 <input type="range" id="fsRange" min="14" max="24" value="'+s.fontSize+'"></label><span id="fsVal">'+s.fontSize+'</span></div>'+
   '<div class="row"><label><input type="checkbox" id="ckVert" '+(s.vertical?'checked':'')+'> 回目竖排</label>'+
   '<label><input type="checkbox" id="ckHist" '+(s.historian?'checked':'')+'> 史官模式（显示条件与增减）</label></div>'+
   '<h3>声</h3>'+
   '<div class="row"><label>音量 <input type="range" id="volRange" min="0" max="100" value="'+Math.round(s.vol*100)+'"></label></div>'+
   '<div class="row"><label><input type="checkbox" id="ckSfx" '+(s.sfx?'checked':'')+'> 音效</label>'+
   '<label><input type="checkbox" id="ckBgm" '+(s.bgm?'checked':'')+'> 雅乐</label>'+
   '<label><input type="checkbox" id="ckAmb" '+(s.amb?'checked':'')+'> 环境声</label>'+
   '<label><input type="checkbox" id="ckType" '+(s.typeSfx?'checked':'')+'> 笔触声</label></div>'+
   '<div class="row"><button class="btn btn-small" id="btnTryBell">试听钟磬</button><button class="btn btn-small" id="btnTryDrum">试听战鼓</button></div>'+
   '<h3>关于</h3><p style="font-size:.92em">本作以南宋建炎年间为骨、以《绍宋》为魂，第一人称扮演赵玖。<br/>现已成卷：卷一至卷九，正文至建炎十年明道宫，后日谈至建炎三十六年归政。<br/>数据驱动：新增章节只需追加 <code>js/data/chN.js</code> 并在 index.html 引入。</p>';
  openModal('设置',h);
  function bind(id,ev,fn){ const el=$('#'+id); if(el) el.addEventListener(ev,fn); }
  bind('spRange','input',function(e){ s.typeSpeed=+e.target.value; $('#spVal').textContent=s.typeSpeed; saveSet(); });
  bind('fsRange','input',function(e){ s.fontSize=+e.target.value; $('#fsVal').textContent=s.fontSize; applySettings(); saveSet(); });
  bind('volRange','input',function(e){ s.vol=+e.target.value/100; SS.audio.setVol(s.vol); saveSet(); });
  bind('ckVert','change',function(e){ s.vertical=e.target.checked; applySettings(); saveSet(); });
  bind('ckHist','change',function(e){ s.historian=e.target.checked; saveSet(); SS.toast('史官模式：'+(s.historian?'开':'关')); });
  bind('ckSfx','change',function(e){ s.sfx=e.target.checked; saveSet(); });
  bind('ckBgm','change',function(e){ s.bgm=e.target.checked; saveSet(); SS.audio.bgm(SS.curScene?SS.curScene.bgm:'palace',true); });
  bind('ckAmb','change',function(e){ s.amb=e.target.checked; saveSet(); SS.audio.ambient(s.amb?(SS.curScene?SS.curScene.mood:'candle'):'none',true); });
  bind('ckType','change',function(e){ s.typeSfx=e.target.checked; saveSet(); });
  bind('btnTryBell','click',function(){ SS.audio.sfx('bell'); });
  bind('btnTryDrum','click',function(){ SS.audio.sfx('drum'); });
}
function panelHelp(){
  openModal('凡例',
  '<h3>你是谁</h3><p>建炎元年五月初一，你在南京应天府醒来，身处康王赵构的身体里——但你不是赵构。史书上的他会南渡、会杀岳飞、会偏安一隅。你要走另一条路。</p>'+
  '<h3>怎么玩</h3><p>· 阅读文字，用鼠标或数字键 <b>1–9</b> 选择应对。<br/>· 每个选择都会改动九项国运数值，并影响人物对你的<b>信任</b>。<br/>· 灰色选项表示条件未足，并写明缺什么。<br/>· 「掷签」「战役」含随机成分，但数值越高越稳。<br/>· 空格 / 回车：加速或继续；<b>S</b> 存档，<b>P</b> 人物录，<b>N</b> 起居注，<b>H</b> 史海钩沉，<b>Esc</b> 回卷首。</p>'+
  '<h3>九项国运</h3><p>'+SS.data.stats.map(function(d){ return '<b>'+d.label+'</b>：'+d.desc; }).join('<br/>')+'</p>'+
  '<h3>数条死路</h3><p>「疑心」满百 → 身份败露；「军心」过低而「威望」不振 → 御营之变；「金势」逼顶且兵力枯竭 → 再度北狩；「御体」耗尽 → 劳瘁而崩；国用亏空过甚亦足以致命。</p>'+
  '<h3>关于史实</h3><p>顶栏「史」字可开《史海钩沉》，分三栏：<b>史</b>（《宋史》《建炎以来系年要录》等所载）、<b>《绍宋》</b>（榴弹怕水原作写法）、<b>本作</b>（为可玩性所做的改动）。</p>');
}
function applySettings(){
  document.documentElement.style.setProperty('--fs',SS.settings.fontSize+'px');
  document.body.classList.toggle('vertical',!!SS.settings.vertical);
}
SS.applySettings=applySettings;

/* ---------- 卷首 ---------- */
SS.title=function(){
  $('#game').classList.add('hidden'); $('#titleScreen').classList.remove('hidden');
  SS.audio.bgm('palace'); if(SS.settings.amb) SS.audio.ambient('candle');
};

SS.boot=function(){
  applySettings();
  SS.chapters=SS.data.chapters||[]; SS.chapters.forEach(function(ch){ (ch.scenes||[]).forEach(function(s){ s.chapter=ch.id; SS.scenes[s.id]=s; }); });
  const anySave=!!(SS.slotInfo('auto')||SS.slotInfo(1)||SS.slotInfo(2)||SS.slotInfo(3));
  const bc=$('#btnContinue'); if(!anySave){ bc.style.opacity=.45; bc.title='尚无旧档'; }
  const unlock=function(){ SS.audio.init(); SS.audio.resume();
    document.removeEventListener('pointerdown',unlock); document.removeEventListener('keydown',unlock); };
  document.addEventListener('pointerdown',unlock); document.addEventListener('keydown',unlock);
  $('#btnNew').onclick=function(){ SS.audio.init(); SS.audio.sfx('seal'); SS.newGame(); };
  $('#btnContinue').onclick=function(){ SS.audio.init(); SS.audio.sfx('click'); if(!anySave) return SS.toast('尚无旧档','down'); panelSave(); };
  $('#btnHelp').onclick=function(){ SS.audio.init(); SS.audio.sfx('click'); panelHelp(); };
  $('#btnListen').onclick=function(){ SS.audio.init(); SS.audio.bgm('palace',true); SS.audio.ambient('candle',true); SS.audio.sfx('bell'); SS.toast('雅乐已起'); };
  $('#btnNote').onclick=panelNote; $('#btnPersons').onclick=panelPersons; $('#btnLog').onclick=panelLog;
  $('#btnSave').onclick=panelSave; $('#btnSettings').onclick=panelSettings;
  $('#btnMenu').onclick=function(){ if(confirm('回到卷首？未存进度只留在自动档中。')){ SS.autosave(); SS.title(); } };
  $('#modalClose').onclick=closeModal;
  $('#modal').onclick=function(e){ if(e.target===$('#modal')) closeModal(); };
  $('#btnSkip').onclick=function(){ if(typing&&typing.flush) typing.flush(); };
  document.addEventListener('keydown',function(e){
    if(!$('#modal').classList.contains('hidden')){ if(e.key==='Escape') closeModal(); return; }
    if($('#game').classList.contains('hidden')) return;
    if(e.key>='1'&&e.key<='9'){ const i=+e.key-1; if(curChoices[i]) SS.choose(i); return; }
    if(e.key===' '||e.key==='Enter'){ e.preventDefault();
      if(typing&&typing.flush) typing.flush();
      else if($('#choices').children.length===1) $('#choices').firstChild.click();
      return; }
    const k=e.key.toLowerCase();
    if(k==='s') panelSave(); else if(k==='p') panelPersons(); else if(k==='n') panelLog();
    else if(k==='h') panelNote(); else if(k==='escape') SS.title();
  });
};
})();
