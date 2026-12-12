export const palette=await (await fetch('./skill/bead-pattern/assets/mard.json')).json();
export const roundEyesV1=await (await fetch('./skill/bead-pattern/assets/round-eyes-v1.json')).json();
export const codes=n=>Object.keys(palette).slice(0,n);
export const color=(p,c)=>p.inks?.[c]||palette[c];
export const number=n=>n.toLocaleString('en-US');
export const compareCodes=new Intl.Collator('en',{numeric:true}).compare;
export const mirrorColumn=(x,width,mirrored)=>mirrored?width-1-x:x;
export function stats(p){
 const tally=new Map();
 for(const c of p.cells)if(c)tally.set(c,(tally.get(c)||0)+1);
 return [...tally].sort((a,b)=>b[1]-a[1]);
}
export function validate(data){
 const {format,version,width,height,palette:n,name,cells,inks,completedColors}=data;
 if(format!=='BDS'||version!==1||![221,291].includes(n)||![width,height].every(v=>Number.isInteger(v)&&v>=1&&v<=256)||typeof name!=='string'||!Array.isArray(cells)||cells.length!==width*height)throw Error('工程格式无效，请选择豆格 BDS v1 工程');
 const allowed=new Set(codes(n));
 if(!cells.every(c=>c===null||allowed.has(c)))throw Error('工程中有未知色号');
 const p={format,version,width,height,palette:n,name:name.trim().slice(0,48)||'未命名工程',cells};
 if(inks)p.inks=Object.fromEntries(Object.entries(inks).filter(([k,v])=>allowed.has(k)&&typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v)));
 if(Array.isArray(completedColors)&&completedColors.length){
  const used=new Set(cells);
  const completed=[...new Set(completedColors.filter(c=>typeof c==='string'&&used.has(c)))];
  if(completed.length)p.completedColors=completed;
 }
 return p;
}
export const project=(name,width,height,n=221,cells=Array(width*height).fill(null))=>validate({format:'BDS',version:1,width,height,palette:n,name,cells});
export function ink(hex){
 const [r,g,b]=hex.match(/\w\w/g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
 return r*.2126+g*.7152+b*.0722>.23?'#191920':'#ffffff';
}
const linear=Array.from({length:256},(_,v)=>v<11?v/3294.6:((v/255+.055)/1.055)**2.4);
// OKLab coordinates keep luminance and chroma on comparable scales.
function lab(R,G,B){
 const r=linear[R],g=linear[G],b=linear[B];
 const l=Math.cbrt(.412221*r+.536333*g+.051446*b),m=Math.cbrt(.211903*r+.6807*g+.107397*b),s=Math.cbrt(.088302*r+.281719*g+.629979*b);
 return [.210454*l+.793618*m-.004072*s,1.977998*l-2.428592*m+.450594*s,.025904*l+.782772*m-.808676*s];
}
const labFromHex=hex=>lab(...hex.slice(1).match(/../g).map(channel=>parseInt(channel,16)));
export const colorFamilies=['红色系','橙色系','黄色系','绿色系','青色系','蓝色系','紫色系','粉色系','米色系','棕色系','黑白灰'];
export function colorFamily(hex){
 const [lightness,a,b]=labFromHex(hex),chroma=Math.hypot(a,b);
 const hue=(Math.atan2(b,a)*180/Math.PI+360)%360;
 // Keep pastel tints in their hue families and allow a little more variation in dark grays.
 const grayThreshold=lightness<.46?.017:.0095;
 const oliveGray=hue>=90&&hue<125&&lightness<.9&&chroma<.012;
 if(chroma<grayThreshold||oliveGray)return '黑白灰';

 // Distinguish beige and brown from orange and yellow using lightness and chroma.
 if(hue>=38&&hue<108&&lightness>=.72&&chroma<(hue<55?.075:.09)&&(hue<97||lightness<.92))return '米色系';
 if(hue>=31&&hue<108&&(lightness<.56||(lightness<.74&&chroma<.115)))return '棕色系';
 if(hue<31&&lightness<.52&&chroma<.08)return '棕色系';
 if(hue>=335)return '粉色系';
 if(hue<38){
  const rosy=hue<17&&lightness>=.55;
  const pale=lightness>=.76||(lightness>=.68&&chroma<.11);
  return rosy||pale?'粉色系':'红色系';
 }
 if(hue<80)return '橙色系';
 if(hue<114)return '黄色系';
 if(hue<172)return '绿色系';
 if(hue<222)return '青色系';
 if(hue<276)return '蓝色系';
 return '紫色系';
}
const labs=Object.fromEntries(Object.entries(palette).map(([c,h])=>[c,labFromHex(h)]));
const distance=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
function nearest(value,choices){
 let best=Infinity,result;
 for(const c of choices){const d=distance(labs[c],value);if(d<best){best=d;result=c}}
 return result;
}
export function reducePalette(p,n){
 const choices=codes(n);
 const map=new Map(stats(p).map(([c])=>[c,choices.includes(c)?c:nearest(labs[c],choices)]));
 return p.cells.map(c=>c?map.get(c):null);
}
export function flood(cells,w,start,to){
 const from=cells[start]; if(from===to)return;
 const q=[start]; cells[start]=to;
 function visit(i){if(cells[i]===from){q.push(i);cells[i]=to}}
 while(q.length){const i=q.pop();if(i%w)visit(i-1);if(i%w<w-1)visit(i+1);visit(i-w);visit(i+w)}
}
// Segment before shrinking. A one-bead-wide pale border can disappear in a final-size average.
function maskBackground(pixels,w,h){
 const size=w*h;
 const queue=new Int32Array(size);
 const corners=[];
 for(const x of [0,w-1])for(const y of [0,h-1]){
  const i=(y*w+x)*4;
  if(pixels[i+3]>=110)corners.push(pixels.slice(i,i+3));
 }
 const gap=(i,rgb)=>Math.max(Math.abs(pixels[i]-rgb[0]),Math.abs(pixels[i+1]-rgb[1]),Math.abs(pixels[i+2]-rgb[2]));
 const border=[];
 for(let x=0;x<w;x++)border.push(x,size-w+x);
 for(let y=1;y<h-1;y++)border.push(y*w,y*w+w-1);
 let bg,score=0;
 for(const candidate of corners){
  let hits=0;
  for(const i of border)if(pixels[i*4+3]>=110&&gap(i*4,candidate)<=14)hits++;
  if(hits>score){score=hits;bg=candidate}
 }
 if(!bg||score<border.length/2)return false;
 let end=0;
 function visit(i){
  if(pixels[i*4+3]<110||gap(i*4,bg)>14)return;
  pixels[i*4+3]=0;
  queue[end++]=i;
 }
 for(const i of border)visit(i);
 for(let j=0;j<end;j++){
  const i=queue[j];
  if(i>=w)visit(i-w);
  if(i<size-w)visit(i+w);
  if(i%w)visit(i-1);
  if(i%w<w-1)visit(i+1);
 }
 return true;
}

// Crop only a dominant illustration with tiny detached marks, never a group of peers.
function subjectBounds(pixels,w,h){
 const size=w*h,queue=new Int32Array(size),seen=new Int32Array(size);
 let total=0,main=0;
 let largest=0,second=0,bounds;
 for(let start=0;start<size;start++){
  if(seen[start]||pixels[start*4+3]<110)continue;
  let left=w,right=0,top=h,bottom=0,end=1;
  queue[0]=start;
  seen[start]=start+1;
  for(let j=0;j<end;j++){
   const i=queue[j],x=i%w,y=Math.floor(i/w);
   left=Math.min(left,x);right=Math.max(right,x);
   top=Math.min(top,y);bottom=Math.max(bottom,y);
   for(let v=Math.max(0,y-1);v<=Math.min(h-1,y+1);v++){
    for(let u=Math.max(0,x-1);u<=Math.min(w-1,x+1);u++){
     const next=v*w+u;
     if(!seen[next]&&pixels[4*next+3]>=110){seen[next]=start+1;queue[end++]=next}
    }
   }
  }
  total+=end;
  if(end>largest){
   main=start+1;
   second=largest;largest=end;
   bounds={left,top,width:right-left+1,height:bottom-top+1};
  }else second=Math.max(second,end);
 }
 if(second>.015*largest||largest<.05*size||largest<.88*total)return;
 for(let i=0;i<size;i++)if(seen[i]!==main)pixels[i*4+3]=0;
 return bounds;
}

// Leave flat fills intact. Strengthen pale outlines and compress dark shading.
function enhance(values,w,h,chibi){
 return values.map((value,i)=>{
  if(!value)return null;
  const [l,a,b,range]=value;
  if(!range)return value;
  const x=i%w,y=Math.floor(i/w);
  let avg=0,count=0,edge=false,accent=null;
  for(let v=Math.max(0,y-1);v<=Math.min(y+1,h-1);v++){
   for(let u=Math.max(0,x-1);u<=Math.min(x+1,w-1);u++){
    const next=values[v*w+u];
    if(next){
     avg+=next[0];count++;
     if(next[0]<l&&next[3]>.18&&Math.hypot(next[1],next[2])>.085&&(!accent||next[3]>accent[3]))accent=next;
    }
    else edge=true;
   }
  }
  const contrast=l-avg/count,chroma=Math.hypot(a,b);
  // Group dark shading and pale fabric into broad, distinct tones for small figures.
  if(chibi){
   if(l>.41&&l<.59&&b<-.09&&a<.04)return [l*.885,a*.73,b*.76];
   if(chroma>.106&&a>.085&&l<.60&&l>.375)return [Math.max(.46,l),a*1.4,b*.96];
   if(l<.43&&chroma<.08){
    if(l<.208)return [l*.3,a*.3,b*.3];
    if(l>.342&&contrast>.01)return [.395,a*.08,b*.15];
    return [l*.42+.163,a*.87,b*1.10];
   }
   if(!edge&&l>.715&&l<.939&&b<-.019&&chroma<.11){
    if(l>.862)return [.92,a*.2,b*.45];
    return [l+.008,a*.5+.012,b*.80];
   }
   if(l>.65&&l<.93&&a>.015&&b>-.015&&chroma<.08)return [l-.012,a*1.5,b+.023];
   if(!edge&&l>.55&&l<.715&&b<-.05)return [l+.01,a*.8+.01,b*.94];
   if(edge&&l>.75&&range<.09&&b<-.01)return [l-.08,a+.018,b*1.45];
  }
  // Keep the highlight side of a tiny saturated detail legible against pale fills.
  if(accent&&l>.62&&l<.93&&chroma>.018&&contrast>0&&a*accent[1]+b*accent[2]>0){
   return [Math.min(.71,l),accent[1]*.5,accent[2]];
  }
  if(l<.38&&chroma<.09){
   if(l<.23)return [l*.25,a*.25,b*.25];
   return [l*.5+.142,a*.87,b*.87];
  }
  if(edge&&l>.6&&range>.04){
   const boost=Math.min(4,.1/Math.max(.001,chroma));
   return [l*.52,a*boost,b*boost];
  }
  // Separate paper whites, warm highlights and high-chroma accents.
  if(l>.93&&chroma<.025&&a<.007)return [1,0,0];
  if(l>.93&&b>-.01)return [l,a*1.1,b+.017];
  if(l>.67&&a>.025&&b>-.013&&chroma<.08)return [l-.035,a,b+.03];
  if(chroma>.115&&l<.55&&range<.2&&a>.07)return [l,a*1.65,b*.92];
  if(range>.23&&chroma>.08&&l>.38&&l<.60&&contrast>-.1)return [l+.085,a*.55,b*1.3];
  if(l>.40&&l<.61&&chroma>.075)return [l*.88,a*.84,b*.84];
  if(l>.66&&range>.105&&contrast<0)return [l-.095,a*1.15,b*1.15];

  const tone=l+Math.max(-.1,Math.min(.04,.75*contrast));
  return [Math.min(1,tone),a*1.05,b*1.05];
 });
}

function sampleCell(pixels,w,x0,y0,x1,y1,chibi=false){
 const samples=[];
 const light=i=>pixels[i]*3+pixels[i+1]*6+pixels[i+2];
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
  const i=(y*w+x)*4;
  if(pixels[i+3]>=110)samples.push(i);
 }
 const size=samples.length;
 if(!size||size<(x1-x0)*(y1-y0)*(chibi ? .09 : .16))return null;
 // A dark quantile keeps thin strokes. Restore saturated accents on bright highlights.
 samples.sort((a,b)=>light(a)-light(b));
 const median=samples[Math.floor(size*.5)];
 const low=samples[Math.floor(size*.16)];
 const high=samples[Math.floor(size*.84)];
 const range=light(high)-light(low);
 let i=range>180?samples[Math.floor(size*.22)]:median;
 if(range>400&&light(high)>1450){
  const chroma=j=>Math.max(pixels[j],pixels[j+1],pixels[j+2])-Math.min(pixels[j],pixels[j+1],pixels[j+2]);
  const accent=samples.reduce((a,b)=>chroma(a)>=chroma(b)?a:b);
  if(chroma(accent)>85&&chroma(i)<80&&light(accent)>650)i=accent;
 }
 if(chibi&&light(median)<875&&light(samples[Math.floor(size*.91)])>2220)i=samples[Math.floor(size*.91)];
 const value=lab(pixels[i],pixels[i+1],pixels[i+2]);
 value.push(range/2550);
 return value;
}

