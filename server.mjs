import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {execFile} from 'node:child_process';
const port=Number(process.env.PORT||53166), local='http://127.0.0.1:'+port;
const remote=process.env.BEAD_AI_BASE || 'https://api.openai.com/v1';
const model=process.env.BEAD_AI_MODEL || 'gpt-image-2';
const types={'.js':'text/javascript','.html':'text/html; charset=utf-8','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.bds':'application/json','.json':'application/json'};
const files=['index.html','styles.css','app.js','art.js','engine.js','chart.js','hero.webp','logo.svg','examples/calico-bright.bds','examples/columbina-simplified.bds','skill/bead-pattern/assets/mard.json','skill/bead-pattern/assets/round-eyes-v1.json'];
types['.mjs']='text/javascript';
files.push('skill/bead-pattern/scripts/pet.mjs');
const server=createServer(async(req,res)=>{
 const send=(n,obj)=>{res.writeHead(n,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj))};
 try{
  const host=req.headers.host;
  if(!['127.0.0.1:'+port,'localhost:'+port].includes(host))return send(403,{error:'仅允许本机访问'});
  const file=req.url.split('?')[0].slice(1)||'index.html';
  if(req.method==='GET'&&files.includes(file)){
    const data=await readFile(new URL(file,import.meta.url));
    res.writeHead(200,{'Content-Type':types[extname(file)],'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'});
    return res.end(file==='index.html'?data.toString('utf8').replace('<body>','<body data-local-server>'):data);
  }
  if(file==='api/config'&&req.method==='GET')return send(200,{base:remote,model,enabled:!!process.env.OPENAI_API_KEY});
  if(file!=='api/redraw'||req.method!=='POST')return send(404,{error:'未找到该资源'});
  if(req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')return send(403,{error:'请求来源无效'});
  let body='',size=0;
  req.setEncoding('utf8');
  for await(const chunk of req){size+=chunk.length;if(size>24000000)return send(413,{error:'图片太大，请缩小图片'});body+=chunk}
  const {image,base,key,model:chosen,limit,colors,style,headOnly}=JSON.parse(body);
  const target=new URL(base.replace(/\/+$/,'')+'/images/edits');
  if((target.protocol!=='https:' && !(target.protocol==='http:'&&['localhost','127.0.0.1'].includes(target.hostname)))||target.username||target.password||target.search||target.hash)return send(400,{error:'请使用 HTTPS 或本机接口地址'});
  const token=key?.trim()||(base===remote?process.env.OPENAI_API_KEY:'');
  if(!token)return send(400,{error:'请在 AI 设置中填写该服务的 API 密钥'});
  if(!/^data:image\/png;base64,/.test(image))return send(400,{error:'图片格式错误'});
  const form=new FormData();
  form.append('image',new Blob([Buffer.from(image.split(',')[1],'base64')],{type:'image/png'}),'source.png');
  form.append('model',chosen||model);
  form.append('prompt','Redraw the main subject of the input as an exceptionally clear 2D pixel art sprite for fuse beads. Preserve identity, pose, proportions, distinctive facial features, clothing and colors. Center the entire silhouette on a pure white plain background, small margin. Use flat solid connected blocks of color, crisp stepped outlines. Design for a maximum side of '+Number(limit)+' pixels and at most '+Number(colors)+' colors. No gradients, no text, no grid, no physical beads or holes, no shadows.');
  if(style==='pet-v1'){
   const framing=headOnly===true?'Show ONLY the pet head including ear tips and chin, no body or neck.':
    'Keep the complete original framing, pose, visible body, paws, clothing and tail. No zoom or cropping.';
   form.set('prompt','Create a gentle, endearing, faithful semi-realistic pixel portrait of this pet. '+framing+
    ' Match the original fur colors, brightness, asymmetric markings, expression, squint, pupil size and iris hue. Preserve exposure, white balance and saturation. Color correction is handled separately. Preserve natural catchlights. No enlarged eyes, colored rings, blush, forced smile, outlines, accessories, text or grid. Isolate on a plain saturated cyan background. Design for '+Number(limit)+' cells and at most '+Number(colors)+' colors.');
  }
  const ctrl=new AbortController();res.on('close',()=>ctrl.abort());
  const reply=await fetch(target,{method:'POST',headers:{Authorization:'Bearer '+token},body:form,signal:AbortSignal.any([ctrl.signal,AbortSignal.timeout(210000)]),redirect:'error'});
  if(!reply.ok)return send(502,{error:'模型请求失败（'+reply.status+'），请检查地址、密钥、模型权限与额度'});
  const result=(await reply.json()).data?.[0]?.b64_json;
  if(!result)return send(502,{error:'该接口未返回 b64_json 格式的图像'});
  send(200,{image:'data:image/png;base64,'+result});
 }catch(e){send(500,{error:e.name==='TimeoutError'?'重绘超时，请重试':'请求失败，请检查图片和接口连接'})}
});
function openSite(){if(process.platform==='win32'&&process.argv.includes('--open'))execFile('rundll32.exe',['url.dll,FileProtocolHandler',local])}
server.on('error',async err=>{
 if(err.code==='EADDRINUSE'){try{if((await (await fetch(local+'/api/config')).json()).base){openSite();return}}catch{}}
 console.error(err.message);process.exitCode=1;
});
server.listen(port,'127.0.0.1',()=>{console.log('Bead Studio  '+local);openSite()});
