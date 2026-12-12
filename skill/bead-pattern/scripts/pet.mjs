// Front-facing pet portraits. All coordinates below are measured on this input,
// never on a fixed template. The same module runs offline and in the CLI.
export const petV1={id:'pet-v1',size:64,colors:24,palette:221,removeBackground:true,chibi:false,eyeLights:true,correction:'light'};
const correctionStrength={off:0,light:1,medium:1.45,strong:1.95};
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const lum=([r,g,b])=>(3*r+6*g+b)/10;
const quantile=(arr,q)=>arr.sort((a,b)=>a-b)[Math.floor((arr.length-1)*q)];
const difference=(a,b)=>2*(a[0]-b[0])**2+3*(a[1]-b[1])**2+2*(a[2]-b[2])**2+
  1.3*((a[0]-a[1])-(b[0]-b[1]))**2+1.3*((a[1]-a[2])-(b[1]-b[2]))**2;
function neighbors(i,w,h,visit){
 if(i%w)visit(i-1);
 if(i%w<w-1)visit(i+1);
 if(i>=w)visit(i-w);
 if(i<w*(h-1))visit(i+w);
}
// Trust existing alpha. Otherwise flood only a dominant backdrop connected to
// the frame. Chroma is more stable than intensity on colored fabric in shade.
function isolate(data,w,h,chibi=false){
 const border=[];
 for(let x=0;x<w;x++)border.push(x,w*(h-1)+x);
 for(let y=1;y<h-1;y++)border.push(y*w,y*w+w-1);
 const clear=i=>data[4*i+3]<128;
 if(border.filter(clear).length>border.length*.25)return true;
 const similar=(i,k)=>{
  const r=data[4*i]-data[4*k],g=data[4*i+1]-data[4*k+1],b=data[4*i+2]-data[4*k+2];
  const d=Math.max(r,g,b)-Math.min(r,g,b);
  const colored=Math.max(data[4*k],data[4*k+1],data[4*k+2])-Math.min(data[4*k],data[4*k+1],data[4*k+2])>30;
  if(colored&&data[4*k+1]>data[4*k]+15&&data[4*i+1]<data[4*i]+6)return false;
  if(colored&&Math.max(data[4*i],data[4*i+1],data[4*i+2])-Math.min(data[4*i],data[4*i+1],data[4*i+2])<22)return false;
  // Saturated folds of a green backdrop may otherwise survive as iris beads.
  if(chibi&&data[4*k+1]-Math.max(data[4*k],data[4*k+2])>20&&
    data[4*i+1]-Math.max(data[4*i],data[4*i+2])>22&&d<48&&Math.abs(g)<54)return true;
  return d<=(colored?36:18)&&Math.max(Math.abs(r),Math.abs(g),Math.abs(b))<=(colored?60:19);
 };
 let best=0,k;
 for(let j=0;j<border.length;j+=Math.ceil(border.length/32)){
  const sample=border[j];
  if(clear(sample))continue;
  let count=0;
  for(const i of border)if(!clear(i)&&similar(i,sample))count++;
  if(count>best){k=sample;best=count}
 }
 if(best<border.length*.43)return false;
 // Do not mistake a range of warm carpet/furniture tones for a studio backdrop.
 const spread=Math.max(data[4*k],data[4*k+1],data[4*k+2])-Math.min(data[4*k],data[4*k+1],data[4*k+2]);
 if(spread>30&&data[4*k]>data[4*k+1]&&best<border.length*.74)return false;
 // A busy scene can have a long strip of a single color along one side.
 // Require support on well-separated edges before clearing opaque pixels.
 const sides=[0,0,0,0];
 for(const i of border)if(similar(i,k)){
  if(i<w)sides[0]+=1/w;
  if(i>=w*(h-1))sides[1]+=1/w;
  if(i%w===0)sides[2]+=1/h;
  if(i%w===w-1)sides[3]+=1/h;
 }
 if(sides.filter(n=>n>.48).length<2)return false;
 const queue=[];
 const visit=i=>{
  if(!clear(i)&&similar(i,k)){data[4*i+3]=0;queue.push(i)}
 };
 for(const i of border)visit(i);
 for(let i=0;i<queue.length;i++)neighbors(queue[i],w,h,visit);
 return true;
}
// Locate a pair of dark pupils surrounded by lighter irises. Check the entire
// ring, not just a bright reflection (which may be absent in dim photographs).
function findPetEyes(data,w,h,box){
 const step=Math.max(1,Math.round(Math.max(box.w,box.h)/166));
 const candidates=[];
 const gray=new Int16Array(w*h);
 for(let i=0;i<gray.length;i++)gray[i]=data[i*4+3]<128?-1:(data[i*4]*3+data[i*4+1]*6+data[i*4+2])/10;
 for(const f of [.019,.025,.033,.041,.05,.062,.076,.09]){
  const radius=box.w*f;
  if(radius<3)continue;
  const offsets=Array.from({length:12},(_,i)=>{
   const angle=i*Math.PI/6;
   return [0.33,.81,1.18].map(k=>Math.round(Math.cos(angle)*k*radius)+w*Math.round(Math.sin(angle)*k*radius));
  });
  const margin=Math.ceil(1.2*radius);
  for(let y=Math.max(margin,box.y+Math.floor(.22*box.h));y<Math.min(h-margin,box.y+.77*box.h);y+=step){
   for(let x=box.x+margin;x<box.x+box.w-margin;x+=step){
    const i=y*w+x;
    if(gray[i]<0||gray[i]>115)continue;
    let neutral=0,reddish=0,colorHits=0;
    let score=0,bright=0,dark=0,ring=0,depth=0;
    for(const [a,b,c] of offsets){
     const core=gray[i+a],iris=gray[i+b],rim=gray[i+c];
     if(iris<0||core<0||rim<0)continue;
     const delta=iris-core;
     const j=(i+a)*4,t=(i+b)*4;
     const red=data[j]-data[j+1];
     if(red<21&&Math.abs(data[j+2]-data[j+1])<24)neutral++;
     if(data[t]-data[t+1]>32)reddish++;
     if(iris>23&&iris<144&&data[t+1]>=data[t]-4&&data[t+1]>data[t+2]+1)colorHits++;
     depth+=Math.min(core,85);
     if(delta>13)bright++;
     if(core<85)dark++;
     if(iris>rim+6)ring++;
     score+=clamp(delta,-30,75);
    }
    if(dark>=7&&bright>=7&&score>168&&neutral>=7&&reddish<6){
     // Search the pupil for a tiny specular highlight, not a white patch of fur.
     const ext=Math.floor(radius*.52),jump=Math.max(1,Math.floor(ext/7));
     let peak=0,num=0;
     for(let v=-ext;v<=ext;v+=jump)for(let u=-ext;u<=ext;u+=jump){
      const p=(i+v*w+u)*4;
      if(Math.min(data[p],data[p+1],data[p+2])>130)peak++;
      num++;
     }
     const sparkle=peak&&peak/num<.12?28:0;
     candidates.push({x,y,radius,score:colorHits*5+score/16+ring*5+bright*3+(42-depth/12)*1.25+sparkle-5*reddish});
    }
   }
  }
 }
 candidates.sort((a,b)=>b.score-a.score);
 const peaks=[];
 for(const c of candidates){
  if(peaks.every(p=>Math.hypot(c.x-p.x,c.y-p.y)>c.radius*.62))peaks.push(c);
  if(peaks.length===55)break;
 }
 // A real pair usually contains similarly colored iris pixels on both sides.
 // Use this only to rank matches, never to impose an iris color.
 function irisSupport(eye,span){
  let matches=0,total=0;
  for(let u=-6;u<=6;u++)for(let v=-6;v<=6;v++){
   if(u*u+v*v>36)continue;
   const x=eye.x+Math.round(span*u*.028),y=eye.y+Math.round(span*v*.028);
   if(x<0||x>=w||y<0||y>=h)continue;
   const j=4*(y*w+x),r=data[j],g=data[j+1],b=data[j+2];
   if(data[j+3]>=128&&g>24&&g<147&&g>=r-3&&g>=b+1)matches++;
   total++;
  }
  return matches/total;
 }
 let pair,highest=0;
 for(const a of peaks)for(const b of peaks){
  const span=b.x-a.x,dy=b.y-a.y;
  const mid=(a.x+b.x)/2,cy=(a.y+b.y)/2;
  const offset=Math.abs((mid-box.x)/box.w-.5);
  if(span<.095*box.w||span>.54*box.w||Math.abs(dy)>.3*span||offset>.355)continue;
  const ratio=span/((a.radius+b.radius)/2);
  if(ratio<3.0||ratio>10)continue;
  if(a.x<.48*span||w-b.x<.48*span||cy<.65*span)continue;
  // A nose below the eye line is a useful tie-breaker for a patterned coat.
  const sample=(u,v)=>{
   const x=Math.round(mid+u*span-v*dy),y=Math.round(cy+v*span+u*dy);
   return x<0||x>=w||y<0||y>=h?-1:gray[y*w+x];
  };
  let muzzle=0;
  for(const v of [.44,.5,.56,.62,.68]){
   const nose=sample(0,v),cheek=Math.min(sample(-.32,v),sample(.32,v));
   if(nose>=0)muzzle=Math.max(muzzle,clamp((cheek-nose)*.38,0,45));
  }
  const bridge=sample(0,.15),brow=sample(0,-.32);
  if(brow<0)continue;
  const face=clamp((bridge-110)*.27,0,32)-(brow>249?22:0);
  const support=Math.min(irisSupport(a,span),irisSupport(b,span));
  const score=80*support+face+muzzle+Math.min(a.score,b.score)+.45*Math.max(a.score,b.score)
   -50*offset-105*Math.abs(dy/span)-35*Math.abs((cy-box.y)/box.h-.51)
   -45*Math.abs(span/box.w-.355)
   -6*Math.abs(ratio-5.25)-25*Math.abs(Math.log(a.radius/b.radius));
  if(score>highest&&score>181){
   const open=[.82,.94,1.06].filter(v=>sample(0,v)>=0&&sample(0,v)<78&&sample(.36,v)>sample(0,v)+50).length>=2;
   pair={a,b,mid,cy,span,open};highest=score;
  }
 }
 return pair;
}
// For a busy background, trace the strongest fur edge near the top of
// the head. Limit the search so stripes and eyes cannot cut into the face.
function crownEdge(data,w,h,{mid,cy,span}){
 const edge=new Int32Array(w);
 const step=Math.max(1,Math.round(span*.025));
 for(let x=0;x<w;x++){
  const dx=Math.abs(x-mid)/span;
  if(dx>1.46)continue;
  const expected=cy-span*(.93+.65*clamp((dx-.37)/.59,0,1)-1.45*clamp((dx-1.04)/.42,0,1));
  let best=-Infinity;
  for(let y=Math.max(0,Math.round(expected-.27*span));y<expected+.19*span;y+=step){
   const k=4*(Math.max(0,y-step)*w+x),l=4*(Math.min(h-1,y+step)*w+x);
   const diff=Math.abs(data[k]-data[l])+Math.abs(data[k+1]-data[l+1])+Math.abs(data[k+2]-data[l+2]);
   const score=diff-235*Math.abs(y-expected)/span;
   if(score>best){best=score;edge[x]=y}
  }
 }
 return edge.map((_,x)=>quantile(Array.from(edge.subarray(Math.max(0,x-step*3),x+step*3+1)),.45));
}

