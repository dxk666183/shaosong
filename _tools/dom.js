/* 极简 DOM 模拟器：仅用于剧情跑测 */
const VOID=new Set(['br','img','input','hr','meta','link','source']);
function mkEl(tag){
  const el={
    tagName:String(tag||'div').toUpperCase(), children:[], _attrs:{}, _cls:new Set(), dataset:{},
    style:{ setProperty:function(){}, }, textContent:'', _html:'', parentNode:null, onclick:null, disabled:false,
    classList:{ add:function(){ for(const c of arguments) el._cls.add(c); },
      remove:function(){ for(const c of arguments) el._cls.delete(c); },
      toggle:function(c,f){ if(f===undefined) f=!el._cls.has(c); if(f) el._cls.add(c); else el._cls.delete(c); return f; },
      contains:function(c){ return el._cls.has(c); } },
    appendChild:function(c){ c.parentNode=el; el.children.push(c); return c; },
    removeChild:function(c){ const i=el.children.indexOf(c); if(i>=0) el.children.splice(i,1); c.parentNode=null; return c; },
    remove:function(){ if(el.parentNode) el.parentNode.removeChild(el); },
    setAttribute:function(k,v){ el._attrs[k]=String(v);
      if(String(k)==='class') el._cls=new Set(String(v||'').split(/\s+/).filter(Boolean));
      if(String(k).indexOf('data-')===0){ const n=k.slice(5).replace(/-([a-z])/g,function(m,c){return c.toUpperCase();}); el.dataset[n]=String(v); } },
    getAttribute:function(k){ return el._attrs[k]!==undefined?el._attrs[k]:null; },
    addEventListener:function(t,f){ (el._ev=el._ev||{})[t]=(el._ev[t]||[]).concat([f]); },
    removeEventListener:function(){},
    dispatch:function(t,e){ const l=(el._ev||{})[t]||[]; l.forEach(function(f){ f(e||{}); }); },
    click:function(){ if(typeof el.onclick==='function') el.onclick({preventDefault:function(){}}); },
    querySelector:function(sel){ const r=el._q(sel); return r.length?r[0]:null; },
    querySelectorAll:function(sel){ return el._q(sel); },
    _q:function(sel){ const out=[]; (function walk(n){ n.children.forEach(function(c){ if(c.tagName&&matchSel(c,sel)) out.push(c); if(c.tagName) walk(c); }); })(el); return out; }
  };
  Object.defineProperty(el,'className',{
    get:function(){ return Array.from(el._cls).join(' '); },
    set:function(v){ el._cls=new Set(String(v||'').split(/\s+/).filter(Boolean)); }
  });
  Object.defineProperty(el,'innerHTML',{ get:function(){ return el._html; },
    set:function(v){ el._html=String(v); el.children=[]; parseHTML(el._html,el); } });
  Object.defineProperty(el,'firstChild',{ get:function(){ return el.children.length?el.children[0]:null; } });
  Object.defineProperty(el,'lastChild',{ get:function(){ return el.children.length?el.children[el.children.length-1]:null; } });
  Object.defineProperty(el,'scrollTop',{ get:function(){ return 0; }, set:function(v){} });
  Object.defineProperty(el,'scrollHeight',{ get:function(){ return 100; } });
  return el;
}
function matchSel(el,sel){
  sel=String(sel).trim();
  if(sel.indexOf(',')>=0) return sel.split(',').some(function(s){ return matchSel(el,s); });
  if(sel.charAt(0)==='#'){ return el._attrs.id===sel.slice(1); }
  const parts=[]; let rest=sel;
  const tagm=rest.match(/^([a-zA-Z][\w-]*)/);
  if(tagm){ parts.push({tag:tagm[1].toUpperCase()}); rest=rest.slice(tagm[0].length); }
  while(rest.length){
    if(rest.charAt(0)==='.'){ const c=rest.match(/^\.([\w-]+)/); if(!c) break; parts.push({cls:c[1]}); rest=rest.slice(c[0].length); }
    else if(rest.charAt(0)==='['){ const a=rest.match(/^\[([\w:-]+)(?:=["']?([^\]"']*)["']?)?\]/); if(!a) break;
      parts.push({attr:a[1],val:a[2]}); rest=rest.slice(a[0].length); }
    else break;
  }
  if(!parts.length) return false;
  return parts.every(function(p){
    if(p.tag) return el.tagName===p.tag;
    if(p.cls) return el._cls.has(p.cls);
    if(p.val!==undefined) return el._attrs[p.attr]===p.val;
    return Object.prototype.hasOwnProperty.call(el._attrs,p.attr);
  });
}
function parseAttrs(str,el){
  const re=/([:\w-]+)\s*=\s*"([^"]*)"/g; let m;
  while((m=re.exec(str))) el.setAttribute(m[1],m[2]);
  if(/(^|\s)disabled(\s|$|\/)/.test(str)) el.disabled=true;
}
function parseHTML(html,parent){
  const re=/<(\/?)([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let last=0,m; const stack=[parent];
  const addText=function(node,txt){ if(!txt.trim()) return; const t=mkEl('#text'); t.textContent=txt; t.tagName='#TEXT'; node.appendChild(t); };
  while((m=re.exec(html))){
    addText(stack[stack.length-1], html.slice(last,m.index)); last=re.lastIndex;
    const closing=m[1]==='/', tag=m[2].toLowerCase(), attrs=m[3]||'';
    if(tag==='script'||tag==='style'){ if(!closing){ const end=html.indexOf('</'+tag+'>',last); if(end>0){ last=end+9+tag.length-tag.length; re.lastIndex=end+('</'+tag+'>').length; } } continue; }
    if(closing){ for(let i=stack.length-1;i>0;i--){ if(stack[i].tagName===tag.toUpperCase()){ stack.length=i; break; } } }
    else { const el=mkEl(tag); parseAttrs(attrs,el); stack[stack.length-1].appendChild(el);
      if(!VOID.has(tag) && !/\/\s*$/.test(attrs)) stack.push(el); }
  }
  addText(stack[stack.length-1], html.slice(last));
}
function buildDocument(htmlFile){
  const fs=require('fs');
  const html=fs.readFileSync(htmlFile,'utf8');
  const bodyEl=mkEl('body'), docEl=mkEl('html'); docEl.appendChild(bodyEl);
  const bm=html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  parseHTML(bm?bm[1]:'',bodyEl);
  const doc={ documentElement:docEl, body:bodyEl, createElement:function(t){ return mkEl(t); },
    querySelector:function(s){ const r=docEl._q(s); return r.length?r[0]:null; },
    querySelectorAll:function(s){ return docEl._q(s); },
    addEventListener:function(t,f){ (doc._ev=doc._ev||{})[t]=(doc._ev[t]||[]).concat([f]); },
    removeEventListener:function(){} };
  return doc;
}
module.exports={ mkEl:mkEl, buildDocument:buildDocument, matchSel:matchSel };
