/* 端到端跑测：三条路线各走一遍 + 结局 + 存读档 + 面板 */
const fs=require('fs'), path=require('path');
const { buildDocument }=require('./dom.js');
const root=path.resolve(__dirname,'..');
const document=buildDocument(path.join(root,'index.html'));
const store={};
globalThis.document=document;
globalThis.localStorage={ getItem:function(k){ return Object.prototype.hasOwnProperty.call(store,k)?store[k]:null; },
  setItem:function(k,v){ store[k]=String(v); }, removeItem:function(k){ delete store[k]; } };
globalThis.window=globalThis; globalThis.confirm=function(){ return true; };
globalThis.Blob=function(){}; globalThis.URL={ createObjectURL:function(){ return 'blob:x'; } };
globalThis.performance=globalThis.performance||{now:function(){return Date.now();}};
const dataDir=path.join(root,'js/data');
const dataFiles=fs.readdirSync(dataDir).filter(function(f){ return /^ch\d+\.js$/.test(f); })
  .sort(function(a,b){ return Number(a.match(/\d+/)[0])-Number(b.match(/\d+/)[0]); })
  .map(function(f){ return 'js/data/'+f; });
['js/data/core.js'].concat(dataFiles,['js/audio.js','js/engine.js']).forEach(function(f){
  (0,eval)(fs.readFileSync(path.join(root,f),'utf8'));
});
const SS=window.SS;
SS.settings.typeSpeed=0; SS.settings.amb=false; SS.settings.bgm=false; SS.settings.sfx=false;
SS.boot();
const sleep=function(ms){ return new Promise(function(r){ setTimeout(r,ms); }); };
const btnsOf=function(el){ return el.children.filter(function(c){ return c.tagName==='BUTTON'; }); };

async function play(pref,label){
  document.querySelector('#btnNew').click();
  await sleep(700);
  const visited=[]; const errs=[]; let guard=0, lastScene='';
  while(guard++<260){
    try{
      const sc=SS.curScene;
      if(!sc){ await sleep(300); continue; }
      if(sc.id!==lastScene){ visited.push(sc.id); lastScene=sc.id; }
      const ch=document.querySelector('#choices'), panel=document.querySelector('#panelBox');
      const btns=btnsOf(ch);
      if(btns.length){
        let idx=0;
        const p=pref[sc.id];
        if(p!=null && btns[p] && !btns[p].classList.contains('locked')) idx=p;
        else { const ok=btns.findIndex(function(b){ return !b.classList.contains('locked'); }); if(ok>=0) idx=ok; }
        const finalChoice=sc.id==='c9s04';
        btns[idx].click();
        await sleep(660);
        if(finalChoice){
          const tail=document.querySelector('#choices').children.filter(function(b){ return b.tagName==='BUTTON'; });
          if(tail.length){ tail[0].click(); await sleep(660); }
          break;
        }
        continue;
      }
      if(panel && !panel.classList.contains('hidden') && panel.children.length){
        const fight=document.querySelector('#btnFight');
        if(fight){
          if(fight.disabled){
            const cs=panel.querySelectorAll('[data-cmd]').filter(function(b){ return !b.disabled; });
            const ps=panel.querySelectorAll('[data-plan]').filter(function(b){ return !b.disabled; });
            if(cs.length) cs[0].click();
            if(ps.length) ps[0].click();
          }
          if(!fight.disabled){ fight.click(); await sleep(420); continue; }
          errs.push('['+sc.id+'] 进兵按钮仍为禁用'); break;
        }
        const all=panel.querySelectorAll('button');
        if(all.length){ all[all.length-1].click(); await sleep(420); continue; }
      }
      await sleep(240);
    }catch(e){ errs.push((e&&e.stack)||String(e)); break; }
  }
  const st=SS.state;
  console.log('\n===== '+label+' =====');
  console.log('路线: '+SS.routeName(st.route)+'　回合: '+st.turn+'　战: '+st.battles+' 胜: '+st.wins);
  console.log('场景数: '+visited.length+'　末场景: '+visited[visited.length-1]);
  if(visited[visited.length-1]==='c9s04') console.log('终局: '+document.querySelector('#sceneTitle').textContent);
  console.log('成就('+st.ach.length+'): '+st.ach.map(function(a){ return SS.data.achievements[a]?SS.data.achievements[a].name:a; }).join('、'));
  console.log('数值: '+SS.data.stats.map(function(d){ return d.label+'='+Math.round(st.stats[d.key]); }).join(' '));
  console.log('起居注: '+st.log.length+' 条　人物已遇: '+Object.keys(st.persons).filter(function(k){ return st.persons[k].met; }).length);
  if(errs.length) console.log('!! 错误:\n'+errs.join('\n'));
  if(visited[visited.length-1]!=='c9s04') console.log('!! 未走到终章，停在 '+visited.slice(-3).join(' -> '));
  return visited;
}

(async function(){
  await play({c1s01:1,c1s07:0,c1s11:0},'北线（绍宋线）');
  await play({c1s01:3,c1s07:1,c1s11:3},'中线（留守应天）');
  await play({c1s01:2,c1s07:2,c1s11:4},'南线（史实线）');
  await play({c1s07:3,c1s07b:0,c1s09:2,c1s11:1},'北线·召宗泽+反罢黄汪');

  console.log('\n===== 结局触发 =====');
  ['end_reveal','end_coup','end_capture','end_death','end_broke','end_new_song'].forEach(function(id){
    try{ SS.ending(id); console.log('OK   '+id+'　'+SS.data.endings[id].title); }
    catch(e){ console.log('FAIL '+id+': '+((e&&e.message)||e)); }
  });

  console.log('\n===== 存读档 / 导出 / 面板 =====');
  try{ SS.saveSlot(1); SS.autosave(); console.log('存档 OK'); }catch(e){ console.log('存档 FAIL '+e.message); }
  try{ SS.loadSlot(1); console.log('读档 OK，当前场景 '+SS.state.scene); }catch(e){ console.log('读档 FAIL '+e.message); }
  try{ SS.exportLog(); console.log('导出起居注 OK'); }catch(e){ console.log('导出 FAIL '+e.message); }
  ['#btnPersons','#btnLog','#btnSave','#btnSettings','#btnHelp','#btnNote'].forEach(function(sel){
    try{ document.querySelector(sel).click(); console.log('面板 OK '+sel); }
    catch(e){ console.log('面板 FAIL '+sel+': '+((e&&e.message)||e)); }
  });
  try{ document.querySelector('#btnSkip').click(); console.log('跳过 OK'); }catch(e){ console.log('跳过 FAIL '+e.message); }
})();