function petBounds(data,w,h,eyes,trace=false,chibi=false){
 const crown=trace?crownEdge(data,w,h,eyes):null;
 const rows=new Uint32Array(h),cols=new Uint32Array(w);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4+3;
  if(data[i]<128)continue;
  if(eyes){
   const {mid,cy,span}=eyes;
   const dy=(y-cy)/span;
   const dx=(x-mid)/span;
   // Below the widest part of a portrait the shoulders often merge into
   // the cheeks. Taper the jaw only in an explicitly cropped Q portrait.
   if(chibi&&!eyes.open&&dy>.09&&((dy-.09)/1.13)**2+(dx/1.235)**2>1){
    data[i]=0;continue;
   }
   if((crown&&(y<crown[x]||Math.abs(dx)>1.30))||dy< -1.85||Math.abs(dx)>1.46||(dy>.22&&((dy-.22)/(eyes.open?1.34:1.02))**2+(dx/1.46)**2>1)){
    data[i]=0;continue;
   }
  }
  rows[y]++;cols[x]++;
 }
 const edge=arr=>{
  const min=Math.max(1,Math.max(...arr)*.028);
  const start=arr.findIndex(n=>n>=min);
  return [start,arr.findLastIndex(n=>n>=min)-start+1];
 };
 const [x,width]=edge(cols),[y,height]=edge(rows);
 if(x<0||y<0)return;
 return {x,y,w:width,h:height};
}
function samplePet(data,stride,box,width,height){
 const values=[];
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const start=box.x+Math.floor(x*box.w/width),end=box.x+Math.ceil((x+1)*box.w/width);
  const top=box.y+Math.floor(y*box.h/height),bottom=box.y+Math.ceil((y+1)*box.h/height);
  let r=0,g=0,b=0,n=0,shine=0,shadow=255;
  for(let v=top;v<bottom;v++)for(let u=start;u<end;u++){
   const i=4*(v*stride+u);
   if(data[i+3]<128)continue;
   r+=data[i];g+=data[i+1];b+=data[i+2];n++;
   shadow=Math.min(shadow,lum([data[i],data[i+1],data[i+2]]));
   shine=Math.max(shine,Math.min(data[i],data[i+1],data[i+2]));
  }
  const covered=n>=(end-start)*(bottom-top)*.45;
  values.push(n&&(covered||width*height===1)?[r/n,g/n,b/n,shine,shadow]:null);
 }
 return values;
}
// Estimate illumination only from low-chroma fur. Orange fur and colored
// backgrounds must not act as white references. Bright inputs pass through.
function petLight(values,level){
 const unchanged=()=>({tones:values.map(p=>p?.slice(0,3)??null),adjusted:false});
 const strength=correctionStrength[level]??correctionStrength.light;
 if(!strength)return unchanged();
 const samples=values.filter(Boolean);
 const high=quantile(samples.map(lum),.97);
 const neutral=samples.filter(p=>{
  const [r,g,b]=p,l=lum(p);
  return l>48&&Math.max(r,g,b)-Math.min(r,g,b)<Math.max(14,l*.24)&&Math.abs(r-g)<l*.14;
 });
 if(high>=213||neutral.length<samples.length*.10)return unchanged();
 const white=quantile(neutral.map(lum),.9);
 const upper=neutral.filter(p=>lum(p)>=white*.8);
 const yellow=quantile(upper.map(([r,g,b])=>(r+g)/2-b),.5);
 const gray=quantile(neutral.map(([r,g,b])=>Math.max(r,g,b)-Math.min(r,g,b)),.5);
 if(yellow<6&&gray>13)return unchanged();
 const gain=clamp((225-white)/90,0,1)*clamp((225-high)/28,0,1);
 const cast=clamp(yellow-4,0,20)*gain;
 const tones=values.map(p=>{
  if(!p)return null;
  const [r,g,b]=p,l=lum(p);
  const chroma=Math.max(r,g,b)-Math.min(r,g,b);
  const smooth=clamp(1-chroma/Math.max(28,l*.5),0,1);
  // Keep the original light preset. Stronger levels use only the remaining
  // highlight headroom, with the same extra lift for all three channels.
  const base=gain*Math.min(62,l*.53,(255-l)*.66)*(.62+.38*smooth);
  const room=Math.max(0,255-Math.max(r,g,b)-base);
  const lift=base+Math.min(base*(strength-1),room*.85);
  const castBase=cast*smooth*clamp(l/150,0,1);
  const correction=castBase+Math.min(castBase*(strength-1),Math.max(0,(r+g)/2-b-castBase));
  return [r+lift-correction*.3,g+lift,b+lift+correction*.7].map(v=>clamp(v,0,255));
 });
 return {tones,adjusted:true};
}

