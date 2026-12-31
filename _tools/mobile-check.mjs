/* 手机视口实机检查：设备模拟、横向溢出、关键区域尺寸、截图。 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const views=[
  {width:390,height:844,label:'390x844'},
  {width:360,height:640,label:'360x640'},
  {width:844,height:390,label:'844x390-landscape'}
];

function chromePath(){
  const list=process.platform==='win32'
    ? ['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Microsoft/Edge/Application/msedge.exe']
    : process.platform==='darwin'
      ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']
      : ['/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser','/usr/bin/microsoft-edge'];
  return list.find(p=>{try{return fsSync.existsSync(p)}catch{return false}});
}
import fsSync from 'node:fs';

async function freePort(){
  return await new Promise((resolve,reject)=>{
    const s=net.createServer();
    s.on('error',reject);
    s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});
  });
}

async function waitJson(port){
  for(let i=0;i<50;i++){
    try{const r=await fetch('http://127.0.0.1:'+port+'/json');if(r.ok)return await r.json();}catch{}
    await sleep(150);
  }
  throw new Error('Chrome CDP 未启动');
}

async function main(){
  const chrome=chromePath();
  if(!chrome) throw new Error('未找到 Chrome 或 Edge');
  const port=await freePort();
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),'shaosong-mobile-'));
  const proc=spawn(chrome,['--headless=new','--disable-gpu','--no-sandbox','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
  let ws;
  try{
    const pages=await waitJson(port);
    const page=pages.find(p=>p.type==='page');
    if(!page) throw new Error('未找到浏览器页面');
    ws=new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
    let seq=0; const pending=new Map();
    ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(new Error(m.error.message)):p.resolve(m.result);}};
    const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
    const evalv=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result.value;
    const shot=async name=>{const r=await call('Page.captureScreenshot',{format:'png',fromSurface:true});const p=path.join(os.tmpdir(),name);await fs.writeFile(p,Buffer.from(r.data,'base64'));return p;};
    await call('Page.enable'); await call('Runtime.enable');
    const report=[];
    for(const v of views){
      await call('Emulation.setDeviceMetricsOverride',{width:v.width,height:v.height,deviceScaleFactor:1,mobile:true,screenWidth:v.width,screenHeight:v.height});
      await call('Page.navigate',{url:pathToFileURL(path.join(root,'index.html')).href});
      await sleep(2300);
      const tm=await evalv('(()=>{const f=document.querySelector(".title-frame").getBoundingClientRect(),a=document.querySelector(".title-actions").getBoundingClientRect();return {innerWidth,docW:document.documentElement.scrollWidth,frame:{x:f.x,w:f.width,right:f.right},actions:{x:a.x,w:a.width,right:a.right}}})()');
      const titleShot=await shot('shaosong-mobile-title-'+v.label+'.png');
      if(tm.docW>tm.innerWidth+1||tm.frame.x<-1||tm.frame.right>tm.innerWidth+1||tm.actions.right>tm.innerWidth+1) throw new Error('卷首横向溢出 '+v.label+' '+JSON.stringify(tm));
      await evalv("SS.settings.typeSpeed=0;document.querySelector('#btnNew').click();true");
      await sleep(1100);
      const gm=await evalv('(()=>{const q=s=>{const r=document.querySelector(s).getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};return {innerWidth,innerHeight,docW:document.documentElement.scrollWidth,topbar:q(".topbar"),stage:q(".stage"),scroll:q(".scroll"),choices:q(".choices"),status:q(".statusline"),bad:[...document.querySelectorAll("*")].filter(e=>e.scrollWidth>e.clientWidth+2&&["visible"].includes(getComputedStyle(e).overflowX)).map(e=>e.id||e.className||e.tagName).slice(0,12)}})()');
      const gameShot=await shot('shaosong-mobile-game-'+v.label+'.png');
      const minScroll=v.height<=500?90:60;
      if(gm.docW>gm.innerWidth+1||gm.topbar.right>gm.innerWidth+1||gm.stage.right>gm.innerWidth+1||gm.choices.bottom>gm.innerHeight+1||gm.scroll.h<minScroll||gm.bad.length) throw new Error('游戏页布局异常 '+v.label+' '+JSON.stringify(gm));
      await evalv("SS.goto('c3s03',true);true"); await sleep(200);
      const bm=await evalv('(()=>{const p=document.querySelector("#panelBox").getBoundingClientRect(),s=document.querySelector("#scrollArea");return {innerWidth,docW:document.documentElement.scrollWidth,panel:{left:p.left,right:p.right,w:p.width,h:p.height},cards:document.querySelectorAll("#panelBox .cmd-card").length,scrollClient:s.clientWidth,scrollWidth:s.scrollWidth}})()');
      const battleShot=await shot('shaosong-mobile-battle-'+v.label+'.png');
      if(bm.docW>bm.innerWidth+1||bm.panel.left<-1||bm.panel.right>bm.innerWidth+1||bm.scrollWidth>bm.scrollClient+1||bm.cards<8) throw new Error('战役面板布局异常 '+v.label+' '+JSON.stringify(bm));
      await evalv("document.querySelector('#btnSettings').click();true"); await sleep(150);
      const mm=await evalv('(()=>{const c=document.querySelector(".modal-card").getBoundingClientRect();return {innerWidth,innerHeight,left:c.left,right:c.right,top:c.top,bottom:c.bottom,height:c.height}})()');
      const modalShot=await shot('shaosong-mobile-settings-'+v.label+'.png');
      if(mm.left<-1||mm.right>mm.innerWidth+1||mm.bottom>mm.innerHeight+1) throw new Error('弹窗布局异常 '+v.label+' '+JSON.stringify(mm));
      report.push({view:v.label,title:tm,game:gm,battle:bm,modal:mm,screenshots:{title:titleShot,game:gameShot,battle:battleShot,modal:modalShot}});
    }
    console.log(JSON.stringify(report,null,2));
    try{await call('Browser.close');}catch{}
  }finally{
    try{ws&&ws.close();}catch{}
    try{proc.kill();}catch{}
    await sleep(250);
    try{await fs.rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:150});}catch{}
  }
}

main().catch(e=>{console.error(e.stack||e);process.exit(1);});