// A small illustrated eye has a dark lid, a saturated iris and a light cheek.
// Match two similar irises across a continuous light area before changing any cells.
function findEyes(values,w,h,requested=false){
 const candidates=[];
 for(let y=2;y<h-4;y++)for(let x=2;x<w-2;x++){
  const i=y*w+x,c=values[i];
  if(!c||c[0]<.27||c[0]>.68||Math.hypot(c[1],c[2])<.075||c[3]<.12)continue;
  let dark=0,light=0,near=0;
  for(let dx=-1;dx<=1;dx++){
   const top=values[i-w+dx],side=values[i+dx],bottom=values[i+2*w+dx];
   if(top&&top[0]<.41)dark++;
   if(bottom&&bottom[0]>.82)light++;
   if(side&&side[1]*c[1]+side[2]*c[2]>.004)near++;
  }
  if(dark>=2&&light>=2&&near>=2)candidates.push({x,y,c,score:dark+light+near});
 }
 // Repeating textures are both ambiguous and expensive to pair.
 if(candidates.length>100)return;
 let best=null;
 const nearMatches=[];
 for(const left of candidates)for(const right of candidates){
  const dx=right.x-left.x,dy=right.y-left.y;
  if(dx<6||dx>10||Math.abs(dy)>dx*.55)continue;
  const a=left.c,b=right.c;
  if(Math.hypot(a[1]-b[1],a[2]-b[2])>.055)continue;
  const mid=Math.round((left.y+right.y)/2)*w+Math.round((left.x+right.x)/2);
  const skin=values[mid];
  if(!skin||skin[0]<.9||Math.hypot(skin[1],skin[2])>.055)continue;
  const cheek=[mid-w,mid+w,mid+2*w,mid-1,mid+1].filter(i=>values[i]&&distance(values[i],skin)<.008);
  if(cheek.length<4)continue;
  const score=left.score+right.score+cheek.length+Math.hypot(a[1]+b[1],a[2]+b[2])*10;
  if(score>=22&&(!best||best.score<score))best={left,right,mid,score};
  // A user's explicit preset can recover one unambiguous pair with short lids.
  // Require matching iris colors, strong local contrast and a continuous light face.
  if(requested&&score>=20&&score<22&&cheek.length===5&&Math.min(a[3],b[3])>=.32&&
     Math.hypot(a[1]-b[1],a[2]-b[2])<=.015)nearMatches.push({left,right,mid,score,recovered:true});
 }
 return best||(nearMatches.length===1?nearMatches[0]:null);
}