// Preserve existing pupil shape and iris hue. Only enhance tiny, measured
// reflections inside dark cells. Never draw a synthetic ring or force a color.
function petDetails(pair,box,w,h,values,tones,lights,priority){
 if(!pair)return;
 for(const eye of [pair.a,pair.b]){
  const x=(eye.x-box.x)*w/box.w-.5,y=(eye.y-box.y)*h/box.h-.5;
  const r=clamp(eye.radius,pair.span*.12,pair.span*.21)*w/box.w;
  if(r<.8)continue;
  let glint,score=0;
  const small=r<2.4;
  for(let v=Math.max(0,Math.floor(y-r));v<=Math.min(h-1,y+r);v++){
   for(let u=Math.max(0,Math.floor(x-r));u<=Math.min(w-1,x+r);u++){
    const i=v*w+u,d=Math.hypot(u-x,v-y)/r;
    if(!values[i]||d>1.08)continue;
    const [red,green,blue,shine,shadow]=values[i],l=lum(values[i]);
    if(red>green+27||l>168)continue;
    // Retain the small pupil in a full-body shot, even at just 2–3 cells across.
    if(d<.67&&l<112){
     const contrast=small&&shadow<42 ? .50 : .82;
     tones[i]=tones[i].map(c=>c*contrast);
    }
    if(small&&d<1&&shadow<30&&l<108)tones[i]=tones[i].map(c=>c*.77);
    priority.set(i,7);
    const reflection=shine-l-35*d;
    if(shine>108&&reflection>65&&reflection>score&&d<.87){score=reflection;glint=i}
    if(l>35&&d>.67&&green>=red-6&&green>blue+3){
     const boost=clamp((125-l)*.5,0,27);
     tones[i]=tones[i].map((c,k)=>clamp(c+boost+(k===1?9:0),0,255));
     priority.set(i,15);
    }
   }
  }
  if(lights&&glint!=null&&r>=1.05){
   tones[glint]=[255,255,255];priority.set(glint,45);
  }
 }
}
// Flatten small variations within a patch, never across transparent pixels,
// sharp markings or the nose. Only lift shaded fur if exposure correction ran.
function simplifyFur(tones,w,h,strength){
 return tones.map((p,i)=>{
  if(!p)return null;
  const sum=p.map(c=>c*2);
  let count=2;
  neighbors(i,w,h,k=>{
   const q=tones[k];
   if(!q||difference(p,q)>9500)return;
   for(let c=0;c<3;c++)sum[c]+=q[c];
   count++;
  });
  const rgb=sum.map(c=>c/count);
  const l=lum(rgb),chroma=Math.max(...rgb)-Math.min(...rgb);
  const lift=strength*clamp((l-22)/75,0,1)*clamp((246-l)/85,0,1);
  const warm=rgb[0]-rgb[1],orange=clamp((warm-12)/26,0,1);
  const saturation=1+clamp(chroma/325,0,.17)+orange*strength*.011;
  const coat=rgb.map((c,k)=>clamp(l+(c-l)*saturation+lift*(1+orange*[.45,.18,0][k]),0,255));
  // A bright cream patch in a dim photo can be yellower than the neutral
  // samples used by petLight. Roll off only its highlights, not orange fur.
  const cream=clamp((lum(coat)-203)/30,0,1)*clamp((38-warm)/16,0,1)*clamp(strength/45,0,1);
  return coat.map((c,k)=>c+cream*([251,245,235][k]-c)*.85);
 });
}

