import {codes,color,ink,stats,number,compareCodes,colorFamilies,colorFamily,validate,project,reducePalette,flood,convert,simplifyOutline,outlineColorCounts,canvasPreview,fusedPreview,drawChartGrid,mirrorColumn,sheet,roundEyesV1,palette} from './engine.js?v=5';
import {samples} from './art.js?v=3';
import {chartProject} from './chart.js?v=5';
import {petV1,petProject} from './skill/bead-pattern/scripts/pet.mjs?v=3';
const $=id=>document.getElementById(id), all=s=>Array.from(document.querySelectorAll(s));
const paths={
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2 M12 17h.01',
 settings:'M10 2h4l.7 2.5 2.1 1.2 2.5-.6 2 3.6-1.7 1.9v2.8l1.7 1.9-2 3.6-2.5-.6-2.1 1.2L14 22h-4l-.7-2.5-2.1-1.2-2.5.6-2-3.6 1.7-1.9v-2.8L2.7 8.7l2-3.6 2.5.6 2.1-1.2Z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
 import:'M3 15v4q0 2 2 2h14q2 0 2-2v-4M12 16V3m-5 5 5-5 5 5',download:'M3 15v4q0 2 2 2h14q2 0 2-2v-4M12 3v13m-5-5 5 5 5-5',
 plus:'M12 4v16M4 12h16',minus:'M4 12h16',x:'M6 6l12 12M6 18 18 6',
 spark:'M10 4Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 4ZM18 2v6m-3-3h6M20 16v4m-2-2h4',
 search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
 sort:'M4 6h10M4 11h7M4 16h4M18 5v15m-4-4 4 4 4-4',
 grid:'M4 3h5q1 0 1 1v5q0 1-1 1H4q-1 0-1-1V4q0-1 1-1ZM15 3h5q1 0 1 1v5q0 1-1 1h-5q-1 0-1-1V4q0-1 1-1ZM4 14h5q1 0 1 1v5q0 1-1 1H4q-1 0-1-1v-5q0-1 1-1ZM15 14h5q1 0 1 1v5q0 1-1 1h-5q-1 0-1-1v-5q0-1 1-1Z',
 list:'M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1',
 more:'M5 12h.1m6.9 0h.1m6.9 0h.1',back:'M14 5l-7 7 7 7',
 undo:'M4 10h11a6 6 0 0 1 0 12M4 10l6-6m-6 6 6 6',redo:'M20 10H9a6 6 0 0 0 0 12M20 10l-6-6m6 6-6 6',
 image:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 17l5-5 5 5 3-3 5 5M17 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
 eye:'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 check:'M5 12l4 4L19 6',
 pen:'M3 21l1-5L17 3q2-2 4 0t0 4L8 20ZM14 6l4 4',
 eraser:'M3 15q-1-1 0-2L13 3q1-1 2 0l6 6q1 1 0 2L11 21H9ZM7 9l8 8m-6 4h12',
 fill:'M3 11l8-8 9 9-8 8q-1 1-2 0l-7-7q-1-1 0-2ZM4 2l8 8M3 12h16M20 16q-4 6 0 6t0-6',
 pick:'M14 6l3-3a3 3 0 0 1 4 4l-3 3m-7-5 8 8m-6-6L4 16l-1 5 5-1 9-9',
 move:'M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4',
 lock:'M7 10V7a5 5 0 1 1 10 0v3M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM12 14v3',
 copy:'M9 9h12v12H9ZM15 5V3H3v12h2',
 trash:'M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M10 10v7m4-7v7'
};
const icon=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name==='more'?3.4:1.8}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
all('[data-icon]').forEach(e=>{e.insertAdjacentHTML('afterbegin',icon(e.dataset.icon));if(e.title)e.setAttribute('aria-label',e.title)});
const esc=s=>String(s).replace(/[&<>"']/g,x=>'&#'+x.charCodeAt(0)+';');
const dialog=$('dialog'),pop=$('pop');
let toastId;
function toast(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(toastId);toastId=setTimeout(()=>$('toast').hidden=true,3200)}
const fail=s=>{if(dialog.open)$('err').textContent=s;else toast(s)};
function modal(title,body,ok,submit,wide=false){
 pop.hidden=true;
 dialog.className=wide?'wide':'';
 dialog.innerHTML=`<form id="form"><button type="button" aria-label="关闭" class="close" id="close">${icon('x')}</button><h2 id="dialogTitle">${title}</h2>${body}<div id="err" class="err" role="alert"></div>${ok?`<div class="foot"><button type="button" id="cancel">取消</button><button id="ok" class="primary">${ok}</button></div>`:''}</form>`;
 $('close').onclick=()=>dialog.close();if(ok)$('cancel').onclick=$('close').onclick;
 $('form').onsubmit=async e=>{e.preventDefault();$('err').textContent='';const form=e.target;
  try{if(submit&&await submit()!==false&&form===$('form'))dialog.close()}catch(e){fail(e.message)}
 };
 if(!dialog.open)dialog.showModal();
}
dialog.onclick=e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}};
function menu(btn,items){
 pop.replaceChildren();
 for(const [label,ic,fn] of items){
  const b=document.createElement('button');b.innerHTML=icon(ic)+label;if(ic==='trash')b.className='danger';
  b.onclick=()=>{pop.hidden=true;fn()};pop.append(b)
 }
 const r=btn.getBoundingClientRect();pop.hidden=false;
 pop.style.left=Math.min(innerWidth-pop.offsetWidth-10,Math.max(8,r.right-pop.offsetWidth))+'px';
 pop.style.top=(r.bottom+pop.offsetHeight+12<innerHeight?r.bottom+4:r.top-pop.offsetHeight-4)+'px';
}
document.addEventListener('pointerdown',e=>{if(!pop.contains(e.target))pop.hidden=true});
window.addEventListener('scroll',()=>pop.hidden=true,true);
function download(blob,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name.replace(/[\\/:*?"<>|]/g,'_');a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
async function downloadPNG(canvas,name){
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
 if(!blob)throw Error('请关闭其他页面释放内存后重试');
 download(blob,name);
}
function saveFile(p){download(new Blob([JSON.stringify(validate(p))],{type:'application/json'}),p.name+'.bds')}
const db=await new Promise(resolve=>{
 try{const req=indexedDB.open('bead-studio',1);req.onupgradeneeded=()=>req.result.createObjectStore('projects',{keyPath:'id'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>resolve(null)}catch{resolve(null)}
});
function record(op,arg,update){return new Promise((resolve,reject)=>{
 if(!db)return reject(Error('当前浏览器无法保存，请导出 .bds'));
 const tx=db.transaction('projects',op==='getAll'&&!update?'readonly':'readwrite');
 const store=tx.objectStore('projects'),request=store[op](arg);
 let result;
 request.onsuccess=()=>{result=update?update(request.result,store):request.result};
 tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(Error('自动保存失败，请导出 .bds'));
})}
const library=new Map(),tints=['#efedfb','#fff1dc','#e6f3ff','#ffecef','#eaf7ee'];
let current,sortName=false,gen=0;
const makeId=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
const sampleMarker={id:'init',sampleVersion:2};
const hasCurrentSamples=rows=>rows.some(r=>r.id===sampleMarker.id&&r.sampleVersion===sampleMarker.sampleVersion);
const oldSampleTimes=new Map([['sample0',4],['sample1',3],['sample2',2],['sample3',1]]);
let rows=await record('getAll').catch(e=>{toast(e.message);return []});
if(!hasCurrentSamples(rows)){
 try{
  const defaults=(await samples()).map((p,i)=>({...validate(p),id:'sample-v2-'+i,tint:i,time:2-i}));
  const upgrade=(stored,store)=>{
   if(hasCurrentSamples(stored))return stored;
   const retained=stored.filter(r=>{
    if(r.id===sampleMarker.id)return false;
    if(!oldSampleTimes.has(r.id)||r.time!==oldSampleTimes.get(r.id))return true;
    store?.delete(r.id);
    return false;
   });
   const additions=[...defaults,sampleMarker];
   for(const r of additions)store?.put(r);
   return [...retained,...additions];
  };
  rows=db?await record('getAll',undefined,upgrade).catch(e=>{toast(e.message);return upgrade(rows)}):upgrade(rows);
 }catch{
  toast('默认工程加载失败，请刷新页面重试');
 }
}
for(const r of rows)if(r.id!==sampleMarker.id)library.set(r.id,r);
function persist(r){
 r.time=Date.now();library.set(r.id,r);
 const revision=++gen;$('saved').textContent='保存中';
 record('put',r).then(()=>{if(revision===gen)$('saved').textContent='已保存'}).catch(e=>{$('saved').textContent='未保存';toast(e.message)});
}
function rename(r){
 modal('重命名工程',nameField(r.name),'保存',()=>{r.name=readName();persist(r);if(current)$('title').textContent=r.name;else render()});$('name').select();
}
function render(){
 const list=$('projects');list.replaceChildren();
 const entries=[...library.values()].filter(p=>p.name.toLowerCase().includes($('query').value.trim().toLowerCase())).sort((a,b)=>sortName?a.name.localeCompare(b.name,'zh'):b.time-a.time);
 for(const r of entries){
  const el=document.createElement('article');el.className='card';el.tabIndex=0;
  el.innerHTML=`<div class="thumb" style="background:${tints[r.tint]}"><canvas></canvas></div><div class="info"><div><strong>${esc(r.name)}</strong><small>${r.width} × ${r.height}　·　${stats(r).length} 色　·　${number(r.cells.filter(Boolean).length)} 颗</small></div><button class="more" aria-label="工程选项">${icon('more')}</button></div>`;
  canvasPreview(el.querySelector('canvas'),r);
  el.onclick=()=>edit(r);el.onkeydown=e=>{if(e.key==='Enter'&&e.target===el)edit(r)};
  el.querySelector('button').onclick=e=>{e.stopPropagation();menu(e.currentTarget,[
   ['重命名','pen',()=>rename(r)],['创建副本','copy',()=>{create({...validate(r),name:r.name.slice(0,44)+' 副本'})}],['导出工程','download',()=>saveFile(r)],
   ['删除工程','trash',()=>{modal('删除工程？','<p>将从本机移除「'+esc(r.name)+'」，删除后无法撤销。</p>','删除',async()=>{if(db)await record('delete',r.id);library.delete(r.id);render()});$('ok').classList.add('danger')}]
  ])};
  list.append(el)
 }
 if(!entries.length)list.innerHTML='<div class="empty">'+(library.size?'没有匹配的工程':'还没有工程，可从图片或空白画布开始')+'</div>';
}
function create(p){const r={...validate(p),id:makeId(),tint:library.size%5};persist(r);$('query').value='';edit(r)}
$('query').oninput=render;$('order').onclick=()=>{sortName=!sortName;$('order').querySelector('span').textContent=sortName?'工程名称':'最近编辑';render()};
for(const mode of ['grid','list'])$(mode).onclick=()=>{$('projects').className=mode;for(const m of ['grid','list'])$(m).classList.toggle('on',mode===m)};
$('import').onclick=()=>$('bds').click();
async function importFile(f){if(!f)return;try{if(f.size>2000000)throw Error('工程文件过大');create(validate(JSON.parse(await f.text())));toast('工程已导入')}catch(e){toast(e instanceof SyntaxError?'无法读取，请选择有效的 .bds 工程':e.message)}}
$('bds').onchange=e=>{importFile(e.target.files[0]);e.target.value=''};
const nameField=value=>`<label>工程名称<input class="field" maxlength="48" id="name" required value="${esc(value)}"></label>`;
const readName=()=>{const n=$('name').value.trim();if(!n)throw Error('请输入工程名称');return n};
const palField='<label>色卡<select id="palette"><option value="221">MARD 221</option><option value="291">MARD 291</option></select></label>';
const numField=(id,v,max=256)=>`<input type="number" class="field" id="${id}" min="1" max="${max}" value="${v}" required>`;
$('new').onclick=()=>{
 modal('新建画布',`<div class="form">${nameField('未命名工程')}<div class="cols"><label>宽度（列）${numField('width',64)}</label><label>高度（行）${numField('height',64)}</label></div>${palField}</div>`,'开始绘制',()=>create(project(readName(),+$('width').value,+$('height').value,+$('palette').value)));
 $('name').select()
};
render();

const config=document.body.hasAttribute('data-local-server')
 ? await fetch('/api/config').then(res=>res.ok?res.json():null).catch(()=>null)
 : null;
$('settings').hidden=!config;
let settings={base:'',model:'',...config,key:''};
const aiFields=()=>`<label>接口地址<input id="base" class="field" type="url" value="${esc(settings.base)}" required></label><label>图像模型<input class="field" id="model" value="${esc(settings.model)}" required></label><label>API 密钥<input type="password" autocomplete="off" class="field" id="key" placeholder="${config?.enabled?'已配置服务端密钥':'仅本次打开有效'}"></label><small>兼容 /images/edits，需返回 b64_json。仅在点击 AI 重绘时向所选服务发送图片，可能产生费用。</small>`;
function readSettings(){
 settings={base:$('base').value.trim().replace(/\/+$/,''),key:$('key').value.trim(),model:$('model').value.trim()};
}
$('settings').onclick=()=>{modal('AI 设置','<div class="form">'+aiFields()+'</div>','保存',()=>{readSettings();toast('设置已应用，本页刷新后重置')});$('key').value=settings.key};
$('help').onclick=()=>modal('使用帮助',`<p><b>工程库</b><br>工程自动保存在当前浏览器，清理站点数据前请先导出 .bds。切换设备后，用「导入工程」继续编辑。</p><p><b>编辑图纸</b><br>B 画笔 · E 橡皮 · F 填充 · I 吸管 · V 移动。滚轮或双指缩放，空格拖动，右键擦除。点击右下角的缩放比例复位。</p><p>右上角的「显示设置」可调整辅助线间隔、显示色号或只看轮廓。在「已用颜色」中点击眼睛可单独显示该色，点击勾号可标记绘制完成，点击 ··· 可整图替换或删除。Ctrl + Z 撤销，Ctrl + Y 重做。手机点击左下角色块打开色卡。</p><p><b>图片转图纸</b><br>本地转换不上传图片。${config?'使用 AI 简化重绘前，请配置图片接口。':'AI 重绘需使用本机服务版。'}独立的 Codex Skill 位于源码的 skill/bead-pattern 目录。</p><p>色卡源自 HansBug / pindou-color-data，屏幕颜色仅供参考。</p>`);
const options=(id,values,v,max)=>`<div class="option" id="${id}">${[...values,'自定义'].map(x=>`<button type="button" class="${x===v?'on':''}">${x}</button>`).join('')}</div><input class="field custom" id="${id}Value" type="number" min="1" max="${max}" value="${v}" required disabled hidden>`;
let conversion;
function petRaster(img){
 const cv=document.createElement('canvas'),scale=Math.min(1,1536/Math.max(img.width,img.height));
 cv.width=Math.max(1,Math.round(img.width*scale));cv.height=Math.max(1,Math.round(img.height*scale));
 const ctx=cv.getContext('2d',{willReadFrequently:true});
 ctx.imageSmoothingQuality='high';
 ctx.drawImage(img,0,0,cv.width,cv.height);
 return ctx.getImageData(0,0,cv.width,cv.height);
}
function fromImage(file){
 let orig,redrawn,basePreview,preview,ai=false,seq=0,controller,preset=null,petResult;
 let correction=petV1.correction;
 const levels={off:'不矫正',light:'轻微',medium:'中等',strong:'强烈'};
 const rasters=new WeakMap();
 let hasEyes=false;
 modal('图片转图纸',`<div class="settingsPane"><div class="drop" id="drop" tabindex="0">${icon('image')}<b>选择或拖入图片</b><small>PNG、JPG、WebP</small></div>
 <div class="form"><div class="tabs"><button type="button" id="local">本地转换</button><button type="button" id="ai">${icon('spark')}AI 重绘</button></div>
 <label>最大画布（长边格数）${options('limit',[48,64,80,96],64,256)}</label>
 <label>颜色上限${options('max',[20,24,28,32],24,221)}</label>
 ${palField}<div class="row" style="gap:8px 18px;flex-wrap:wrap">
 <label class="check"><input type="checkbox" id="remove">去除边缘背景</label>
 <div class="row outlineChoice">
 <label class="check"><input type="checkbox" id="simplifyOutline" aria-controls="outlineMode">简化轮廓</label>
 <select id="outlineMode" aria-label="简化轮廓模式" hidden>
 <option value="low">低容差</option><option value="medium">中容差</option><option value="high">高容差</option>
 <option value="most" selected>最多色号</option><option value="black">黑边</option><option value="white">白边</option>
 </select></div>
 </div>
 <div class="presetButtons" role="group" aria-label="转换风格">
 <button type="button" class="border" id="roundPreset" aria-describedby="roundFeedback" title="MARD 221 · 64 格 · 最多 24 色">应用二次元</button>
 <button type="button" class="border" id="petPreset" aria-describedby="roundFeedback" title="MARD 221 · 64 格 · 最多 24 色">应用萌宠</button></div>
 <div id="petCorrection" hidden>
 <div class="row petOptions">
 <label class="check" id="petHeadOption"><input type="checkbox" id="petHeadOnly">只绘制头部</label>
 <label class="check"><input type="checkbox" id="petChibi">Q版</label></div>
 <strong id="petCorrectionLabel">暗色与偏色矫正</strong>
 <div class="option" role="group" aria-labelledby="petCorrectionLabel">${Object.entries(levels).map(([value,label])=>
  `<button type="button" data-level="${value}" aria-pressed="${value===correction}">${label}</button>`).join('')}</div></div>
 <small id="roundFeedback" role="status"></small>
 <label class="check" id="chibiOption" hidden><input type="checkbox" id="chibi">Q 版比例</label>
 <label class="check" id="eyeOption" hidden><input type="checkbox" id="eyeLights" checked>萌系眼睛高光</label></div></div>
 <div id="aiOptions" hidden><p>点击「AI 重绘」将图片发送至所选服务，可能产生费用。重绘后可在本地继续调整尺寸和用色。</p><details id="details"><summary>模型与密钥</summary><div class="form">${aiFields()}</div></details><button class="border" type="button" id="run">${icon('spark')}AI 重绘</button></div>`,
 '进入编辑器',()=>{if(!preview)throw Error('请先选择图片');create(preview)},true);
 const form=$('form'),drop=$('drop');if(!config)$('ai').parentElement.hidden=true;$('key').value=settings.key;
 const outlineMode=$('outlineMode');
 const tolerances=[...outlineMode.options].filter(o=>['low','medium','high'].includes(o.value))
  .map(option=>({option,label:option.textContent}));
 let outlineCounts;
 dialog.onclose=()=>{controller?.abort();conversion=null;dialog.onclose=null};
 const val=id=>+$(id+'Value').value;
 function showPresetState(){
  const p=roundEyesV1;
  const active=preset===p&&!ai&&$('remove').checked&&val('limit')===p.size&&val('max')===p.colors&&
   +$('palette').value===p.palette&&$('chibi').checked&&$('eyeLights').checked;
  const button=$('roundPreset'),feedback=$('roundFeedback');
  button.classList.toggle('applied',active);
  button.textContent=active?'✓ 已应用二次元':'应用二次元';
  const pet=preset===petV1;
  $('petPreset').classList.toggle('applied',pet);
  $('petPreset').setAttribute('aria-pressed',String(pet));
  $('petPreset').textContent=pet?'✓ 已应用萌宠':'应用萌宠';
  if(pet){
   if(!orig)feedback.textContent='请选择宠物照片。';
   else if(!petResult?.project)feedback.textContent='';
   else if($('petHeadOnly').checked&&!petResult.cropped&&!(ai&&redrawn))feedback.textContent='未能可靠定位头部，已保留原构图。';
   else if($('petChibi').checked&&!petResult.roundEyes)feedback.textContent=petResult.eyes?'眼部格数不足，已保留原眼形。':'未识别到双眼，已简化色块并保留原有五官。';
   else if($('remove').checked&&!petResult.isolated)feedback.textContent='背景较复杂，部分背景可能保留。';
   else feedback.textContent=correction!=='off'&&!petResult.adjusted?'未检测到明显暗色或偏色，已保留原色。':'';
   return;
  }
  if(orig&&$('chibi').checked&&!hasEyes&&preview&&!ai)feedback.textContent=preview.cells.some(Boolean)?
   '未识别到双眼，已按主体轮廓调整 Q 版比例，保留原有五官。':'未找到主体，请尝试关闭去除边缘背景。';
  else if(!active)feedback.textContent='';
  else if(!orig)feedback.textContent='请选择图片，加载后将自动应用二次元预设。';
  else if($('eyeOption').hidden)feedback.textContent='已调整 Q 版比例，当前配色不足以添加眼睛高光。';
  else feedback.textContent='已应用 Q 版比例和眼睛高光。';
 }
 function update(){
  if(!form.isConnected)return;
  basePreview=preview=null;
  outlineCounts=null;
  for(const {option,label} of tolerances)option.textContent=label;
  $('local').classList.toggle('on',!ai);$('ai').classList.toggle('on',ai);$('aiOptions').hidden=!ai;
  $('roundPreset').hidden=ai;
  $('petPreset').disabled=!!controller;
  $('petCorrection').hidden=preset!==petV1;
  $('petHeadOnly').disabled=!!controller;
  const anime=preset===roundEyesV1&&!ai;
  $('chibiOption').hidden=!anime;
  for(const id of ['base','model','key'])$(id).disabled=!ai;
  $('maxValue').max=$('palette').value;
  $('run').disabled=!orig||!!controller;
  $('ok').disabled=true;$('err').textContent='';
  if(!orig){showPresetState();return}
  const img=ai&&redrawn?redrawn:orig;
  if(!['limitValue','maxValue'].every(id=>$(id).checkValidity())){showPresetState();fail('请输入有效范围内的整数，长边 1–256，色数 1–'+$('palette').value);return}
  $('eyeOption').hidden=true;
  const name=file.name.replace(/\.[^.]+$/,'').slice(0,48)||'新工程';
  if(preset===petV1){
   if(!rasters.has(img))rasters.set(img,petRaster(img));
   const raster=rasters.get(img);
   petResult=petProject(raster.data,raster.width,raster.height,palette,{
    name,width:val('limit'),height:val('limit'),colors:val('max'),palette:+$('palette').value,removeBackground:$('remove').checked,
    correction,chibi:$('petChibi').checked,headOnly:$('petHeadOnly').checked&&!(ai&&redrawn)
   });
   basePreview=petResult.project;
   if(!basePreview){
    drop.textContent='点击更换图片';showPresetState();fail(petResult.error);return;
   }
  }else basePreview=convert(img,name,val('limit'),val('max'),+$('palette').value,$('remove').checked,()=>{
   $('eyeOption').hidden=false;
   return $('eyeLights').checked;
  },(_,detected)=>{
   hasEyes=detected;
   return anime&&$('chibi').checked;
  },anime);
  renderPreview();
  showPresetState();
  $('ok').disabled=!!controller||ai&&!redrawn;
 }
 function renderPreview(){
  const simplify=$('simplifyOutline').checked;
  outlineMode.hidden=!simplify;
  if(!basePreview)return;
  if(simplify&&!outlineCounts){
   outlineCounts=outlineColorCounts(basePreview);
   for(const {option,label} of tolerances)option.textContent=label+'（'+outlineCounts[option.value]+' 色）';
  }
  preview=simplify?simplifyOutline(basePreview,outlineMode.value):basePreview;
  drop.innerHTML='<canvas></canvas><b></b><small>点击更换图片</small>';
  canvasPreview(drop.querySelector('canvas'),preview);
  const count=stats(preview).length;
  drop.querySelector('b').textContent=(ai?(redrawn?'重绘结果 · ':'本地预览 · '):'')+preview.width+' × '+preview.height+'　'+count+' 色'+(count>val('max')?'（含边框色）':'');
 }
 async function load(f){
  if(!f)return;
  const ticket=++seq;
  controller?.abort();
  try{
   // Use the file's RGB values for bead matching, as in the portable converter.
   const image=await createImageBitmap(f,{colorSpaceConversion:'none'});
   if(ticket!==seq||!form.isConnected){image.close();return}
   file=f;orig?.close();orig=image;redrawn=null;update()
  }catch{fail('无法识别图片，请重新选择')}
 }
 conversion=load;
 $('run').onclick=async()=>{
  readSettings();
  if(!settings.key&&!(config.enabled&&settings.base===config.base)){$('details').open=true;fail('请填写 API 密钥');return}
  if(!form.checkValidity()){$('details').open=true;form.reportValidity();return}
  const ticket=seq;
  controller=new AbortController();$('run').textContent='正在重绘…';update();
  let error;
  try{
   const cv=document.createElement('canvas'),r=Math.min(1,1536/Math.max(orig.width,orig.height));cv.width=Math.max(1,Math.round(orig.width*r));cv.height=Math.max(1,Math.round(orig.height*r));cv.getContext('2d').drawImage(orig,0,0,cv.width,cv.height);
   const res=await fetch('/api/redraw',{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({...settings,style:preset?.id,headOnly:preset===petV1&&$('petHeadOnly').checked,image:cv.toDataURL(),limit:val('limit'),colors:val('max')})});
   const data=await res.json();if(!res.ok)throw Error(data.error);
   const pic=await createImageBitmap(await (await fetch(data.image)).blob());
   if(form.isConnected&&ticket===seq){redrawn=pic;$('remove').checked=true}
  }catch(e){if(e.name!=='AbortError')error=e.message}
  finally{controller=null;if(form.isConnected){$('run').textContent='AI 重绘';update();if(error)fail(error)}}
 };
 $('ai').onclick=()=>{ai=true;$('details').open=!settings.key&&!config.enabled;update()};
 $('local').onclick=()=>{ai=false;controller?.abort();update()};
 function selectSizeOrLimit(id,value){
  const input=$(id+'Value');
  for(const btn of $(id).children)btn.classList.toggle('on',btn.textContent===value);
  input.hidden=input.disabled=value!=='自定义';
  if(input.hidden)input.value=value;else input.select();
 }
 for(const id of ['limit','max']){
  for(const b of $(id).children)b.onclick=()=>{selectSizeOrLimit(id,b.textContent);update()};
  $(id+'Value').oninput=update;
 }
 function applyPreset(p){
  if(preset!==p){redrawn?.close();redrawn=null;$('petHeadOnly').checked=false;$('petChibi').checked=false}
  preset=p;
  if(!p){update();return}
  selectSizeOrLimit('limit',String(p.size));
  selectSizeOrLimit('max',String(p.colors));
  $('palette').value=p.palette;
  $('remove').checked=p.removeBackground;
  $('chibi').checked=p.chibi;
  $('eyeLights').checked=p.eyeLights;
  update();
 }
 $('roundPreset').onclick=()=>applyPreset(roundEyesV1);
 $('petPreset').onclick=()=>applyPreset(preset===petV1?null:petV1);
 const levelButtons=$('petCorrection').querySelectorAll('button');
 for(const button of levelButtons)button.onclick=()=>{
  correction=button.dataset.level;
  for(const b of levelButtons)b.setAttribute('aria-pressed',String(b===button));
  update();
 };
 $('petHeadOnly').onchange=()=>{redrawn?.close();redrawn=null;update()};
 $('petChibi').onchange=update;
 $('simplifyOutline').onchange=$('outlineMode').onchange=renderPreview;
 $('palette').onchange=$('remove').onchange=$('eyeLights').onchange=$('chibi').onchange=update;
 drop.onclick=()=>$('upload').click();drop.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();drop.click()}};
 update();if(file)load(file)
}
$('from').onclick=()=>fromImage();
$('readChart').onclick=()=>{
 let result,sequence=0;
 modal('图纸图片转工程',`<button type="button" class="drop chartDrop" id="chartDrop">${icon('grid')}选择、粘贴或拖入图纸截图</button><div class="form" id="chartDetails" hidden>${nameField('图纸工程')}</div>`,
  '进入编辑器',()=>{if(result)create({...result.project,name:readName()})});
 const form=$('form'),drop=$('chartDrop');
 $('ok').disabled=true;
 function active(ticket){return dialog.open&&form.isConnected&&ticket===sequence}
 async function load(file){
  if(!file)return;
  const ticket=++sequence;
  result=null;$('ok').disabled=true;$('err').textContent='';$('chartDetails').hidden=true;
  drop.textContent='正在识别图纸…';
  let image;
  try{
   image=await createImageBitmap(file,{colorSpaceConversion:'none'});
   if(!active(ticket))return;
   const name=file.name.replace(/\.[^.]+$/,'').slice(0,48)||'图纸工程';
   result=chartProject(image,name);
   const p=result.project,tally=stats(p),total=tally.reduce((sum,[,count])=>sum+count,0);
   drop.innerHTML='<canvas aria-hidden="true"></canvas><b></b><small>点击更换图纸</small>';
   canvasPreview(drop.querySelector('canvas'),p);
   drop.querySelector('b').textContent=`${p.width} × ${p.height} 格 · ${tally.length} 色 · ${number(total)} 颗`;
   $('chartDetails').hidden=false;$('name').value=p.name;$('ok').disabled=false;
   if(result.uncertain)$('err').textContent=`有 ${result.uncertain} 格色号较难辨认，进入编辑器后可对照原图检查。`;
  }catch(e){
   if(active(ticket)){
    drop.textContent='重新选择图纸';
    fail(image?e.message:'无法读取图片，请选择 PNG、JPG 或 WebP 文件。');
   }
  }finally{image?.close()}
 }
 conversion=load;
 dialog.addEventListener('close',()=>{if(conversion===load)conversion=null},{once:true});
 drop.onclick=()=>$('upload').click();
};
$('upload').onchange=e=>{conversion?.(e.target.files[0]);e.target.value=''};
document.ondragover=e=>e.preventDefault();
function acceptFile(f){if(!f||current)return;if(dialog.open){conversion?.(f);return}if(f.name.toLowerCase().endsWith('.bds'))importFile(f);else fromImage(f)}
document.ondrop=e=>{e.preventDefault();acceptFile(e.dataTransfer.files[0])};
document.onpaste=e=>acceptFile(e.clipboardData.files[0]);

const cv=$('paint'),ctx=cv.getContext('2d'),mobile=()=>innerWidth<=760;
const toolButtons=all('[data-tool]'),paintTools=new Set(['pen','eraser','fill']),lockButton=$('lockEdit');
const displaySettings=$('displaySettings'),displayOptions=$('displayOptions'),guideStep=$('guideStep');
const guidePreference='bead-studio-guide-step';
try{
 const saved=localStorage.getItem(guidePreference);
 if([...guideStep.options].some(option=>option.value===saved))guideStep.value=saved;
}catch{}
function setDisplaySettingsOpen(open){
 displayOptions.hidden=!open;displaySettings.setAttribute('aria-expanded',open);
}
displaySettings.onclick=()=>setDisplaySettingsOpen(displayOptions.hidden);
document.addEventListener('pointerdown',e=>{
 if(!displayOptions.hidden&&!displaySettings.parentElement.contains(e.target))setDisplaySettingsOpen(false);
});
let history=[],future=[],selected='H7',allColors=false,tool='move',space=false,labels=false;
let isolatedColor=null,outlineOnly=false,mirrored=false,editLocked=false;
let z=1,baseZ=1,ox=0,oy=0,drag=null,pinch=null,touches=new Map();
function edit(p){
 current=p;history=[];future=[];selected='H7';allColors=!p.cells.some(Boolean);labels=false;space=false;
 isolatedColor=null;outlineOnly=false;mirrored=false;setDisplaySettingsOpen(false);syncCanvasView();
 $('sidebar').classList.remove('show');$('find').value='';
 $('title').textContent=p.name;$('editor').hidden=false;$('home').hidden=true;
 document.title=p.name+' · 豆格';window.scrollTo(0,0);
 setEditLock(false);selectTool('move');panel();fit();
}
$('back').onclick=()=>{finish();setDisplaySettingsOpen(false);current=null;$('editor').hidden=true;$('home').hidden=false;document.title='豆格 · 拼豆工作室';render()};
$('title').onclick=()=>rename(current);
$('save').onclick=()=>saveFile(current);
$('fused').onclick=()=>{
 const canvas=document.createElement('canvas'),name=current.name+'-烫后预览.png';
 canvas.setAttribute('role','img');canvas.setAttribute('aria-label','当前图纸的烫后效果');
 const hasBeads=fusedPreview(canvas,current);
 modal('烫后预览',`<div class="fusedStage" id="fusedStage">${hasBeads?'':'<p>画布上还没有拼豆</p>'}</div>${hasBeads?`<div class="foot"><button type="button" id="downloadFused" class="primary">${icon('download')}下载预览图</button></div>`:''}`,null,null,true);
 if(!hasBeads)return;
 $('fusedStage').append(canvas);
 const btn=$('downloadFused');
 btn.onclick=async()=>{
  btn.disabled=true;
  try{await downloadPNG(canvas,name)}catch(e){toast(e.message)}finally{btn.disabled=false}
 };
};
$('export').onclick=async()=>{
 const p=current,spacing=+guideStep.value,mirror=mirrored,btn=$('export');btn.disabled=true;
 try{
  await new Promise(r=>setTimeout(r,20));
  const out=sheet(p,spacing,mirror);
  await downloadPNG(out,p.name+'-MARD'+p.palette+'.png');toast('图纸已生成 · '+out.width+' × '+out.height)
 }catch(e){toast(e.message)}finally{btn.disabled=false}
};
function state(){return {cells:current.cells.slice(),palette:current.palette}}
function commit(old){
 if(old.palette===current.palette&&old.cells.every((v,i)=>current.cells[i]===v))return;
 history.push(old);if(history.length>70)history.shift();future=[];changed()
}
function changed(){
 if(!codes(current.palette).includes(selected))selected='H7';
 if(isolatedColor&&!current.cells.includes(isolatedColor)){isolatedColor=null;syncCanvasView()}
 persist(current);draw();panel()
}
function restore(a,b){if(editLocked||!a.length||drag)return;b.push(state());Object.assign(current,a.pop());changed()}
$('undo').onclick=()=>restore(history,future);$('redo').onclick=()=>restore(future,history);
function swatchButton(c,num){
 const col=color(current,c),b=document.createElement('button');
 b.className=selected===c?'on':'';b.title=c+' '+col;
 b.style.cssText='--c:'+col+';--ink:'+ink(col);
 if(num===undefined)b.textContent=c;
 else b.innerHTML=`<span class="chip"></span>${c}<small class="qty">${number(num)} 颗</small>`;
 b.onclick=()=>{selected=c;if(tool!=='fill')selectTool('pen');panel();$('sidebar').classList.remove('show')};
 return b;
}
function renderAllColors(el,q){
 const byFamily=$('allGroup').value==='family',groups=new Map();
 for(const c of codes(current.palette).sort(compareCodes)){
  if(!c.includes(q))continue;
  const name=byFamily?colorFamily(color(current,c)):c.replace(/\d+$/,'');
  if(!groups.has(name))groups.set(name,[]);
  groups.get(name).push(c);
 }
 for(const name of byFamily?colorFamilies:groups.keys()){
  const group=groups.get(name);
  if(!group)continue;
  const section=document.createElement('section'),heading=document.createElement('h4');
  section.className='swatchGroup';heading.textContent=name;section.append(heading);
  for(const c of group)section.append(swatchButton(c));
  el.append(section);
 }
}
function completionButton(code,completed){
 const b=document.createElement('button');
 b.className='completionToggle';b.innerHTML=icon('check');
 b.setAttribute('aria-label',code+' 绘制完成');
 const refresh=()=>{
  const done=completed.has(code);
  b.setAttribute('aria-pressed',done);
  b.title=done?'取消 '+code+' 的完成标记':'标记 '+code+' 已完成';
 };
 b.onclick=()=>{
  if(!completed.delete(code))completed.add(code);
  current.completedColors=[...completed];
  refresh();persist(current);draw();
 };
 refresh();return b;
}
function renderUsedColors(el,tally,q){
 const byQuantity=$('usedSort').value==='quantity';
 const completed=new Set(current.completedColors);
 tally.sort(([a,n],[b,m])=>(byQuantity?m-n:0)||compareCodes(a,b));
 for(const [c,num] of tally){
  if(!c.includes(q))continue;
  const row=document.createElement('div'),solo=document.createElement('button'),more=document.createElement('button');
  solo.className='soloToggle';solo.dataset.code=c;solo.title='单独显示 '+c;solo.innerHTML=icon('eye');
  solo.setAttribute('aria-label',solo.title);solo.setAttribute('aria-pressed',isolatedColor===c);
  solo.onclick=async()=>{
   const enable=isolatedColor!==c;
   setCanvasView(enable?c:null);
   if(mobile()&&enable&&selected===c){
    const animations=solo.getAnimations?.()??[];
    if(animations.length)await Promise.allSettled(animations.map(animation=>animation.finished));
    if(!solo.isConnected||isolatedColor!==c||selected!==c)return;
   }
   $('sidebar').classList.remove('show');
  };
  row.className='row';more.className='more';more.title=c+' 的颜色操作';more.innerHTML=icon('more');more.disabled=editLocked;
  more.onclick=()=>menu(more,[
   ['替换 '+c,'pen',()=>replace(c,num)],['删除 '+c,'trash',()=>replace(c,num,true)]
  ]);
  row.append(swatchButton(c,num),solo,completionButton(c,completed),more);el.append(row);
 }
}
function panel(resetScroll=false){
 $('pal').value=current.palette;$('pal').disabled=editLocked;
 $('undo').disabled=editLocked||!history.length;$('redo').disabled=editLocked||!future.length;
 const tint=color(current,selected);
 $('active').innerHTML=`<span class="chip" style="--c:${tint}"></span><b>${selected}</b><small>${tint.toUpperCase()}</small>`;
 $('mobileColors').firstChild.style.setProperty('--c',tint);$('mobileColors').lastChild.textContent=selected;
 const tally=stats(current),total=tally.reduce((sum,[,num])=>sum+num,0);
 const {width,height,palette}=current;
 $('projectInfo').textContent=`${width} × ${height} 格 · MARD ${palette} · ${tally.length} 色 · ${number(total)} 颗`;
 for(const [id,active] of [['used',!allColors],['all',allColors]]){
  $(id).classList.toggle('on',active);$(id).setAttribute('aria-pressed',active);
 }
 $('usedSort').hidden=allColors;$('allGroup').hidden=!allColors;
 const el=$('swatches');el.className=allColors?'all':'';el.replaceChildren();
 const q=$('find').value.trim().toUpperCase();
 if(allColors)renderAllColors(el,q);else renderUsedColors(el,tally,q);
 if(!el.childElementCount)el.innerHTML='<div class="empty">'+(q?'未找到色号':'还没有用色')+'</div>';
 if(resetScroll)el.scrollTop=0;
}
$('used').onclick=()=>{allColors=false;$('find').value='';panel(true)};
$('all').onclick=()=>{allColors=true;$('find').value='';panel(true)};
$('usedSort').onchange=$('allGroup').onchange=()=>panel(true);
$('find').oninput=()=>{if(!current.cells.some(Boolean))allColors=true;panel(true)};
$('pal').onchange=()=>{
 if(editLocked){$('pal').value=current.palette;return}
 const n=+$('pal').value,old=state(),allowed=codes(n),extra=stats(current).filter(([c])=>!allowed.includes(c));
 const apply=()=>{current.cells=reducePalette(current,n);current.palette=n;commit(old)};
 if(!extra.length)return apply();
 $('pal').value=current.palette;
 modal('切换至 MARD 221','<p>将把 '+extra.length+' 种扩展色换成基础色卡中的相近色。可撤销此操作。</p>','转换',apply)
};
$('mobileColors').onclick=()=>$('sidebar').classList.add('show');
$('closeSide').onclick=()=>$('sidebar').classList.remove('show');
function replace(from,num,remove=false){
 if(editLocked)return;
 let to=null;
 modal(remove?'删除 '+from:'替换 '+from,remove?`<p>将清除全图 ${number(num)} 颗 ${from}，保留空格。</p>`:`<p>选择新色号，替换全图 ${number(num)} 颗 ${from}。</p><input id="filter" class="field" placeholder="输入目标色号"><div id="targets"></div>`,remove?'全部删除':'全部替换',()=>{
  if(!remove&&!to)throw Error('请选择新色号');
  const old=state();current.cells=current.cells.map(c=>c===from?to:c);if(to)selected=to;$('find').value='';commit(old);toast('已'+(remove?'删除':'替换')+number(num)+' 颗')
 });
 if(remove){$('ok').classList.add('danger');return}
 function show(){
  const q=$('filter').value.trim().toUpperCase();
  const found=codes(current.palette).filter(c=>c!==from&&c.includes(q));
  const t=$('targets');t.replaceChildren();
  for(const c of found){
   const b=document.createElement('button'),col=color(current,c);b.type='button';
   b.style.cssText='--c:'+col+';--ink:'+ink(col);b.textContent=c;
   if(c===to)b.className='on';b.onclick=()=>{to=c;show()};t.append(b)
  }
  $('ok').disabled=!to;$('ok').textContent=to?'全部替换为 '+to:'全部替换';
  if(!found.length)t.innerHTML='<small style="grid-column:1/-1">无可用色号</small>';
 }
 $('filter').oninput=()=>{const v=$('filter').value.trim().toUpperCase();to=codes(current.palette).includes(v)&&v!==from?v:null;show()};show();$('filter').focus()
}
function selectTool(t){
 if(editLocked&&paintTools.has(t))return;
 tool=t;for(const b of toolButtons)b.classList.toggle('on',b.dataset.tool===t);
 cv.style.cursor=t==='move'||space?'grab':'crosshair'
}
for(const b of toolButtons)b.onclick=()=>selectTool(b.dataset.tool);
function setEditLock(locked){
 editLocked=locked;
 lockButton.classList.toggle('on',locked);lockButton.setAttribute('aria-pressed',locked);
 lockButton.title=locked?'解锁画布':'锁定画布';
 for(const b of toolButtons)b.disabled=locked&&paintTools.has(b.dataset.tool);
 if(locked&&paintTools.has(tool))selectTool('move');
}
lockButton.onclick=()=>{finish();pop.hidden=true;setEditLock(!editLocked);panel()};
function fit(){
 if(!current)return;
 const {clientWidth:w,clientHeight:h}=cv;
 baseZ=z=Math.max(.2,Math.min((w-(mobile()?58:200))/current.width,(h-(mobile()?168:154))/current.height,60));
 ox=(w-current.width*z)/2;oy=(h-current.height*z)/2-(mobile()?0:23);draw()
}
function syncCanvasView(){
 $('outline').checked=outlineOnly;$('labels').checked=labels;$('mirror').checked=mirrored;
 for(const b of all('#swatches .soloToggle'))b.setAttribute('aria-pressed',b.dataset.code===isolatedColor);
 const solo=$('soloColor');solo.hidden=!isolatedColor;
 if(isolatedColor){
  solo.lastElementChild.textContent='单色 '+isolatedColor;
  solo.setAttribute('aria-label','恢复全部颜色（当前单独显示 '+isolatedColor+'）');
 }
}
function setCanvasView(code=null,outline=false){
 isolatedColor=code;outlineOnly=outline;syncCanvasView();draw();
}
function drawIsolatedColorEdges(x1,y1,x2,y2){
 const {width,height,cells}=current;
 const filled=(x,y)=>{
  if(x<0||y<0||x>=width||y>=height)return false;
  return cells[y*width+mirrorColumn(x,width,mirrored)]===isolatedColor;
 };
 ctx.save();ctx.strokeStyle='#7051e59c';
 ctx.lineWidth=Math.min(2,Math.max(.85,z*.16));ctx.lineCap='square';ctx.beginPath();
 for(let y=Math.max(0,y1-1);y<Math.min(height,y2+1);y++)for(let x=Math.max(0,x1-1);x<Math.min(width,x2+1);x++){
  if(!filled(x,y))continue;
  const l=ox+x*z,t=oy+y*z,r=l+z,b=t+z;
  if(!filled(x,y-1)){ctx.moveTo(l,t);ctx.lineTo(r,t)}
  if(!filled(x+1,y)){ctx.moveTo(r,t);ctx.lineTo(r,b)}
  if(!filled(x,y+1)){ctx.moveTo(r,b);ctx.lineTo(l,b)}
  if(!filled(x-1,y)){ctx.moveTo(l,b);ctx.lineTo(l,t)}
 }
 ctx.stroke();ctx.restore();
}
function draw(){
 if(!current)return;
 const w=cv.clientWidth,h=cv.clientHeight,dpr=Math.min(devicePixelRatio,2);
 if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr)}
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 const {width:cols,height:rows,cells}=current;
 const W=cols*z,H=rows*z;
 ctx.fillStyle=outlineOnly?'#eeeef4':'white';ctx.fillRect(ox,oy,W,H);
 const x1=Math.max(0,Math.floor(-ox/z)),y1=Math.max(0,Math.floor(-oy/z)),x2=Math.min(cols,Math.ceil((w-ox)/z)),y2=Math.min(rows,Math.ceil((h-oy)/z));
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=Math.min(22,Math.round(z*.4))+'px Arial';
 const completed=labels&&z>=15?new Set(current.completedColors):null;
 for(let y=y1;y<y2;y++)for(let x=x1;x<x2;x++){
  const i=y*cols+mirrorColumn(x,cols,mirrored),c=cells[i];if(!c)continue;
  if(outlineOnly&&x>0&&x<cols-1&&cells[i-1]&&cells[i+1]&&cells[i-cols]&&cells[i+cols])continue;
  const l=ox+x*z,t=oy+y*z,fill=color(current,c),dimmed=isolatedColor&&c!==isolatedColor;
  ctx.globalAlpha=dimmed ? .15 : 1;ctx.fillStyle=fill;ctx.fillRect(l,t,z+.16,z+.16);
  if(!dimmed&&completed&&!completed.has(c)){ctx.fillStyle=ink(fill);ctx.fillText(c,l+z/2,t+z/2,z-1)}
 }
 ctx.globalAlpha=1;
 drawChartGrid(ctx,{left:ox,top:oy,step:z,cols,rows,guideStep:+guideStep.value},{x1,y1,x2,y2});
 if(isolatedColor)drawIsolatedColorEdges(x1,y1,x2,y2);
 $('fit').textContent=Math.round(100*z/baseZ)+'%'
}
function zoom(f,x=cv.clientWidth/2,y=cv.clientHeight/2){
 const s=Math.max(baseZ*.5,Math.min(100,z*f));ox=x-(x-ox)*s/z;oy=y-(y-oy)*s/z;z=s;draw()
}
$('fit').onclick=fit;$('minus').onclick=()=>zoom(.8);$('plus').onclick=()=>zoom(1.25);
guideStep.onchange=()=>{
 try{localStorage.setItem(guidePreference,guideStep.value)}catch{}
 draw();
};
$('labels').onchange=()=>{labels=$('labels').checked;if(labels&&z<22)zoom(22/z);else draw()};
$('soloColor').onclick=()=>setCanvasView();
$('outline').onchange=()=>setCanvasView(null,$('outline').checked);
$('mirror').onchange=()=>{finish();mirrored=$('mirror').checked;draw()};
window.addEventListener('resize',fit);
cv.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0016),e.offsetX,e.offsetY)};
cv.oncontextmenu=e=>e.preventDefault();