// Re-sample the original work raster around the face rather than stretching finished beads.
// Fade the enlargement out over the shoulders so the lower body keeps its outline.
function chibiLayout(w,h,limit,pair,anchored=false){
 const {left,right}=pair;
 const span=right.x-left.x;
 const cx=(left.x+right.x)/2,cy=(left.y+right.y)/2;
 if(!anchored&&(Math.min(w,h)<5*span||cx<2*span||cx>w-2*span||cy<2*span||cy>h-2*span))return;
 const width=anchored?w:Math.min(limit,Math.round(w*1.06));
 const scale=width/w,shift=anchored?0:(right.y-left.y)*.47;
 const lift=anchored?0:.1*span;
 const tx=(cx+.5)*scale-.5+shift,ty=cy+lift;
 const move=p=>anchored?p:{...p,x:Math.round(tx+(p.x-cx)),y:Math.round(ty+(p.y-cy)*1.3)};
 function source(x,y){
  const r=Math.hypot((x-tx)/(span*3.8),(y-ty+span*.55)/(span*3.6));
  const weight=Math.max(0,Math.min(1,(1-r)*2));
  return [(x+.5)/scale-.5-weight*((x-tx)*.09+shift/scale),y-weight*((y-ty)*.085+lift)];
 }
 return {width,source,pair:{...pair,left:move(left),right:move(right),mid:Math.round(ty)*width+Math.round(tx)}};
}