// In dim portraits a single exposure lift turns ginger into beige and the
// shaded side of a white muzzle into mauve. Separate warm pigment from the
// light falling across the face before choosing the limited bead palette.
const blend=(a,b,t)=>a.map((c,k)=>c+(b[k]-c)*clamp(t,0,1));
function portraitFur(pair,box,w,h,values,tones,strength){
 const span=pair.span*w/box.w,cx=(pair.mid-box.x)*w/box.w,cy=(pair.cy-box.y)*h/box.h;
 const whites=[];
 for(let i=0;i<values.length;i++){
  const p=values[i];
  if(!p||Math.abs(i%w-cx)>span||Math.abs(Math.floor(i/w)-cy)>.85*span)continue;
  if(lum(p)>72&&Math.abs(p[0]-p[1])<lum(p)*.19&&Math.abs(p[0]-p[2])<lum(p)*.45)whites.push(lum(p));
 }
 if(whites.length<span*span*.22)return;
 const white=quantile(whites,.9);
 const mix=clamp(.71+.31*(strength-1),0,1)*clamp((217-white)/35,0,1);
 for(let i=0;i<values.length;i++){
  const p=values[i];
  if(!p)continue;
  const x=(i%w+.5-cx)/span,y=(Math.floor(i/w)+.5-cy)/span;
  if(Math.abs(x)>1.3||y< -1.85||y>1.23)continue;
  const [r,g,b]=p,l=lum(p),light=l*170/white;
  if(g>r+10||b>r+10)continue;
  const warmth=(r-b)/Math.max(l,1);
  const ear=y<-.7&&Math.abs(x)>.54&&r-g>9&&r-g>(g-b)*.8;
  let color;
  if(ear){
   color=light<52?blend([68,39,30],[197,116,98],(light-16)/31):
    blend([197,116,98],[252,175,136],(light-53)/57);
  }else if(light<42){
   const dark=blend([27,18,19],[73,70,72],(light-5)/26);
   color=blend(dark,blend([69,37,26],[137,91,82],(light-11)/35),(r-g-3)/9);
  }else{
   const cream=light<103?blend([112,83,68],[224,212,188],(light-55)/36):
    blend([224,212,188],[255,249,244],(light-103)/47);
   const ginger=light<72?blend([136,72,40],[226,143,64],(light-41)/31):
    blend([226,143,64],[252,191,128],(light-72)/23);
   color=blend(cream,ginger,(warmth-.41)/.20);
   if(y>.76&&warmth<.7)color=blend(color,[232,218,201],.64);
   if(light>171&&warmth<.4)color=blend(color,[255,255,255],(light-171)/11);
  }
  const fade=clamp((1.3-Math.abs(x))*6,0,1)*clamp((1.24-y)*5,0,1);
  tones[i]=blend(tones[i],color,mix*fade);
 }
}

