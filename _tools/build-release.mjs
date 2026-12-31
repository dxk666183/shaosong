/* 生成可分享的单文件 HTML 与可部署静态网站 ZIP。 */
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const outDir=path.join(root,'release');

const crcTable=(()=>{
  const table=new Uint32Array(256);
  for(let n=0;n<256;n++){
    let c=n;
    for(let k=0;k<8;k++) c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1);
    table[n]=c>>>0;
  }
  return table;
})();
function crc32(buf){
  let c=0xffffffff;
  for(const b of buf) c=crcTable[(c^b)&0xff]^(c>>>8);
  return (c^0xffffffff)>>>0;
}
function u16(n){const b=Buffer.alloc(2);b.writeUInt16LE(n&0xffff,0);return b;}
function u32(n){const b=Buffer.alloc(4);b.writeUInt32LE(n>>>0,0);return b;}

function makeZip(entries){
  const locals=[],centrals=[];let offset=0;
  const dosTime=0,dosDate=((2026-1980)<<9)|(1<<5)|1;
  for(const e of entries){
    const name=Buffer.from(e.name,'utf8');
    const data=e.data;
    const comp=zlib.deflateRawSync(data,{level:9});
    const crc=crc32(data);
    const local=Buffer.concat([
      u32(0x04034b50),u16(20),u16(0x0800),u16(8),u16(dosTime),u16(dosDate),
      u32(crc),u32(comp.length),u32(data.length),u16(name.length),u16(0),name,comp
    ]);
    locals.push(local);
    centrals.push(Buffer.concat([
      u32(0x02014b50),u16(20),u16(20),u16(0x0800),u16(8),u16(dosTime),u16(dosDate),
      u32(crc),u32(comp.length),u32(data.length),u16(name.length),u16(0),u16(0),
      u16(0),u16(0),u32(0),u32(offset),name
    ]));
    offset+=local.length;
  }
  const cd=Buffer.concat(centrals);
  const eocd=Buffer.concat([
    u32(0x06054b50),u16(0),u16(0),u16(entries.length),u16(entries.length),
    u32(cd.length),u32(offset),u16(0)
  ]);
  return Buffer.concat([...locals,cd,eocd]);
}

function hash(buf){return crypto.createHash('sha256').update(buf).digest('hex');}

async function main(){
  await fs.mkdir(outDir,{recursive:true});
  const index=await fs.readFile(path.join(root,'index.html'),'utf8');
  const css=await fs.readFile(path.join(root,'css','style.css'),'utf8');
  let html=index.replace(/<link rel="stylesheet" href="css\/style\.css"\s*\/?>/,
    '<style>\n'+css+'\n</style>');
  const matches=[...html.matchAll(/<script src="([^"]+)"><\/script>/g)];
  for(const m of matches){
    const rel=m[1];
    const src=await fs.readFile(path.join(root,rel),'utf8');
    const safe=src.replace(/<\/script/gi,'<\\/script');
    html=html.replace(m[0],'<script data-source="'+rel+'">\n'+safe+'\n</script>');
  }
  if(/<script src=|<link rel="stylesheet"/.test(html)) throw new Error('单文件包仍有外部本地引用');
  const singlePath=path.join(outDir,'shaosong.html');
  await fs.writeFile(singlePath,html,'utf8');

  const files=['index.html','css/style.css'];
  const jsFiles=(await fs.readdir(path.join(root,'js'))).filter(f=>f.endsWith('.js')).sort();
  const dataFiles=(await fs.readdir(path.join(root,'js','data'))).filter(f=>f.endsWith('.js'))
    .sort((a,b)=>{
      if(a==='core.js') return -1; if(b==='core.js') return 1;
      return Number((a.match(/\d+/)||[0])[0])-Number((b.match(/\d+/)||[0])[0]);
    });
  for(const f of jsFiles) files.push('js/'+f);
  for(const f of dataFiles) files.push('js/data/'+f);
  const entries=[];
  for(const name of files){
    entries.push({name,data:await fs.readFile(path.join(root,name))});
  }
  const zip=makeZip(entries);
  const zipPath=path.join(outDir,'shaosong-web.zip');
  await fs.writeFile(zipPath,zip);

  const guide=[
    '《绍宋 · 朕的建炎》分享包',
    '',
    '一、shaosong.html',
    '   单文件完整版。把文件发给对方，在电脑上双击并用 Chrome / Edge 打开即可。',
    '   在手机上可先保存文件，再选择用 Chrome、Edge 或其他浏览器打开。',
    '',
    '二、shaosong-web.zip',
    '   可部署静态网站包。解压后入口是根目录 index.html；',
    '   也可直接把这个目录上传到 itch.io、GitHub Pages、Cloudflare Pages 等静态托管平台。',
    '   在电脑上解压后双击 index.html，也能直接离线运行。',
    '',
    '说明',
    '   - 游戏没有服务器依赖，存档保存在打开它的浏览器本地。',
    '   - 分享包不包含开发者的存档、测试工具和临时文件。',
    '   - 单文件版与网页版是同一份内容，后续改动后需重新生成分享包。',
    ''
  ].join('\n');
  await fs.writeFile(path.join(outDir,'使用说明.txt'),guide,'utf8');

  const rows=[
    ['shaosong.html',(await fs.readFile(singlePath)).length,hash(await fs.readFile(singlePath))],
    ['shaosong-web.zip',zip.length,hash(zip)]
  ];
  for(const [name,size,h] of rows) console.log(name+'  '+size+' bytes  sha256='+h);
  console.log('发布文件已生成：'+outDir);
}

main().catch(e=>{console.error(e.stack||e);process.exit(1);});