function point(e){return {x:e.offsetX,y:e.offsetY}}
function dual(){
 const [a,b]=[...touches.values()];
 return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}
}
function mark(e){
 const col=Math.floor((e.offsetX-ox)/z),y=Math.floor((e.offsetY-oy)/z),w=current.width;
 const x=mirrorColumn(col,w,mirrored);
 if(x<0||x>=w||y<0||y>=current.height){drag.end=null;return}
 const i=x+w*y,arr=current.cells;
 if(drag.action==='pick'){
  if(arr[i]){selected=arr[i];selectTool('pen');panel()}drag.action='done';return
 }
 if(drag.action==='done')return;
 if(drag.action==='fill'){flood(arr,w,i,selected);drag.action='done'}
 else{
  const prev=drag.end||{x,y},dx=x-prev.x,dy=y-prev.y,n=Math.max(1,Math.abs(dx),Math.abs(dy));
  for(let j=0;j<=n;j++)arr[Math.round(prev.x+j*dx/n)+Math.round(prev.y+j*dy/n)*w]=drag.action==='eraser'?null:selected;
  drag.end={x,y}
 }
 draw()
}
cv.onpointerdown=e=>{
 if(drag&&e.pointerType!=='touch')return;
 const action=space||e.button===1?'move':e.button===2?'eraser':tool;
 if(editLocked&&paintTools.has(action))return;
 $('sidebar').classList.remove('show');cv.setPointerCapture(e.pointerId);touches.set(e.pointerId,point(e));
 if(touches.size>1){
  if(drag?.old){Object.assign(current,drag.old);draw()}
  drag=null;pinch=dual();return
 }
 drag={...point(e),action,old:paintTools.has(action)?state():null};
 if(action!=='move')mark(e)
};
cv.onpointermove=e=>{
 if(!touches.has(e.pointerId))return;
 touches.set(e.pointerId,point(e));
 if(pinch&&touches.size>=2){
  const next=dual();ox+=next.x-pinch.x;oy+=next.y-pinch.y;zoom(next.d/pinch.d,next.x,next.y);pinch=next;return
 }
 if(!drag)return;
 if(drag.action==='move'){ox+=e.offsetX-drag.x;oy+=e.offsetY-drag.y;Object.assign(drag,point(e));draw()}else mark(e)
};
function finish(e){
 if(e)touches.delete(e.pointerId);else touches.clear();
 if(touches.size)return;
 if(drag?.old)commit(drag.old);
 drag=null;pinch=null
}
cv.onpointerup=cv.onpointercancel=cv.onlostpointercapture=finish;
window.onblur=()=>{space=false;if(current)finish()};
document.onkeydown=e=>{
 if(e.key==='Escape'){
  if(!displayOptions.hidden){setDisplaySettingsOpen(false);displaySettings.focus();return}
  pop.hidden=true;$('sidebar').classList.remove('show');
 }
 if(!current||dialog.open||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
 const k=e.key.toLowerCase();
 if(e.ctrlKey||e.metaKey){
  if(['s','z','y'].includes(k)){e.preventDefault();$(k==='s'?'save':k==='y'||e.shiftKey?'redo':'undo').click()}return
 }
 if(k===' '){if(e.target.tagName==='BUTTON')return;e.preventDefault();space=true;selectTool(tool);return}
 const keys={b:'pen',e:'eraser',i:'pick',v:'move',f:'fill'};if(keys[k])selectTool(keys[k])
};
document.onkeyup=e=>{if(e.key===' '){space=false;selectTool(tool)}};