// Read the iris inside the detected pupil surround, before cell averaging.
// Rank channel differences rather than brightness to handle eyes in shadow.
function irisShades(data,w,eye){
 const samples=[];
 for(let k=0;k<24;k++)for(const scale of [.72,.88,1]){
  const angle=k*Math.PI/12,radius=scale*eye.radius;
  const x=eye.x+Math.round(radius*Math.cos(angle)),y=eye.y+Math.round(radius*Math.sin(angle));
  const i=(y*w+x)*4,r=data[i],g=data[i+1],b=data[i+2];
  if(data[i+3]>=128&&lum([r,g,b])>38&&Math.max(r,g,b)<249)samples.push([r,g,b]);
 }
 const median=fn=>quantile(samples.map(fn),.5)??0;
 const warm=median(([r,g])=>r-g),gold=median(([,g,b])=>g-b);
 if(gold< -7)return [[46,83,115],[104,178,215],[201,230,249]];
 if(warm< -9&&gold<14)return [[40,87,77],[94,181,155],[178,229,211]];
 if(warm>Math.max(9,gold*.43))return [[107,68,40],[225,158,65],[255,218,143]];
 if(gold>7||warm< -6)return [[98,112,50],[146,173,96],[208,224,175]];
 return [[69,73,76],[143,157,161],[205,219,219]];
}