// Without eye landmarks, gently enlarge only the upper silhouette.
// Fade to zero at the crown, the sides and before the lower third.
function silhouetteLayout(values,w){
 const first=values.findIndex(Boolean);
 if(first<0)return;
 const top=Math.floor(first/w),height=Math.floor(values.findLastIndex(Boolean)/w)-top;
 if(height<2)return;
 let total=0,count=0;
 for(let i=first;i<(top+Math.floor(height*.4)+1)*w;i++){
  if(values[i]){total+=i%w;count++}
 }
 const cx=total/count,cy=top+height*.25,radius=height*.4;
 function source(x,y){
  const dx=x-cx,dy=y-cy;
  const rx=Math.min(radius,Math.max(1,dx<0?cx:w-1-cx)),ry=dy<0?cy-top:radius;
  const weight=.08*Math.max(0,1-(dx/rx)**2-(dy/ry)**2);
  return [x-dx*weight,y-dy*weight];
 }
 return {width:w,source,pair:null};
}

function sampleGrid(pixels,stride,box,w,h,layout,original){
 const values=[];
 for(let y=0;y<h;y++)for(let x=0;x<(layout?.width??w);x++){
  const [u,v]=layout?layout.source(x,y):[x,y];
  // Keep the original coverage threshold outside the estimated head.
  if(original&&u===x&&v===y){values.push(original[y*w+x]);continue}
  const x0=box.left+Math.min(box.width-1,Math.max(0,Math.round(u*box.width/w)));
  const x1=box.left+Math.min(box.width,Math.round((u+1)*box.width/w));
  const y0=box.top+Math.min(box.height-1,Math.max(0,Math.round(v*box.height/h)));
  const y1=box.top+Math.min(box.height,Math.round((v+1)*box.height/h));
  values.push(sampleCell(pixels,stride,x0,y0,Math.max(x0+1,x1),Math.max(y0+1,y1),!!layout));
 }
 return values;
}

