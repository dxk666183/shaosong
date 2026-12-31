/* 剧情完整性自检：场景链接、数值键、人物键、成就、结局、三线可达性 */
const fs=require('fs'), path=require('path');
const root=path.resolve(__dirname,'..');
const SS={ giveAch(){}, tpl:s=>String(s), routeName:r=>r, fmtStat:k=>k,
  data:{stats:[],persons:{},endings:{},achievements:{},chapters:[]} };
SS.defChapter=function(ch){ SS.data.chapters.push(ch); };
const win={SS};
const dataDir=path.join(root,'js/data');
const chapterFiles=fs.readdirSync(dataDir).filter(f=>/^ch\d+\.js$/.test(f))
  .sort((a,b)=>Number(a.match(/\d+/)[0])-Number(b.match(/\d+/)[0]))
  .map(f=>'js/data/'+f);
for(const f of ['js/data/core.js',...chapterFiles]){
  const code=fs.readFileSync(path.join(root,f),'utf8');
  new Function('window','SS','console',code)(win,SS,console);
}
const scenes={}, ids=[];
SS.data.chapters.forEach(ch=>ch.scenes.forEach(s=>{ if(scenes[s.id]) console.log('重复 id: '+s.id); scenes[s.id]=s; ids.push(s.id); }));
const statKeys=new Set(SS.data.stats.map(s=>s.key));
const errs=[], warns=[];
const mockState=route=>({ route, stats:Object.fromEntries([...statKeys].map(k=>[k,999])),
  persons:Object.fromEntries(Object.keys(SS.data.persons).map(k=>[k,{trust:99,status:''}])),
  flags:new Proxy({},{get:(t,p)=> (p==='拒义军'?false:true)}), ach:[], wins:1, battles:1, era:'x', date:'y', place:'z', log:[] });
function checkEffects(e,where){
  if(!e) return;
  if(e.stat) Object.keys(e.stat).forEach(k=>{ if(!statKeys.has(k)) errs.push(where+' 未知数值键 '+k); });
  if(e.person) Object.keys(e.person).forEach(k=>{ if(!SS.data.persons[k]) errs.push(where+' 未知人物 '+k); });
  if(e.ach) e.ach.forEach(a=>{ if(!SS.data.achievements[a]) errs.push(where+' 未知成就 '+a); });
}
function checkReq(r,where){
  if(!r) return;
  if(r.stat) Object.keys(r.stat).forEach(k=>{ if(!statKeys.has(k)) errs.push(where+' 条件未知数值 '+k); });
  if(r.maxStat) Object.keys(r.maxStat).forEach(k=>{ if(!statKeys.has(k)) errs.push(where+' 条件未知数值 '+k); });
  if(r.person) Object.keys(r.person).forEach(k=>{ if(!SS.data.persons[k]) errs.push(where+' 条件未知人物 '+k); });
}
const links=[]; // [from,to]
function addLink(from,to){ if(to) links.push([from,to]); }
ids.forEach(id=>{
  const s=scenes[id], W='['+id+']';
  if(s.onEnter) checkEffects(s.onEnter,W+' onEnter');
  if(s.ach) s.ach.forEach(a=>{ if(!SS.data.achievements[a]) errs.push(W+' 未知成就 '+a); });
  addLink(id,s.next); addLink(id,s.defaultGoto);
  const states=[mockState('north'),mockState('mid'),mockState('south')];
  const chLists = typeof s.choices==='function' ? states.map(s.choices) : [s.choices||[]];
  chLists.forEach(list=>list.forEach((c,i)=>{
    if(!c) return;
    checkEffects(c.effects,W+' 选项'+i);
    checkReq(c.requires,W+' 选项'+i);
    const g = typeof c.goto==='function'? c.goto(mockState('north')) : c.goto;
    addLink(id,g);
    if(c.end && !SS.data.endings[c.end]) errs.push(W+' 未知结局 '+c.end);
    if(c.act && !['title','export'].includes(c.act)) errs.push(W+' 未知 act '+c.act);
    if(!c.text && !c.goto && !c.act) warns.push(W+' 存在无文本无跳转的选项');
  }));
  if(s.type==='check'){ const cf=s.check;
    if(!statKeys.has(cf.stat)) errs.push(W+' 判定未知数值 '+cf.stat);
    checkEffects(cf.successEffects,W+' 判定成'); checkEffects(cf.failEffects,W+' 判定败');
    addLink(id,cf.successTo); addLink(id,cf.failTo); }
  if(s.type==='battle'){ const b=s.battle;
    b.commanders.forEach(c=>{ if(!SS.data.persons[c.id]) errs.push(W+' 主将非人物 '+c.id); checkReq(c.need,W+' 主将'+c.id); });
    b.plans.forEach(p=>checkReq(p.need,W+' 方略'+p.name));
    Object.keys(b.outcomes).forEach(k=>{ const t=b.outcomes[k]; addLink(id, typeof t==='function'? t('win') : t); }); }
  if(s.type==='stage' && s.stage){ addLink(id,s.stage.next); }
  if(!s.text) warns.push(W+' 无正文');
  if(!s.note && s.type!=='stage') warns.push(W+' 无史海钩沉');
});
// 死链
links.forEach(([f,t])=>{ if(!scenes[t]) errs.push('['+f+'] 指向不存在的场景 '+t); });
// 可达性（宽松：忽略 requires）
const adj={}; links.forEach(([f,t])=>{ (adj[f]=adj[f]||[]).push(t); });
const start=SS.data.chapters[0].scenes[0].id;
const seen=new Set([start]), q=[start];
while(q.length){ const n=q.shift(); (adj[n]||[]).forEach(t=>{ if(!seen.has(t)){ seen.add(t); q.push(t);} }); }
const unreach=ids.filter(i=>!seen.has(i));
// 终局可达
['c1s12n','c1s12m','c1s12s','c2x01','c2x02','c2x03','c2x04',
 'c3s01','c3s08','c4s01','c4s08','c5s01','c5s08','c6s01','c6s08',
 'c7s01','c7s10','c8s01','c8s08','c9s01','c9s04'].forEach(k=>{ if(!seen.has(k)) errs.push('关键场景不可达: '+k); });
// 无出口场景（除预告页与结局页）
ids.forEach(i=>{ const s=scenes[i]; const list=s.choices||[];
  const hasEnd=Array.isArray(list)&&list.some(c=>c&&(c.end||c.act));
  const hasOut=(adj[i]||[]).length>0 || (typeof s.choices==='function') || hasEnd;
  if(!hasOut && s.type!=='stage') warns.push('['+i+'] 无出口'); });
console.log('场景总数: '+ids.length+'　链接: '+links.length);
console.log('不可达场景: '+(unreach.length?unreach.join(', '):'无'));
console.log('--- 错误 ('+errs.length+') ---'); errs.slice(0,40).forEach(e=>console.log('  '+e));
console.log('--- 提示 ('+warns.length+') ---'); warns.slice(0,40).forEach(w=>console.log('  '+w));