// The reference portrait has 10 x 9 eyes at 22 cells between pupils.
// Sample the silhouette symmetrically, then place catchlights at output size
// so that downsampling cannot erase them or split a tiny pupil in two.
const roundEye=[
 '..oooooo..',
 '.opddddpo.',
 'opdmppmdoo',
 'ommppppdmp',
 'pmmppppmmp',
 'pmlppppmmp',
 'odmlppmlmo',
 '.omllllmo.',
 '..oooooo..'
];
const smallEyes={
 4:['.oo.','mppm','mppm','.ll.'],
 5:['.ooo.','mdpdm','mpppm','mlplm','.olo.'],
 6:['.oooo.','mdppdm','mppppm','mlpplm','.ollo.']
};
// In already stylized artwork the pupil can sit off-center inside an
// oversized iris. Fit the existing colored ring rather than drawing two.
function eyeFrame(eye,box,w,h,span,tones){
 const cx=(eye.x-box.x)*w/box.w,cy=(eye.y-box.y)*h/box.h;
 const width=Math.round(span*.45),height=Math.round(width*.9);
 const frame={cx,cy,width,height};
 const radius=Math.ceil(span*.4),xs=[],ys=[];
 for(let y=Math.max(0,Math.floor(cy)-radius);y<Math.min(h,cy+radius);y++){
  for(let x=Math.max(0,Math.floor(cx)-radius);x<Math.min(w,cx+radius);x++){
   const p=tones[y*w+x];
   if(p&&Math.max(p[1],p[2])>p[0]+24&&lum(p)>90){xs.push(x);ys.push(y)}
  }
 }
 if(xs.length<width*height*.4)return frame;
 const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
 const dx=right-left+1,dy=bottom-top+1;
 if(Math.min(dx,dy)<width*.85||Math.max(dx,dy)>span*.62)return frame;
 return {cx:(left+right+1)/2,cy:(top+bottom+1)/2,width:dx+2,height:dy+2};
}
function roundPetEyes(data,stride,pair,box,w,h,tones,priority,lights){
 if(!pair)return false;
 const span=pair.span*w/box.w;
 if(span*.45<3.5)return false;
 const marks=[];
 for(const eye of [pair.a,pair.b]){
  const {cx,cy,width,height}=eyeFrame(eye,box,w,h,span,tones);
  const level=Math.abs(pair.a.y-pair.b.y)<.07*pair.span&&width===Math.round(span*.45);
  const inset=level&&width>=9?(pair.mid-eye.x)*w/box.w*.04:0;
  const x0=Math.round(cx+inset-width/2),y0=Math.round((level?(pair.cy-box.y)*h/box.h:cy)-height/2);
  const [d,m,l]=irisShades(data,stride,eye);
  const shades={p:[27,18,19],o:[72,42,30],d,m,l,s:[255,255,255]};
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const u=Math.floor((x+.5)*10/width),v=Math.round(y*8/(height-1));
   let part=smallEyes[width]?.[y]?.[x]??roundEye[v][u];
   if(part==='.')continue;
   if(lights&&y===Math.floor((height-1)/2)){
    const start=Math.round(width*.64);
    if(x===Math.max(1,Math.floor(width*.22))||width>=7&&x>=start&&x<start+Math.round(width*.2))part='s';
   }
   const i=(y+y0)*w+x+x0;
   if(x+x0<0||x+x0>=w||!tones[i])return false;
   marks.push([i,shades[part],part==='s'?64:part==='p'?12:width<=6?22:5]);
  }
 }
 for(const [i,rgb,weight] of marks){tones[i]=rgb;priority.set(i,weight)}
 return true;
}