// Rows start two cells above the iris. The wide eye tapers to two beads at
// the bottom, while the foreshortened eye carries its glint on the outer rim.
const roundEyes=roundEyesV1.eyes;
function eyeLights(cells,values,w,h,choices,pair,chibi,available,max,enable=()=>true){
 if(choices.length<6)return;
 if(!pair)return;
 const {left,right,mid}=pair;
 const white=nearest([1,0,0],choices),dark=nearest([.05,0,0],choices);
 const skin=nearest(values[mid],choices),blush=nearest([.8,.08,.025],choices);
 const a=(left.c[1]+right.c[1])/2,b=(left.c[2]+right.c[2])/2;
 // Small irises may be the only cool colors left in a warm illustration.
 const iris=chibi?nearest([.34,a*.55,b*1.6],available):nearest([.34,a,b*1.6],choices);
 const eyeColors=new Set([...choices,iris]);
 function detailColor(target){
  const extra=chibi&&pair.recovered&&eyeColors.size<max;
  const code=nearest(target,extra?available:choices);
  eyeColors.add(code);
  return code;
 }
 const tint=detailColor([.68,a*.55,b*1.1]),glow=nearest([.89,a*.2,b*.45],choices);
 if(labs[white][0]<.96||labs[dark][0]>.32||labs[tint][0]-labs[iris][0]<.17||!enable())return;
 // Round the lower face along the eye line, without filling any empty cells.
 const cx=(left.x+right.x)/2,cy=(left.y+right.y)/2;
 const slope=(right.y-left.y)/(right.x-left.x);
 const shade=nearest(chibi?[.42,.045,.01]:[.5,.06,.01],choices);
 const radius=(right.x-left.x)/2+(chibi?2.55:2);
 for(let y=Math.floor(cy);y<Math.min(h,cy+radius+.4);y++)for(let x=left.x-2;x<=right.x+2;x++){
  const i=y*w+x;
  if(!cells[i]||y<cy+(x-cx)*slope-.7)continue;
  const r=Math.hypot(x-cx,y-cy);
  if(r<radius+.1||(r<radius+.4&&values[i][0]>.39))cells[i]=skin;
  else if(r<radius+1.25&&y>cy+radius*.65&&values[i][0]>.41)cells[i]=shade;
 }
 if(chibi){
  const tilted=Math.abs(left.y-right.y)>1;
  const soft=detailColor([.806,a*.25,b*.55]);
  const rim=nearest([.28,a*.55,b*.65],choices);
  const hair=nearest([.30,0,0],choices);
  const colors={k:dark,i:iris,t:tint,g:glow,l:soft,w:white,s:skin,b:blush,m:shade,h:hair,o:rim};
  const direction=tilted?Math.sign(right.y-left.y):1;
  for(const eye of [left,right]){
   const rows=tilted?(eye.y<cy?roundEyes.wide:roundEyes.narrow):roundEyes.front;
   const top=eye.y-(tilted?2:1);
   for(let y=0;y<rows.length;y++)for(let x=0;x<rows[y].length;x++){
    const code=colors[rows[y][x]];
    const col=eye.x+(x-2)*direction;
    const i=(top+y)*w+col;
    if(code&&col>=0&&col<w&&cells[i])cells[i]=code;
   }
  }
  return;
 }
 for(const eye of [left,right]){
  const i=eye.y*w+eye.x;
  const put=(x,y,c)=>{const k=i+y*w+x;if(cells[k])cells[k]=c};
  const inward=eye===left?1:-1;
  const large=eye.y<cy-0.5;
  for(let x=-1;x<=1;x++){
   put(x,-1,dark);put(x,0,iris);put(x,1,iris);
   put(x,2,tint);put(x,3,skin);
  }
  put(0,0,white);put(0,2,glow);
  put(-inward,1,tint);
  put(-2*inward,-1,dark);
  put(2*inward,2,skin);
  if(large){
   put(2*inward,-1,dark);put(2*inward,0,dark);put(2*inward,1,iris);put(-2*inward,2,blush);
   put(0,3,tint);put(inward,3,tint);put(0,4,skin);put(2*inward,3,skin);put(2*inward,4,skin);
  }else{
   put(-2*inward,0,dark);put(-2*inward,1,blush);put(-2*inward,2,skin);
   put(-inward,3,shade);put(0,3,shade);
  }
 }
}
function convertPixels(pixels,width,height,name,limit,max,n,remove,detail,enableEyes,enableChibi=auto=>auto,requested=false){
 const cleared=remove&&maskBackground(pixels,width,height);
 const box=cleared&&detail&&subjectBounds(pixels,width,height)||{left:0,top:0,width,height};
 const ratio=detail?limit/Math.max(box.width,box.height):1;
 let w=Math.max(1,Math.round(box.width*ratio));
 const h=Math.max(1,Math.round(box.height*ratio));
 let values=sampleGrid(pixels,width,box,w,h);
 let pair=detail&&max>=6&&findEyes(values,w,h,requested);
 const automatic=pair&&chibiLayout(w,h,limit,pair);
 const chibi=enableChibi(!!automatic,!!pair)&&values.some(Boolean);
 if(chibi){
  const layout=automatic||(pair?chibiLayout(w,h,limit,pair,true):silhouetteLayout(values,w));
  if(layout){
   values=sampleGrid(pixels,width,box,w,h,layout,pair?null:values);
   w=layout.width;
   pair=layout.pair;
  }
 }
 const choices=codes(n),freq=new Map();
 const tones=detail?enhance(values,w,h,chibi):values;
 const cells=tones.map(value=>{
  if(!value)return null;
  const code=nearest(value,choices);
  freq.set(code,(freq.get(code)||0)+1);
  return code;
 });
 if(freq.size>max){
  // Expand near-whites for palette selection so skin and fabric stay distinct.
  const space=([l,a,b])=>[l+Math.max(0,l-.88)*2,a*1.25,b*1.25];
  const pool=[...freq].map(([code,count])=>{
   const [,a,b]=labs[code];
   return {code,count:detail&&max>1?count**.95*(1+5*Math.hypot(a,b)):count,lab:detail?space(labs[code]):labs[code],error:1};
  });
  // Stop when the next swatch only accounts for a negligible error per cell.
  const keep=[];
  while(keep.length<max){
   const pick=pool.reduce((a,b)=>a.count*a.error>=b.count*b.error?a:b);
   if(detail&&keep.length>=8&&pick.count*pick.error<.000045*w*h)break;
   keep.push(pick.code);
   pool.splice(pool.indexOf(pick),1);
   for(const item of pool)item.error=Math.min(item.error,distance(item.lab,pick.lab));
  }
  for(let i=0;i<cells.length;i++)if(tones[i])cells[i]=nearest(tones[i],keep);
 }
 if(pair&&values[pair.mid]){
  const used=[...new Set(cells.filter(Boolean))];
  eyeLights(cells,values,w,h,used,pair,chibi,used.length<max?choices:used,max,enableEyes);
 }
 return project(name,w,h,n,cells);
}
export function convert(img,name,limit,max,n,remove,enableEyes,enableChibi,requested=false){
 const edge=Math.max(img.width,img.height);
 const detail=remove&&edge>=limit*3;
 const ratio=detail?Math.min(1,limit*8/edge,1024/edge):limit/edge;
 const w=Math.max(1,Math.round(img.width*ratio)),h=Math.max(1,Math.round(img.height*ratio));
 const cvs=document.createElement('canvas');
 // Read exact pixel centers for illustrations. GPU downscaling varies by browser.
 // Fall back to a bounded work surface for large photos.
 if(detail&&ratio<1&&img.width*img.height<=4194304&&edge<=8192){
  cvs.width=img.width;cvs.height=img.height;
  const ctx=cvs.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(img,0,0);
  const source=new Uint32Array(ctx.getImageData(0,0,img.width,img.height).data.buffer);
  const raster=new Uint32Array(w*h);
  for(let y=0;y<h;y++){
   const row=Math.floor((y+.5)*img.height/h)*img.width;
   for(let x=0;x<w;x++)raster[y*w+x]=source[row+Math.floor((x+.5)*img.width/w)];
  }
  return convertPixels(new Uint8Array(raster.buffer),w,h,name,limit,max,n,remove,detail,enableEyes,enableChibi,requested);
 }
 cvs.width=w;cvs.height=h;
 const ctx=cvs.getContext('2d');
 ctx.imageSmoothingEnabled=!detail;
 ctx.imageSmoothingQuality='high';
 ctx.drawImage(img,0,0,w,h);
 return convertPixels(ctx.getImageData(0,0,w,h).data,w,h,name,limit,max,n,remove,detail,enableEyes,enableChibi,requested);
}
export function canvasPreview(cv,p){
 cv.width=p.width*8;cv.height=p.height*8;const g=cv.getContext('2d');
 p.cells.forEach((c,i)=>{if(c){g.fillStyle=color(p,c);g.fillRect(i%p.width*8,Math.floor(i/p.width)*8,8,8)}})
}
// The extra row and column on each side connect the exterior even where
// the subject touches the canvas. Enclosed cutouts stay separate.
function exteriorLayout(p){
 const {width,height,cells}=p;
 let left=width,top=height,right=-1,bottom=-1;
 cells.forEach((code,i)=>{
  if(!code)return;
  const x=i%width,y=Math.floor(i/width);
  left=Math.min(left,x);right=Math.max(right,x);
  top=Math.min(top,y);bottom=Math.max(bottom,y);
 });
 if(right<left)return null;
 const cols=right-left+1,rows=bottom-top+1,stride=cols+2;
 const tiles=new Array(stride*(rows+2)).fill(null);
 cells.forEach((code,i)=>{
  if(!code)return;
  const x=i%width-left+1,y=Math.floor(i/width)-top+1;
  tiles[y*stride+x]=code;
 });
 const outside=new Uint8Array(tiles.length),stack=[0];
 outside[0]=1;
 while(stack.length){
  const i=stack.pop();
  for(const j of [i-1,i+1,i-stride,i+stride]){
   if(outside[j]===0&&!tiles[j]){outside[j]=1;stack.push(j)}
  }
 }
 return {cols,rows,stride,tiles,outside,left,top};
}