// Use the detected nose tip as an anchor, measured in units of eye spacing.
// A freckle must be darker than both sides of the nose. Short whiskers stay
// within light cheeks, so they cannot create new beads in the background.
function muzzle(pair,span,u,v,w,h,values,tones,priority){
 const scale=span/22,tilt=(pair.b.y-pair.a.y)/pair.span;
 const point=(x,y)=>{
  const col=u+Math.round((x-y*tilt)*scale),row=v+Math.round((y+x*tilt)*scale);
  return col<0||col>=w||row<0||row>=h?-1:row*w+col;
 };
 const shade=(i,c,weight=5)=>{
  if(!tones[i])return;
  tones[i]=c;priority.set(i,weight);
 };
 const ink=[74,42,29],brown=[119,78,71],pink=[232,153,125],peach=[250,194,170];
 let spot,contrast=17;
 for(let y=-4;y<=-2;y++)for(let x=-1;x<=1;x++){
  const i=point(x,y),a=values[point(x-2,y)],b=values[point(x+2,y)];
  if(!a||!b||!values[i])continue;
  const d=Math.min(lum(a),lum(b))-lum(values[i]);
  if(d>contrast){contrast=d;spot=i}
 }
 const radius=Math.ceil(9*scale);
 for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
  if(u+dx<0||u+dx>=w)continue;
  const i=(v+dy)*w+u+dx,p=values[i];
  if(!p||priority.has(i))continue;
  const x=(dx+dy*tilt)/scale,y=(dy-dx*tilt)/scale,a=Math.abs(x);
  if(y>=-5.5&&y<=.5&&a<Math.min(6.2+y*.85,1.4-y*1.15)){
   if(y>-.6)shade(i,a<.9?[27,18,19]:ink);
   else if(y> -2.3&&a>1.2)shade(i,ink);
   else if(y> -1.7||a>2.5&&y> -3.5)shade(i,[193,112,91]);
   else shade(i,blend(pink,peach,(-y-3)*.6-x*.12));
  }else if(y>.5&&y<3.55&&a<.62){
   shade(i,y>2.6?[193,112,91]:brown);
  }else if(y>3.4&&y<=5.3&&a>1.2&&a<3.1&&Math.abs(y-4.6)<.55){
   shade(i,brown);
  }else if(y>=.5&&y<7&&lum(tones[i])>100){
   // Keep the two muzzle patches separate from the chin. Do not invent
   // ginger markings when the original muzzle is white or gray.
   const patch=((a-4)/4)**2+((y-1)/3.1)**2;
   if(patch<=1&&p[0]-p[2]>.51*lum(p)){
    shade(i,blend([218,140,66],[252,191,128],(lum(p)-61)/37),2);
   }else if(y>2.5&&patch>1&&a<7&&p[0]-p[2]<.74*lum(p)){
    tones[i]=blend(tones[i],[235,223,210],.81);
   }
  }
 }
 if(spot!=null)shade(spot,[27,18,19],12);
 if(span<18)return;
 for(const side of [-1,1])for(const slope of [-.2,.03,.31]){
  for(let d=0;d<=Math.round(scale*7);d++){
   const i=point(side*(9+d/scale),slope*(8+d/scale));
   if(!tones[i]||lum(tones[i])<186||values[i][0]-values[i][1]>32)break;
   shade(i,lum(tones[i])>236?[255,255,255]:[253,246,238],2);
  }
 }
}