// Prefer the most frequent edge swatch, then the darker ink. Compare
// against retained representatives only, so a gradient cannot chain
// together colors that are far apart at the selected tolerance.
function outlineReplacements(p,counts,mode){
 const ranked=Array.from(counts,([code,count])=>{
  const hex=color(p,code);
  return {code,count,lab:labFromHex(hex),family:colorFamily(hex)};
 }).sort((a,b)=>b.count-a.count||a.lab[0]-b.lab[0]);
 if(mode==='most')return new Map(ranked.map(s=>[s.code,ranked[0].code]));
 const tolerance=mode==='low' ? .085 : mode==='medium' ? .18 : Infinity;
 const kept=[],replacements=new Map();
 for(const swatch of ranked){
  let match=null,best=Infinity;
  for(const candidate of kept){
   if(candidate.family!==swatch.family)continue;
   const gap=distance(candidate.lab,swatch.lab);
   if(gap<=tolerance*tolerance&&gap<best){match=candidate;best=gap}
  }
  if(!match)kept.push(swatch);
  replacements.set(swatch.code,match?.code??swatch.code);
 }
 return replacements;
}

// Count each exterior bead once, excluding the rims of enclosed holes.
function outlineData(p){
 const edge=[],counts=new Map();
 const layout=exteriorLayout(p);
 if(!layout)return {edge,counts};
 const {stride,tiles,outside,left,top}=layout;
 tiles.forEach((code,i)=>{
  if(!code||!(outside[i-1]||outside[i+1]||outside[i-stride]||outside[i+stride]))return;
  const x=left+i%stride-1,y=top+Math.floor(i/stride)-1;
  edge.push(y*p.width+x);
  counts.set(code,(counts.get(code)??0)+1);
 });
 return {edge,counts};
}

export function outlineColorCounts(p){
 const {counts}=outlineData(p);
 const result={};
 for(const mode of ['low','medium','high']){
  const replacements=outlineReplacements(p,counts,mode);
  result[mode]=new Set(replacements.values()).size;
 }
 return result;
}

// Forced black/white may add one color beyond the limit, leaving the
// interior and unmodified preview intact.
export function simplifyOutline(p,mode='most'){
 const {edge,counts}=outlineData(p);
 if(!edge.length)return p;
 const forced=mode==='black'?'H7':mode==='white'?'H2':null;
 if(!forced&&counts.size<2)return p;
 const replacements=forced?null:outlineReplacements(p,counts,mode);
 const cells=p.cells.slice();
 for(const i of edge)cells[i]=forced??replacements.get(cells[i]);
 return {...p,cells};
}

// Sample the curved edge in the empty tile next to a bead. A free tip
// spreads farther than a long edge. Blend adjacent lobes where they meet.
function fuseEdge(image,layout,index,px,py,size){
 const {tiles,stride,outside}=layout,neighbors=[];
 for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
  const i=index+y*stride+x,rgb=tiles[i];
  if(!rgb)continue;
  const free=outside[i-1]+outside[i+1]+outside[i-stride]+outside[i+stride];
  if(!free)continue;
  neighbors.push({x,y,rgb,radius:[0,.755,.81,.9,.89][free]});
 }
 if(!neighbors.length)return;
 const {data,width,height}=image;
 for(let y=Math.max(0,py);y<Math.min(height,py+size);y++){
  for(let x=Math.max(0,px);x<Math.min(width,px+size);x++){
   const u=(x-px+.5)/size-.5,v=(y-py+.5)/size-.5;
   let best=-2,next=-2,owner,other;
   for(const n of neighbors){
    const dx=u-n.x,dy=v-n.y;
    const d=n.radius-Math.sqrt(dx*dx+dy*dy);
    if(d>best){next=best;other=owner;best=d;owner=n}
    else if(d>next){next=d;other=n}
   }
   if(best<-.24)continue;
   if(other&&Math.abs(owner.x-other.x)<=1&&Math.abs(owner.y-other.y)<=1){
    const join=owner.x===other.x||owner.y===other.y ? .56 : .47;
    const blend=Math.max(0,join-best+next);
    best+=blend*blend/(4*join);
   }
   const coverage=best*size+.5;
   if(coverage<=0)continue;
   const i=(y*width+x)*4;
   const rim=Math.max(0,1-best/.16);
   const light=Math.max(-1,Math.min(1,(owner.x-u+owner.y-v)*.94));
   const shade=1-rim*(.2-.18*light),shine=70*rim*rim*Math.max(0,light);
   for(let c=0;c<3;c++)data[i+c]=owner.rgb[c]*shade+shine;
   data[i+3]=255*coverage;
  }
 }
}

// Very small pressure variations along shared color boundaries. Only
// move pigment between occupied squares, never into a gap or cutout.
function pressSeam(data,start,along,across,size,noise){
 const length=Math.max(3,Math.round(size*.19));
 const stroke=(start>>2);
 for(let k=0;k<size;k++){
  const i=start+k*along,t=k/length,n=stroke+Math.floor(t);
  const a=t-Math.floor(t);
  const offset=((noise[n]-128)*(1-a)+(noise[n+1]-128)*a)*size/5100;
  const dir=offset>0?across:-across;
  const first=offset>0?i:i-across;
  for(let r=0;r<Math.abs(offset);r++){
   const mix=Math.min(1,Math.abs(offset)-r),j=first+r*dir;
   for(let c=0;c<3;c++)data[j+c]+=(data[first-dir+c]-data[j+c])*mix;
  }
 }
}

// Light the whole surface continuously. A stretched, fine relief catches
// small highlights across the print without outlining each interior bead.
function fusedSurface(image,size,pad,{tiles,stride:cols}){
 const {width,height,data}=image;
 const stride=width+8,noise=new Uint8Array(stride*(height+8));
 let seed=0x917ac42d;
 for(let i=0;i<noise.length;i++){
  seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
  noise[i]=seed>>>24;
 }
 for(let i=0;i<tiles.length;i++){
  const rgb=tiles[i];
  if(!rgb)continue;
  const start=((Math.floor(i/cols)-1)*size+pad)*width+(i%cols-1)*size+pad;
  if(tiles[i-1]&&tiles[i-1]!==rgb)pressSeam(data,start*4,width*4,4,size,noise);
  if(tiles[i-cols]&&tiles[i-cols]!==rgb)pressSeam(data,start*4,4,width*4,size,noise);
 }
 const step=size>=36?2:1;
 for(let y=0,j=0;y<height;y++)for(let x=0;x<width;x++,j+=4){
  if(!data[j+3])continue;
  const i=(y+4)*stride+x+4;
  const a=i-stride*step,b=i+stride*step;
  const slope=(noise[a]+noise[a-1]+noise[a+1]-noise[b]-noise[b-1]-noise[b+1])*.045
   +(noise[a-2]+noise[a+2]-noise[b-2]-noise[b+2])*.03;
  const grain=slope+(noise[i]-128)*.065+(noise[i-step]-noise[i+step])*.042;
  const glint=noise[i]>250&&noise[i+1]>240;
  const light=glint?115+noise[a]*.5:Math.max(0,grain)**2*.07;
  const shade=1+Math.min(0,grain-4)*.0054;
  const mid=(data[j]+data[j+1]*2+data[j+2])*.25;
  data[j]=(data[j]*1.27-mid*.27)*shade+light;
  data[j+1]=(data[j+1]*1.27-mid*.27)*shade*.982+light;
  data[j+2]=(data[j+2]*1.27-mid*.27)*shade*.94+light*.96;
 }
}