// Accentuate a warm nose only when its dark tip and lighter bridge are
// present. Keep dark freckles from disappearing into the surrounding fur.
function accentNose(pair,box,w,h,values,tones,priority){
 const span=pair.span*w/box.w;
 if(span<14)return;
 const x=(pair.mid-box.x)*w/box.w,y=(pair.cy-box.y)*h/box.h;
 const slope=(pair.b.y-pair.a.y)/pair.span;
 let tip,score=0;
 const step=Math.round(span*.14);
 for(let v=Math.floor(y+.41*span);v<=Math.min(h-1,y+.67*span);v++){
  const center=x-(v-y)*slope;
  for(let u=Math.round(center-.1*span);u<=center+.1*span;u++){
   const i=v*w+u,p=values[i],bridge=values[i-Math.round(step*1.5)*w];
   if(!p||!bridge||u<step||u+step>=w||lum(p)>85||bridge[0]-bridge[1]<12)continue;
   const left=values[i-step],right=values[i+step],nose=values[i-step*w];
   if(!left||!right||!nose||nose[0]-nose[1]<12)continue;
   const contrast=(lum(bridge)+Math.min(lum(left),lum(right)))/2-lum(p)-150*Math.abs(u+.5-center)/span;
   if(contrast>score){score=contrast;tip={u,v}}
  }
 }
 if(score<36)return;
 const {u,v}=tip;
 // A thin mouth stroke under an already illustrated pink nose can score
 // higher than the nose itself. Check the patch above it, not just one cell.
 const across=(v-step)*w+u;
 if([values[across-1],values[across],values[across+1]].filter(p=>p&&lum(p)>165).length>=2)return;
 if(!pair.open&&v>y+.47*span&&values[v*w+u][0]>values[v*w+u][2]+12){
  muzzle(pair,span,u,v,w,h,values,tones,priority);
  return;
 }
 const dark=lum(values[v*w+u]);
 for(let dy=-step;dy<=0;dy++)for(let dx=dy;dx<=-dy;dx++){
  const i=(v+dy)*w+u+dx,p=values[i];
  if(!p||priority.has(i))continue;
  if(lum(p)<dark+12){
   tones[i]=[27,18,19];
  }else if(p[0]>p[1]+12){
   const mix=clamp((lum(p)-dark)/60,.25,.8);
   tones[i]=tones[i].map((c,k)=>c*(1-mix)+[244,145,128][k]*mix);
  }else continue;
  priority.set(i,10);
 }
}
function petQuantize(tones,priority,palette,n,max,roundEyes){
 const choices=Object.entries(palette).slice(0,n).map(([code,hex])=>({
  code,rgb:hex.slice(1).match(/../g).map(v=>parseInt(v,16)),weight:0,error:1
 }));
 function closest(rgb,pool){
  let best,score=Infinity;
  for(const c of pool){
   const d=difference(c.rgb,rgb);
   if(d<score){score=d;best=c}
  }
  return best;
 }
 for(let i=0;i<tones.length;i++)if(tones[i])closest(tones[i],choices).weight+=priority.get(i)||1;
 const pool=choices.filter(c=>c.weight);
 const keep=[];
 while(pool.length&&keep.length<max){
  const pick=pool.reduce((a,b)=>a.error*a.weight>=b.error*b.weight?a:b);
  keep.push(pick);
  pool.splice(pool.indexOf(pick),1);
  for(const c of pool)c.error=Math.min(c.error,difference(c.rgb,pick.rgb));
 }
 // Keep a small green iris from tinting unrelated warm fur after reduction.
 const fur=keep.filter(c=>c.rgb[1]-c.rgb[0]<12);
 return tones.map(t=>t?closest(t,fur.length&&t[1]<=t[0]+(roundEyes?8:0)?fur:keep).code:null);
}
// Remove only tiny disconnected fragments. Do not erase distinct subjects.
function petCleanup(cells,w,h){
 const groups=[],seen=new Uint8Array(cells.length);
 for(let i=0;i<cells.length;i++){
  if(!cells[i]||seen[i])continue;
  const q=[i];seen[i]=1;
  for(let j=0;j<q.length;j++)neighbors(q[j],w,h,k=>{
   if(!seen[k]&&cells[k]){seen[k]=1;q.push(k)}
  });
  groups.push(q);
 }
 groups.sort((a,b)=>b.length-a.length);
 for(const group of groups.slice(1))if(group.length<groups[0].length*.02)
  for(const i of group)cells[i]=null;
}
export function petProject(pixels,w,h,palette,options={}){
 const {name='萌宠',width=64,height=64,colors=24,palette:n=221,removeBackground=true,eyeLights=true,headOnly=false}=options;
 const data=new Uint8ClampedArray(pixels);
 const isolated=removeBackground&&isolate(data,w,h,options.chibi);
 const full={x:0,y:0,w,h};
 const subject=isolated?petBounds(data,w,h):full;
 if(!subject)return {error:'未找到主体，请尝试关闭去除边缘背景。'};
 const pair=findPetEyes(data,w,h,subject);
 // Clearing the background must never change framing. Only explicit head
 // mode may discard the body or tighten the transparent margins.
 const cropped=!!(headOnly&&pair);
 const box=cropped?petBounds(data,w,h,pair,!isolated&&removeBackground,options.chibi)||full:full;
 // Let a tall Q head fill out slightly at the cheeks, without changing the
 // original frame of a full-body shot or stretching an already wide face.
 const faceWidth=cropped&&options.chibi?Math.min(box.w*1.02,Math.max(box.w,box.h)):box.w;
 const ratio=Math.min(width/faceWidth,height/box.h);
 const cols=Math.max(1,Math.round(faceWidth*ratio)),rows=Math.max(1,Math.round(box.h*ratio));
 const values=samplePet(data,w,box,cols,rows);
 if(!values.some(Boolean))return {error:'未找到主体，请尝试关闭去除边缘背景。'};
 const level=options.correction??petV1.correction;
 const {tones:base,adjusted}=petLight(values,level);
 const tones=options.chibi?simplifyFur(base,cols,rows,adjusted?23*(correctionStrength[level]??1):0):base;
 const priority=new Map();
 if(options.chibi&&pair&&adjusted)portraitFur(pair,box,cols,rows,values,tones,correctionStrength[level]??1);
 const roundEyes=!!options.chibi&&roundPetEyes(data,w,pair,box,cols,rows,tones,priority,eyeLights);
 if(roundEyes)accentNose(pair,box,cols,rows,values,tones,priority);
 else petDetails(pair,box,cols,rows,values,tones,eyeLights,priority);
 const cells=petQuantize(tones,priority,palette,n,colors,roundEyes);
 if(isolated||cropped)petCleanup(cells,cols,rows);
 return {project:{format:'BDS',version:1,name,width:cols,height:rows,palette:n,cells},isolated,eyes:!!pair,cropped,adjusted,roundEyes};
}