export function fusedPreview(canvas,p){
 const layout=exteriorLayout(p);
 if(!layout)return false;
 const {cols,rows,stride,tiles,outside}=layout;
 const colors=new Map();
 tiles.forEach((code,i)=>{
  if(!code)return;
  if(!colors.has(code))colors.set(code,color(p,code).slice(1).match(/../g).map(v=>parseInt(v,16)));
  tiles[i]=colors.get(code);
 });
 const size=Math.min(52,Math.floor(3071/(Math.max(cols,rows)+1))),pad=Math.ceil(size/2);
 canvas.width=cols*size+pad*2;canvas.height=rows*size+pad*2;
 const g=canvas.getContext('2d'),image=g.createImageData(canvas.width,canvas.height);
 const {data,width}=image;
 for(let i=0;i<tiles.length;i++){
  const px=(i%stride-1)*size+pad,py=(Math.floor(i/stride)-1)*size+pad;
  const rgb=tiles[i];
  if(!rgb){
   if(outside[i])fuseEdge(image,layout,i,px,py,size);
   continue;
  }
  for(let y=py;y<py+size;y++){
   let j=(y*width+px)*4;
   for(let x=0;x<size;x++,j+=4){
    data[j]=rgb[0];data[j+1]=rgb[1];data[j+2]=rgb[2];data[j+3]=255;
   }
  }
 }
 fusedSurface(image,size,pad,layout);
 g.putImageData(image,0,0);
 return true;
}
export function drawChartGrid(g,{left,top,step,cols,rows,guideStep=4},visible){
 const editor=Boolean(visible);
 const {x1=0,y1=0,x2=cols,y2=rows}=visible??{};
 const width=cols*step,height=rows*step,right=left+width,bottom=top+height;
 const band=editor?Math.max(16,Math.min(28,step)):step;
 const fontSize=Math.max(9,Math.min(editor?14:24,Math.round(step*.56)));
 const fineColor=editor?'#85869c47':'#a6b2c5',fineWidth=editor ? .65 : 1,guideWidth=editor?1:2;
 g.save();g.fillStyle='#e1eef8';
 for(const y of [top-band,bottom])g.fillRect(left,y,width,band);
 for(const x of [left-band,right])g.fillRect(x,top,band,height);
 g.textAlign='center';g.textBaseline='middle';g.font=`700 ${fontSize}px Arial, sans-serif`;
 g.fillStyle='#1c2b40';
 for(const across of [true,false]){
  const [start,end,count,origin,near,far]=across?[x1,x2,cols,left,top,bottom]:[y1,y2,rows,top,left,right];
  const spacing=editor?(across?g.measureText(String(count)).width:fontSize)+4:0;
  const stride=editor?2**Math.max(0,Math.ceil(Math.log2(spacing/step))):1;
  const cap=Math.max(1,(across?step*stride:band)-3);
  for(let k=start;k<=end;k++){
   const at=origin+k*step,edge=k===0||k===count,guide=k%guideStep===0;
   if(edge||guide||!editor||step>=5){
    g.strokeStyle=edge?'#8193a8':guide?'#ad966fa6':fineColor;
    g.lineWidth=edge||guide?guideWidth:fineWidth;
    g.beginPath();
    g.moveTo(across?at:near-band,across?near-band:at);
    g.lineTo(across?at:far+band,across?far+band:at);
    g.stroke();
   }
   const label=k+1;
   if(k===end||(label>1&&label<count&&(label%stride!==0||k*step<spacing||(count-label)*step<spacing)))continue;
   const center=at+step/2;
   for(const tick of [near-band/2,far+band/2]){
    g.fillText(label,across?center:tick,across?tick:center,cap);
   }
  }
  g.strokeStyle='#8193a8';g.lineWidth=1;g.beginPath();
  const finish=origin+count*step;
  for(const side of [near-band,far+band]){
   g.moveTo(across?origin:side,across?side:origin);
   g.lineTo(across?finish:side,across?side:finish);
  }
  g.stroke();
 }
 g.restore();
}
export function sheet(p,guideStep=4,mirrored=false){
 const tally=stats(p).sort(([a],[b])=>compareCodes(a,b)),w=p.width,h=p.height;
 const s=Math.min(54,Math.floor(5650/Math.max(w,h))),W=Math.max(1200,w*s+200),left=(W-w*s)/2,top=175+s;
 const cols=Math.min(9,Math.floor((W-160)/222)),bottom=top+h*s,H=bottom+170+Math.ceil(tally.length/cols)*52;
 const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
 g.fillStyle='white';g.fillRect(0,0,W,H);
 const txt=(v,x,y,size,align='center',fill='#1c2b40',cap=W-160)=>{
  g.fillStyle=fill;g.font=size+'px "Microsoft YaHei", sans-serif';g.textAlign=align;g.textBaseline='middle';g.fillText(v,x,y,cap);
 };
 txt(p.name+'  ·  MARD '+p.palette+' 拼豆图纸',80,66,50,'left');
 txt(w+' 列 × '+h+' 行    '+tally.length+' 色    '+number(p.cells.filter(Boolean).length)+' 颗    空格留空',80,128,28,'left');
 p.cells.forEach((code,i)=>{if(!code)return;
  const x=left+mirrorColumn(i%w,w,mirrored)*s,y=top+Math.floor(i/w)*s,col=color(p,code);
  g.fillStyle=col;g.fillRect(x,y,s,s);txt(code,x+s/2,y+s/2+1,Math.round(s*.38),'center',ink(col),s-2)
 });
 drawChartGrid(g,{left,top,step:s,cols:w,rows:h,guideStep});
 txt('用豆清单',80,bottom+86,30,'left');
 tally.forEach(([code,q],i)=>{
  let x=80+i%cols*((W-160)/cols),y=bottom+133+Math.floor(i/cols)*52;
  g.fillStyle=color(p,code);g.fillRect(x,y-15,30,30);g.strokeStyle='#8393a8';g.lineWidth=1;g.strokeRect(x,y-15,30,30);
  txt(code+'  '+number(q)+' 颗',x+42,y,23,'left')
 });
 return c;
}
