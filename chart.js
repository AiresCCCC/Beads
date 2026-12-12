import {codes,compareCodes,palette,validate} from './engine.js?v=5';

function chartPixels(image){
 const scale=Math.min(1,3600/Math.max(image.width,image.height));
 const canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(image.width*scale));
 canvas.height=Math.max(1,Math.round(image.height*scale));
 const g=canvas.getContext('2d',{willReadFrequently:true});
 g.imageSmoothingQuality='high';
 g.drawImage(image,0,0,canvas.width,canvas.height);
 return g.getImageData(0,0,canvas.width,canvas.height);
}

function gridScores({data,width,height}){
 const light=new Uint8Array(width*height);
 for(let i=0,j=0;i<light.length;i++,j+=4){
  const l=(data[j]*3+data[j+1]*6+data[j+2])/10;
  light[i]=255-(255-l)*data[j+3]/255;
 }
 const columns=new Float64Array(width),rows=new Float64Array(height);
 // A grid boundary is either a thin stroke or a change of fill. Limit the
 // impact of black text and require a continuous edge along the grid line.
 const edges=new Uint8Array(width*height);
 for(const stride of [1,width]){
  for(let y=2;y<height-2;y++)for(let x=2;x<width-2;x++){
   const i=y*width+x;
   const change=Math.abs(light[i-stride]-light[i+stride]);
   const a=light[i-2*stride],b=light[i+2*stride];
   const stroke=Math.max(light[i]-Math.max(a,b),Math.min(a,b)-light[i]);
   edges[i]=Math.min(24,Math.max(0,change-6))+Math.min(40,Math.max(0,2*stroke-6));
  }
  const along=stride===1?5*width:5;
  for(let y=5;y<height-5;y++)for(let x=5;x<width-5;x++){
   const i=y*width+x;
   const support=Math.min(edges[i-along],edges[i],edges[i+along]);
   if(stride===1)columns[x]+=support;else rows[y]+=support;
  }
 }
 return [columns,rows].map(scores=>{
  const floor=scores.reduce((sum,n)=>sum+n,0)/scores.length;
  return scores.map((n,i)=>Math.max(0,(n*2+(scores[i-1]||0)+(scores[i+1]||0))/4-floor));
 });
}

function gridSteps(axes){
 const max=Math.min(160,...axes.map(axis=>Math.floor(axis.length/3)));
 const powers=axes.map(axis=>axis.reduce((sum,n)=>sum+n*n,0)||1);
 const correlations=Array.from({length:max+2},(_,lag)=>axes.reduce((sum,axis,i)=>{
  let dot=0;
  for(let j=lag;j<axis.length;j++)dot+=axis[j]*axis[j-lag];
  return sum+dot/powers[i];
 },0));
 const peaks=[];
 for(let lag=8;lag<=max;lag++){
  const [left,center,right]=correlations.slice(lag-1,lag+2);
  if(center>left&&center>=right&&center>.28){
   const step=lag+(left-right)/(2*(left-2*center+right));
   peaks.push({step,score:center});
  }
 }
 return peaks.sort((a,b)=>b.score-a.score).slice(0,8);
}

function traceLines(scores,step){
 const peaks=[];
 const max=scores.reduce((best,n)=>Math.max(best,n),0);
 const threshold=max*.022,gap=6;
 for(let i=1;i<scores.length-1;i++){
  if(scores[i]>threshold&&scores[i]>scores[i-1]&&scores[i]>=scores[i+1])peaks.push(i);
 }
 const tolerance=Math.max(2.2,step*.10);
 let best;
 for(const seed of peaks){
  let chain=[],last=-3,weight=0;
  for(const peak of peaks){
   const index=Math.round((peak-seed)/step);
   if(Math.abs(peak-seed-index*step)>tolerance)continue;
   if(chain.length&&index-last>gap){
    consider(chain,weight);chain=[];weight=0;
   }
   if(chain.length&&index===last){
    if(scores[peak]>scores[chain.at(-1).peak]){
     weight+=scores[peak]-scores[chain.at(-1).peak];chain.at(-1).peak=peak;
    }
   }else{chain.push({index,peak});weight+=scores[peak];last=index}
  }
  consider(chain,weight);
 }
 function consider(chain,weight){
  if(chain.length<4)return;
  const count=chain.at(-1).index-chain[0].index;
  if(count>258||chain.length<(count+1)*.75)return;
  const quality=weight*chain.length/(count+1);
  if(!best||quality>best.quality)best={chain,quality,count};
 }
 if(!best)return null;
 const start=best.chain[0].index;
 const indices=best.chain.map(p=>p.index-start);
 const n=indices.length,mean=indices.reduce((sum,i)=>sum+i,0)/n;
 const meanPixel=best.chain.reduce((sum,p)=>sum+p.peak,0)/n;
 const slope=best.chain.reduce((sum,p,i)=>sum+(indices[i]-mean)*(p.peak-meanPixel),0)/indices.reduce((sum,i)=>sum+(i-mean)**2,0);
 let origin=meanPixel-slope*mean,count=best.count;
 // The edge detector needs a five-pixel margin. A tightly cropped sheet
 // may have a missing outer stroke exactly one pitch from the first peak.
 const margin=Math.min(6,slope*.22);
 if(Math.abs(origin-slope)<=margin){origin-=slope;count++}
 if(Math.abs(scores.length-origin-(count+1)*slope)<=margin)count++;
 return {start:origin,step:slope,count};
}

export function detectChartGrid(pixels){
 const axes=gridScores(pixels);
 let best;
 for(const {step,score} of gridSteps(axes)){
  if(best&&score<best.score*.69)break;
  const [x,y]=axes.map(axis=>traceLines(axis,step));
  if(x&&y&&Math.abs(x.step-y.step)<step*.09){
   const frame=coordinateFrame(pixels,x,y);
   let vertical=frame?.y??trimChartBands(pixels,y,x,false);
   let horizontal=frame?.x??trimChartBands(pixels,x,vertical,true);
   const indexed=frame?.indexed??(horizontal.count!==x.count||vertical.count!==y.count);
   if(!frame&&!indexed){vertical=trimWeakMargins(vertical,axes[1]);horizontal=trimWeakMargins(horizontal,axes[0])}
   if(horizontal.count<1||vertical.count<1||horizontal.count>256||vertical.count>256)continue;
   const grid={x:horizontal,y:vertical,indexed};
   if(indexed&&!best)return grid;
   // A strong guide line every few cells can win the autocorrelation. Use the
   // finer spacing when it fits the same phase and covers the same rectangle.
   if(!best||['x','y'].every(axis=>refinesAxis(grid[axis],best.grid[axis]))){
    best={grid,score:best?.score??score};
   }
  }
 }
 if(!best)throw Error('未识别到完整网格，请换用正面的图纸截图。');
 return trimSolidFrame(pixels,best.grid);
}

function coordinateFrame(pixels,x,y){
 if(x.count<5||y.count<5)return;
 const {data,width,height}=pixels;
 // A tinted strip can be missed at the image edge. Locate opposing pairs
 // by matching long stretches of the same background on all four sides.
 function band(axis,cross,col,index){
  const at=axis.start+axis.step*index;
  if(at<-.1*axis.step||at+.9*axis.step>(col?width:height))return null;
  const samples=[];
  for(let j=1;j<cross.count-1;j++)for(const offset of [.2,.8]){
   const a=Math.floor(at+offset*axis.step),b=Math.floor(cross.start+(j+.25)*cross.step);
   const i=(col?b*width+a:a*width+b)*4;
   if(data[i+3]>200)samples.push(data.subarray(i,i+3));
  }
  if(samples.length<6)return null;
  const median=[0,1,2].map(c=>samples.map(p=>p[c]).sort((a,b)=>a-b)[Math.floor(samples.length/2)]);
  // Pale blue headers use the existing partial-band detector below.
  if(Math.max(...median)-Math.min(...median)<35||samples.filter(c=>rgbDistance(c,median)<20).length<samples.length*.7)return null;
  return median;
 }
 const sides=(axis,cross,col)=>[[-1,0,1,2],[axis.count,axis.count-1,axis.count-2,axis.count-3]].map(options=>
  options.map(i=>({i,bg:band(axis,cross,col,i)})).filter(v=>v.bg));
 const edges=[...sides(x,y,true),...sides(y,x,false)];
 for(const entry of edges[0]){
  const matching=edges.map(side=>side.find(t=>rgbDistance(t.bg,entry.bg)<22));
  if(matching.some(p=>!p))continue;
  const [l,r,t,b]=matching.map(m=>m.i);
  if(r-l<3||b-t<3)continue;
  // Coordinate strips have empty corners. Preserve a real border of
  // identical colored beads when those cells have printed labels.
  const hasLabel=(col,row)=>labelInk(pixels,{x,y},{
   left:x.start+col*x.step,top:y.start+row*y.step,background:entry.bg
  },true,30);
  if([l,r].every(col=>[t,b].every(row=>hasLabel(col,row))))return {x,y,indexed:false};
  if(![l,r].every(col=>[.25,.5,.75].some(f=>hasLabel(col,Math.round(t+(b-t)*f)))))continue;
  const inner=(a,start,end)=>({...a,start:a.start+(start+1)*a.step,count:end-start-1});
  return {x:inner(x,l,r),y:inner(y,t,b),indexed:true};
 }
}

// An inferred outer cell can be a screenshot matte. Only remove a continuous
// dark frame with neither lettering nor grid strokes on any of its four sides.
function trimSolidFrame({data,width,height},grid){
 const {x,y}=grid;
 if(grid.indexed||x.count<5||y.count<5)return grid;
 const solid=(axis,cross,vertical,side)=>{
  const from=Math.ceil(axis.start+(side+.18)*axis.step),to=axis.start+(side+.82)*axis.step;
  for(let a=from;a<to;a+=Math.max(1,Math.floor(axis.step/12))){
   for(let b=Math.ceil(cross.start);b<cross.start+cross.count*cross.step;b++){
    const u=vertical?a:b,v=vertical?b:a;
    if(u<0||u>=width||v<0||v>=height)continue;
    const k=(v*width+u)*4;
    if(data[k+3]<160||Math.max(data[k],data[k+1],data[k+2])>48)return false;
   }
  }
  return true;
 };
 if(![0,x.count-1].every(i=>solid(x,y,true,i))||![0,y.count-1].every(i=>solid(y,x,false,i)))return grid;
 const inner=a=>({...a,start:a.start+a.step,count:a.count-2});
 return {...grid,x:inner(x),y:inner(y)};
}

function refinesAxis(fine,coarse){
 const ratio=coarse.step/fine.step,divisions=Math.round(ratio);
 const startDifference=(coarse.start-fine.start)/fine.step;
 const fineEnd=fine.start+fine.step*fine.count,coarseEnd=coarse.start+coarse.step*coarse.count;
 return divisions>=2&&divisions<=8&&Math.abs(ratio-divisions)<.09&&
  Math.abs(startDifference-Math.round(startDifference))<.34&&
  Math.abs(coarse.start-fine.start)<=coarse.step*1.25&&Math.abs(coarseEnd-fineEnd)<=coarse.step*1.25;
}

function trimWeakMargins(axis,scores){
 const strength=i=>{
  const p=Math.round(axis.start+i*axis.step),r=Math.max(2,Math.round(axis.step*.08));
  return Math.max(0,...scores.slice(Math.max(0,p-r),Math.max(0,p+r+1)));
 };
 if(axis.count<8)return axis;
 const boundary=(index,dir)=>{
  const pixel=axis.start+index*axis.step;
  if(pixel<=6||pixel>=scores.length-6)return index;
  let highest=strength(index);
  for(let offset=1;offset<=3;offset++){
   const next=index+offset*dir,value=strength(next);
   if(value>highest*3.4)return next;
   highest=Math.max(highest,value);
  }
  return index;
 };
 const first=boundary(0,1),last=boundary(axis.count,-1);
 return {...axis,start:axis.start+first*axis.step,count:last-first};
}

function trimChartBands(pixels,axis,cross,vertical){
 const {data,width,height}=pixels;
 const isBand=i=>[.21,.83].every(position=>{
  let blue=0,total=0;
  for(let n=0;n<cross.count;n++)for(const offset of [.20,.78]){
   const a=Math.floor(axis.start+(i+position)*axis.step);
   const b=Math.floor(cross.start+(n+offset)*cross.step);
   const x=vertical?a:b,y=vertical?b:a;
   if(x<0||y<0||x>=width||y>=height)continue;
   const k=(y*width+x)*4,r=data[k],g=data[k+1],b0=data[k+2];
   if(r>132&&b0-r>=13&&g-r>=5&&b0-g>=4)blue++;
   total++;
  }
  return total>0&&blue/total>.70;
 });
 let first=0,last=axis.count;
 for(let i=0;i<Math.min(3,axis.count-2);i++)if(isBand(i)){first=i+1;break}
 for(let i=axis.count-1;i>=Math.max(first+2,axis.count-3);i--)if(isBand(i)){last=i;break}
 return {...axis,start:axis.start+first*axis.step,count:last-first};
}

function swatchAt(pixels,grid,col,row){
 const {data,width,height}=pixels,{x,y}=grid;
 const size=Math.min(x.step,y.step);
 const left=x.start+col*x.step,top=y.start+row*y.step;
 const rgb=[[],[],[]];
 let opaque=0;
 for(const dy of [.15,.24,.76,.85])for(const dx of [.15,.24,.76,.85]){
  const px=Math.max(0,Math.min(width-1,Math.floor(left+dx*x.step)));
  const py=Math.max(0,Math.min(height-1,Math.floor(top+dy*y.step)));
  const i=(py*width+px)*4;
  opaque+=data[i+3]>=160;
  for(let ch=0;ch<3;ch++)rgb[ch].push(data[i+ch]);
 }
 if(opaque<8)return null;
 let exposed=null;
 if(!grid.indexed&&size<=36){
  const chroma=c=>Math.max(...c)-Math.min(...c);
  const points=rgb[0].map((_,i)=>rgb.map(c=>c[i])).sort((a,b)=>chroma(b)-chroma(a));
  if(Math.min(...points[13])>195&&chroma(points[2])-chroma(points[13])>32)exposed=points[1];
 }
 for(const values of rgb)values.sort((a,b)=>a-b);
 let background=rgb.map(values=>Math.round((values[7]+values[8])/2));
 // A translucent stamp can tint half of a dark cell. Retain the exposed dark base.
 if(Math.max(...background)<105&&Math.max(...rgb.map(values=>values[3]))<20)background=rgb.map(values=>values[3]);
 // White beads carry a dark centered code. The blank paper can have the same RGB values.
 if(Math.min(...background)>=220){
  let letters=0,total=0;
  const stride=Math.max(1,Math.floor(size/32));
  for(let py=Math.ceil(top+y.step*.25);py<top+y.step*.75;py+=stride){
   for(let px=Math.ceil(left+x.step*.14);px<left+x.step*.86;px+=stride){
    if(px<0||py<0||px>=width||py>=height)continue;
    const i=(py*width+px)*4;
    if(Math.max(data[i],data[i+1],data[i+2])<165&&data[i+3]>=160)letters++;
    total++;
   }
  }
  if(letters<Math.max(2,total*.022))return null;
 }
 return {background,left,top,exposed};
}

// Tiny printed labels lose strokes when thresholded and compared to large
// browser fonts. Retain fractional coverage and match each character separately.
const compactGlyphs={
 A:[4,10,10,17,31,17,17],B:[30,17,17,30,17,17,30],C:[15,17,16,16,16,17,14],
 D:[30,17,17,17,17,17,30],E:[31,16,16,30,16,16,31],F:[31,16,16,30,16,16,16],
 G:[15,17,16,23,17,17,15],H:[17,17,17,31,17,17,17],serifH:[27,17,17,31,17,17,27],openSix:[7,8,16,30,17,17,14],M:[17,27,21,21,17,17,17],
 P:[30,17,17,30,16,16,16],Q:[14,17,17,17,21,18,13],R:[30,17,17,30,20,18,17],
 T:[31,4,4,4,4,4,4],Y:[17,17,10,4,4,4,4],Z:[31,1,2,4,8,16,31],
 0:[14,17,17,17,17,17,14],1:[4,12,4,4,4,4,14],2:[14,17,1,2,4,8,31],
 3:[30,1,1,14,1,1,30],4:[2,6,10,18,31,2,2],5:[31,16,30,1,1,17,14],
 6:[14,16,30,17,17,17,14],7:[31,1,2,4,4,8,8],8:[14,17,17,14,17,17,14],9:[14,17,17,15,1,2,28],
 tallNine:[14,17,17,17,15,2,28],squareFour:[17,17,17,31,1,1,1]
};
function labelInk(pixels,grid,swatch,centered,minContrast){
 const {width,data}=pixels,{left,top,background}=swatch;
 const step=grid.x.step,h=grid.y.step;
 const [xMin,xMax,yMin,yMax]=centered?[.11,.9,.24,.79]:[.075,.94,.22,.82];
 const x0=Math.max(0,Math.ceil(left+step*xMin)),x1=Math.min(width,Math.floor(left+step*xMax)+1);
 const y0=Math.max(0,Math.ceil(top+h*yMin)),y1=Math.min(pixels.height,Math.floor(top+h*yMax)+1);
 const w=x1-x0,rows=y1-y0;
 if(w<4||rows<4)return null;
 const ink=new Float32Array(w*rows);
 const base=(background[0]+background[1]*2+background[2])*.25;
 let peak=0;
 for(let y=0;y<rows;y++)for(let x=0;x<w;x++){
  const i=((y0+y)*width+x0+x)*4;
  const d=Math.abs((data[i]+data[i+1]*2+data[i+2])*.25-base);
  ink[y*w+x]=d;peak=Math.max(peak,d);
 }
 if(peak<minContrast)return null;
 let l=w,r=-1,t=rows,b=-1;
 const threshold=peak*(centered ? .31 : .33);
 for(let y=0;y<rows;y++)for(let x=0;x<w;x++)if(ink[y*w+x]>threshold){
  l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
 }
 const gw=r-l+1,gh=b-t+1;
 if(gw<3||gh<3)return null;
 const at=(u,v)=>u<0||u>=w||v<0||v>=rows?0:ink[v*w+u];
 function sample(xx,yy){
  const px=Math.floor(xx),py=Math.floor(yy),dx=xx-px,dy=yy-py;
  return (((1-dx)*at(px,py)+dx*at(px+1,py))*(1-dy)+((1-dx)*at(px,py+1)+dx*at(px+1,py+1))*dy)/peak;
 }
 return {gw,gh,l,t,sample};
}

function compactLabel(pixels,grid,swatch,pixelFont=false){
 // In pixel-font charts, even dark blue and purple can use black text.
 const ink=labelInk(pixels,grid,swatch,false,pixelFont?21:45);
 if(!ink)return null;
 const {gw,gh,l,t,sample}=ink;
 if(gh<4||gh>9||gw/gh<1||gw/gh>4)return null;
 const scores={};
 for(const n of [2,3]){
  if(gw/gh/n<.49||gw/gh/n>1.25)continue;
  const chars=[];
  for(let ch=0;ch<n;ch++){
   const coverage=[];
   let norm=0;
   for(let y=0;y<7;y++)for(let x=0;x<5;x++){
    const xx=l+gw/2+(gw+1)*(ch+.5-n/2+(x-2)/5*0.85)/n-.5,yy=t+gh*(y+.5)/7-.5;
    const a=Math.max(0,sample(xx,yy)-.06);
    coverage.push(a);norm+=a*a;
   }
   const costs={};
   for(const [key,bitmap] of Object.entries(compactGlyphs)){
    let dot=0,mass=0;
    for(let i=0;i<35;i++)if(bitmap[Math.floor(i/5)]&(16>>(i%5))){dot+=coverage[i];mass++}
    costs[key]=1-dot/Math.sqrt(norm*mass||1);
   }
   costs.H=Math.min(costs.H,costs.serifH);costs[6]=Math.min(costs[6],costs.openSix);
   costs[9]=Math.min(costs[9],costs.tallNine);
   if(pixelFont){
    costs[4]=Math.min(costs[4],costs.squareFour);
    costs.coverage=coverage.map(a=>a/Math.sqrt(norm||1));
   }
   chars.push(costs);
  }
  scores[n]=chars;
 }
 return Object.keys(scores).length?{scores,aspect:gw/gh}:null;
}
function compactChoices(label,background,reference){
 const choices=[];
 for(const {code,rgb} of chartColors){
  const chars=label.scores[code.length];if(!chars)continue;
  const d=rgbDistance(rgb,background);
  const glyph=[...code].reduce((sum,c,i)=>sum+chars[i][c],0)/code.length;
  // Color is a stronger tie-breaker when the glyphs are blurred.
  const colorCost=Math.log1p(Math.min(d,85)/35)*.07+Math.max(0,d-85)*.00018;
  const blurCost=Math.max(0,glyph-.32)*Math.min(d/50,1.8)*1.15;
  const score=glyph+blurCost+Math.abs(label.aspect/code.length-.78)*.36+colorCost;
  choices.push({code,score:code===reference?score-.085:score});
 }
 return choices.sort((a,b)=>a.score-b.score).slice(0,48);
}

function printMask(pixels,grid,sw){
 const {width,data}=pixels,base=(sw.background[0]+2*sw.background[1]+sw.background[2])/4;
 const values=[];
 const light=(u,v)=>{
  const k=(Math.max(0,Math.min(pixels.height-1,v))*width+Math.max(0,Math.min(width-1,u)))*4;
  return (data[k]+2*data[k+1]+data[k+2])/4;
 };
 let norm=0;
 for(let y=0;y<12;y++)for(let x=0;x<22;x++){
  const px=sw.left+grid.x.step*(.08+.84*(x+.5)/22),py=sw.top+grid.y.step*(.28+.48*(y+.5)/12);
  const u=Math.floor(px),v=Math.floor(py),dx=px-u,dy=py-v;
  const lum=(1-dy)*((1-dx)*light(u,v)+dx*light(u+1,v))+dy*((1-dx)*light(u,v+1)+dx*light(u+1,v+1));
  const d=Math.max(0,Math.abs(lum-base)-24);
  values.push(d);norm+=d*d;
 }
 return values.map(v=>v/Math.sqrt(norm||1));
}
// A watermark changes the fill on part of a cell. Compare the printed
// strokes with clean examples of nearby colors before merging any groups.
function repairPrint(pixels,grid,groups){
 const common=groups.filter(g=>g.items.length>=6);
 if(!common.length||common.length>291)return groups;
 // Trust catalog RGB only on sheets where it independently explains most cells.
 const bases=new Map();
 for(const g of common){
  let distance=6;
  for(const c of chartColors){
   const d=rgbDistance(c.rgb,g.background);
   if(d<=distance){distance=d;bases.set(g,c.code)}
  }
 }
 const matches=[...bases.keys()];
 const size=list=>list.reduce((n,g)=>n+g.items.length,0);
 const calibrated=bases.size>=4&&size(matches)>.75*size(groups);
 if(calibrated)for(const [g,code] of bases)g.reference=code;
 const byCell=[];
 for(const group of common)for(const item of group.items)byCell[item.index]=group;
 const restored=new Map(groups.map(g=>[g,[]]));
 for(const group of common){
  const sum=new Float32Array(22*12);
  for(const item of group.items.slice(0,24)){
   const mask=printMask(pixels,grid,item.swatch);
   for(let i=0;i<mask.length;i++)sum[i]+=mask[i];
  }
  const norm=Math.hypot(...sum)||1;
  group.mask=sum.map(v=>v/norm);
 }
 for(const group of groups){
  const candidates=(calibrated?matches:common).filter(g=>rgbDistance(g.background,group.background)<50);
  for(const item of group.items){
   const {exposed}=item.swatch;
   if(exposed&&Math.min(...group.background)>175){
    // Only trust an exposed patch if other cells nearby confirm its hue.
    const votes=new Map(),cols=grid.x.count;
    for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++){
     const col=item.index%cols+x;
     if(col<0||col>=cols||(!x&&!y))continue;
     const neighbor=byCell[item.index+y*cols+x];
     if(!neighbor)continue;
     const gain=Math.max(...neighbor.background)/Math.max(...exposed);
     if(rgbDistance(exposed.map(v=>v*gain),neighbor.background)<32)votes.set(neighbor,(votes.get(neighbor)||0)+1);
    }
    const [local,count]=[...votes].sort((a,b)=>b[1]-a[1])[0]??[];
    if(count>=3){restored.get(local).push(item);continue}
   }
   let best=group,score=calibrated ? .89 : .985;
   if(candidates.some(g=>g!==group)){
    const mask=printMask(pixels,grid,item.swatch);
    for(const g of candidates){
     const similarity=mask.reduce((sum,v,i)=>sum+v*g.mask[i],0);
     if(similarity>score){score=similarity;best=g}
    }
   }
   restored.get(best).push(item);
  }
 }
 for(const [group,items] of restored)group.items=items;
 return groups.filter(g=>g.items.length);
}

const maskWidth=24,maskHeight=14;
function fitLabel(mask,width,height){
 let x0=width,x1=-1,y0=height,y1=-1,area=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(mask[y*width+x]){
  x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);area++;
 }
 const w=x1-x0+1,h=y1-y0+1;
 if(w<3||h<3||area<5||w/h>5.3||w/h<.75||area/(w*h)>.83)return null;
 const normal=new Uint8Array(maskWidth*maskHeight);
 let count=0;
 for(let y=0;y<maskHeight;y++)for(let x=0;x<maskWidth;x++){
  const px=x0+Math.floor((x+.5)*w/maskWidth),py=y0+Math.floor((y+.5)*h/maskHeight);
  const value=mask[py*width+px];normal[y*maskWidth+x]=value;count+=value;
 }
 return {normal,count,aspect:w/h};
}

function readLabel(pixels,grid,swatch){
 const {data,width,height}=pixels,{left,top,background}=swatch;
 const x0=Math.max(0,Math.ceil(left+grid.x.step*.095)),x1=Math.min(width,Math.floor(left+grid.x.step*.905)+1);
 const y0=Math.max(0,Math.ceil(top+grid.y.step*.23)),y1=Math.min(height,Math.floor(top+grid.y.step*.77)+1);
 const w=x1-x0,h=y1-y0;
 if(w<3||h<3)return [];
 const masks=[];
 for(const sign of [-1,1]){
  const mask=new Uint8Array(w*h);
  const colorful=Math.max(...background)-Math.min(...background)>35;
  const threshold=Math.max(24,Math.min(59,(sign>0?255-Math.max(...background):Math.min(...background))*.32));
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=((y0+y)*width+x0+x)*4;
   const red=sign*(data[i]-background[0]),green=sign*(data[i+1]-background[1]),blue=sign*(data[i+2]-background[2]);
   const delta=colorful?(red+green*2+blue)/4:Math.min(red,green,blue);
   if(delta>=threshold&&data[i+3]>=160)mask[y*w+x]=1;
  }
  const label=fitLabel(mask,w,h);
  if(label)masks.push(label);
 }
 return masks;
}

const chartColors=codes(291).map(code=>({code,rgb:palette[code].slice(1).match(/../g).map(v=>parseInt(v,16))}));
const chartFonts=['bold 25px Arial','25px Arial','bold 25px Consolas, monospace','bold 25px "Courier New", monospace','bold 25px Verdana','25px "Microsoft YaHei"','25px "Segoe UI"'];
let chartTemplates;
function labelTemplates(){
 if(chartTemplates)return chartTemplates;
 const canvas=document.createElement('canvas');canvas.width=92;canvas.height=40;
 const g=canvas.getContext('2d',{willReadFrequently:true});
 g.fillStyle='#000';g.textBaseline='middle';g.textAlign='center';
 chartTemplates=chartColors.slice().sort((a,b)=>compareCodes(a.code,b.code)).map(color=>{
  const shapes=[];
  for(const font of chartFonts){
   g.clearRect(0,0,canvas.width,canvas.height);g.font=font;g.fillText(color.code,46,20);
   const data=g.getImageData(0,0,canvas.width,canvas.height).data;
   const mask=Uint8Array.from({length:canvas.width*canvas.height},(_,i)=>+(data[i*4+3]>105));
   const shape=fitLabel(mask,canvas.width,canvas.height);
   if(shape)shapes.push(shape);
  }
  return {...color,shapes};
 });
 return chartTemplates;
}

const rgbDistance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
function compareLabels(a,b){
 let overlap=0;
 for(let i=0;i<a.normal.length;i++)overlap+=a.normal[i]&b.normal[i];
 return 1-2*overlap/(a.count+b.count)+Math.abs(Math.log(a.aspect/b.aspect))*.23;
}

function matchChoices(labels,background){
 const ranked=labelTemplates().map((template,rank)=>({template,rank,distance:rgbDistance(template.rgb,background)}));
 ranked.sort((a,b)=>a.distance-b.distance);
 const closest=ranked[0];
 if(!labels.length)return [{code:closest.template.code,rank:closest.rank,score:1}];
 const choices=[];
 for(const {template,rank,distance} of ranked){
  if(distance>closest.distance+66)break;
  let cost=1;
  for(const label of labels)for(const shape of template.shapes){
   cost=Math.min(cost,compareLabels(label,shape));
  }
  // MARD editions can differ substantially in RGB for the very same code.
  choices.push({code:template.code,rank,score:cost+distance/600});
 }
 return choices.sort((a,b)=>a.score-b.score);
}

function legendLabel(pixels,edge,cy,size,after){
 const {data,width}=pixels,top=Math.round(cy-size*.39),height=Math.round(size*.78);
 const start=after?edge+1:Math.max(0,Math.round(edge-size*2.3));
 const end=after?Math.min(width,Math.round(edge+size*2.65)):edge,w=end-start;
 if(w<4||top<0||top+height>=pixels.height)return null;
 const mask=new Uint8Array(w*height),ink=new Uint16Array(w);
 for(let y=0;y<height;y++)for(let x=0;x<w;x++){
  const i=((top+y)*width+start+x)*4;
  if(Math.max(data[i],data[i+1],data[i+2])<135){mask[y*w+x]=1;ink[x]++}
 }
 // The code is the first word next to the swatch, before the quantity.
 const direction=after?1:-1,near=after?0:w-1;
 let first=near;
 while(first>=0&&first<w&&!ink[first])first+=direction;
 if(first<0||first>=w||Math.abs(first-near)>size*.65)return null;
 let last=first,blank=0;
 for(let x=first;x>=0&&x<w;x+=direction){
  if(ink[x]){last=x;blank=0}else if(++blank>size*(after ? .17 : .20))break;
 }
 const left=Math.min(first,last),right=Math.max(first,last)+1;
 for(let y=0;y<height;y++){
  mask.fill(0,y*w,y*w+left);mask.fill(0,y*w+right,(y+1)*w);
 }
 return fitLabel(mask,w,height);
}

function chartLegend(pixels,grid){
 const {width,height,data}=pixels,size=grid.y.step;
 const start=grid.y.start+grid.y.count*size,found=[],compact=!grid.indexed;
 const pixel=(x,y)=>Array.from(data.subarray((y*width+x)*4,(y*width+x)*4+3));
 for(let y=Math.round(start+size*.85);y<Math.min(height-size*.6,start+size*7);y+=Math.max(2,Math.floor(size*.19))){
  for(let x=0;x<width;x+=Math.max(3,Math.floor(size*.19))){
   const bg=pixel(x,y);
   if(Math.min(...bg)>247)continue;
   let left=x,right=x;
   while(left>0&&x-left<size*2&&rgbDistance(bg,pixel(left-1,y))<21)left--;
   while(right<width-1&&right-x<size*2&&rgbDistance(bg,pixel(right+1,y))<21)right++;
   const low=compact ? .38 : .66,high=compact ? .78 : 1.46;
   if(right-left<size*low||right-left>size*high)continue;
   const middle=Math.floor((left+right)/2),offset=Math.round(size*(compact ? .12 : .24));
   if(rgbDistance(bg,pixel(middle,y-offset))>22||rgbDistance(bg,pixel(middle,y+offset))>22)continue;
   let a=y,b=y;
   while(a>0&&y-a<size*2&&rgbDistance(bg,pixel(middle,a-1))<24)a--;
   while(b<height-1&&b-y<size*2&&rgbDistance(bg,pixel(middle,b+1))<24)b++;
   if(b-a<size*low||b-a>size*(high+.09)||found.some(item=>Math.abs(item.x-middle)<size*.48&&Math.abs(item.y-y)<size*.48))continue;
   const cy=Math.round((a+b)/2),label=legendLabel(pixels,compact?right:left,cy,size,compact);
   if(!label)continue;
   const [match]=matchChoices([label],pixel(middle,cy));
   if(match.score<.40)found.push({...match,x:middle,y:cy,background:pixel(middle,cy),chipRatio:(b-a+1)/size});
  }
 }
 return found;
}

// A strip legend prints the code and count on a wide colored background.
// Locate each swatch by its longest uninterrupted run outside the grid.
function stripOrder(pixels,grid,groups){
 const {width,height,data}=pixels,step=grid.y.step;
 const start=Math.ceil(grid.y.start+(grid.y.count+(grid.indexed?1:0))*step);
 const matches=new Map();
 for(let y=start;y<Math.min(height,start+step*12);y+=Math.max(1,Math.floor(step*.07))){
  for(let x=0;x<width;){
   const left=x,i=(y*width+x++)*4,r=data[i],g=data[i+1],b=data[i+2];
   if(Math.min(r,g,b)>245)continue;
   while(x<width){
    const j=(y*width+x)*4;
    if(Math.abs(data[j]-r)+Math.abs(data[j+1]-g)+Math.abs(data[j+2]-b)>38)break;
    x++;
   }
   const length=x-left;
   if(length<step*1.45||length>step*12)continue;
   const mid=Math.floor(left+length*.8),k=(y*width+mid)*4;
   const color=data.subarray(k,k+3);
   let best=null,distance=11;
   for(const group of groups){
    const d=rgbDistance(color,group.background);
    if(d<distance){distance=d;best=group}
   }
   if(!best||matches.get(best)?.length>=length)continue;
   const same=py=>rgbDistance(color,data.subarray((py*width+mid)*4,(py*width+mid)*4+3))<22;
   let top=y,bottom=y;
   while(top>0&&y-top<length/2&&same(top-1))top--;
   while(bottom+1<height&&bottom-y<length/2&&same(bottom+1))bottom++;
   const h=bottom-top+1;
   if(length/h>=2.4&&length/h<=8)matches.set(best,{group:best,x:mid,y:(top+bottom)/2,length});
  }
 }
 return [...matches.values()].sort((a,b)=>Math.abs(a.y-b.y)<step*.2?a.x-b.x:a.y-b.y).map(f=>f.group);
}

// Only use the order when independent glyph matches support a code-sorted
// legend. Quantity-sorted and incomplete legends can still use normal OCR.
function orderedCodes(strips){
 const resolved=new Map();
 if(strips.length<4)return resolved;
 let paths=[{cost:0,rank:-1}];
 for(const group of strips){
  const next=[];
  for(const candidate of group.choices){
   const previous=paths.find(p=>p.rank<candidate.rank);
   if(previous&&candidate.score<=group.choices[0].score+.13){
    next.push({...candidate,cost:previous.cost+candidate.score,previous});
   }
  }
  if(!next.length)return resolved;
  paths=next.sort((a,b)=>a.cost-b.cost);
 }
 let path=paths[0],agree=0;
 for(const group of strips.slice().reverse()){
  if(path.code===group.choices[0].code)agree++;
  resolved.set(group,path.code);
  path=path.previous;
 }
 if(agree<strips.length*.7)resolved.clear();
 return resolved;
}

// In a crop with no legend, learn the initial letter from other clear
// labels of the same length and typeface on this sheet.
function sameInitial(a,b,length){
 let mismatch=0,ink=0;
 for(let i=0;i<a.normal.length;i++){
  if(i%maskWidth>=maskWidth*.9/length)continue;
  mismatch+=a.normal[i]^b.normal[i];
  ink+=a.normal[i]+b.normal[i];
 }
 return ink>15&&mismatch/ink<.18;
}

function resolveTies(groups){
 const used=new Map();
 const gap=g=>(g.choices[1]?.score??1)-g.choices[0].score;
 for(const group of groups.slice().sort((a,b)=>gap(b)-gap(a))){
  let code=group.votes[0].code;
  const near=group.choices.filter(c=>c.score<group.choices[0].score+.045);
  if(group.label&&gap(group)<.025){
   const supported=near.filter(c=>[...used].filter(([key,ref])=>
    key.length===c.code.length&&key[0]===c.code[0]&&ref.label&&gap(ref)>.025&&
    sameInitial(group.label,ref.label,key.length)).length>=2);
   if(new Set(supported.map(c=>c.code[0])).size===1)code=supported[0].code;
  }
  // Distinct fills occasionally vote for the same number. Keep the clearer
  // match and check the other label for a close, unused number.
  const same=used.get(code);
  if(same&&rgbDistance(group.background,same.background)>14&&gap(group)<.04){
   const alternative=near.find(c=>!used.has(c.code)&&c.code[0]===code[0]);
   if(alternative)code=alternative.code;
  }
  used.set(code,group);
  group.code=code;
 }
}

// Some legends put the identifier inside a square with the count below.
// The whitespace between quantities is visible even for nearly white chips.
function chipRow(pixels,grid){
 const {width,height,data}=pixels,step=grid.y.step;
 const start=Math.round(grid.y.start+(grid.y.count+1.1)*step);
 const bands=[];
 let run;
 for(let y=start;y<Math.min(height,start+step*6);y++){
  let hits=0;
  for(let x=0;x<width;x++)if(data[(y*width+x)*4+1]<166)hits++;
  if(hits>step*.8){
   if(!run){run={top:y};bands.push(run)}
   run.end=y+1;
  }else run=null;
 }
 for(let i=1;i<bands.length;i++){
  const bar=bands[i-1],nums=bands[i],size=bar.end-bar.top,h=nums.end-nums.top;
  if(size<step||size>step*2.3||h<step*.2||h>size*.45||nums.top-bar.end>step*.6)continue;
  const spans=[];
  for(let x=0;x<width;x++){
   let y=nums.top;
   while(y<nums.end&&data[(y*width+x)*4+1]>=160)y++;
   if(y===nums.end)continue;
   if(!spans.length||x-spans.at(-1).end>h*.45+1)spans.push({start:x});
   spans.at(-1).end=x;
  }
  if(spans.length<4||spans.length>chartColors.length)continue;
  const centers=spans.map(({start,end})=>(start+end)/2);
  const pitch=(centers.at(-1)-centers[0])/(centers.length-1);
  if(centers[0]<size*.3||centers.at(-1)+size*.3>=width)continue;
  if(pitch<size*.95||pitch>size*1.5||centers.some((x,i)=>Math.abs(x-centers[0]-pitch*i)>size*.13))continue;
  return centers.map(cx=>{
   const cy=(bar.top+bar.end-1)/2;
   const chipGrid={x:{step:size*.88},y:{step:size*.88}};
   const colors=[];
   for(const dy of [-.3,.3])for(const dx of [-.25,0,.25]){
    const k=(Math.round(cy+dy*size)*width+Math.round(cx+dx*size))*4;
    colors.push(data.subarray(k,k+3));
   }
   const background=[0,1,2].map(ch=>colors.map(p=>p[ch]).sort((a,b)=>a-b)[3]);
   const swatch={background,left:cx-size*.44,top:cy-size*.44};
   return {background,swatch,chipGrid};
  });
 }
 return [];
}

// Compare the actual type from the legend and cell at the same resolution.
// This also works for two white fills when RGB alone cannot separate them.
function chipMark(pixels,grid,swatch){
 const ink=labelInk(pixels,grid,swatch,true,30);
 if(!ink)return null;
 const {gw,gh,l,t,sample}=ink;
 const mask=new Float32Array(32*14);
 let sum=0;
 for(let j=0;j<14;j++)for(let i=0;i<32;i++){
  const value=Math.max(0,sample(l+gw*(i+.5)/32-.5,t+gh*(j+.5)/14-.5)-.12);
  sum+=value*value;mask[j*32+i]=value;
 }
 const norm=Math.sqrt(sum)||1;
 return {mask:mask.map(n=>n/norm),gw};
}
function markDiff(a,b){
 if(!a||!b)return .5;
 let dot=0;
 for(let i=0;i<a.mask.length;i++)dot+=a.mask[i]*b.mask[i];
 return 1-dot+Math.abs(Math.log(a.gw/b.gw))*.34;
}

// Exclude outliers above/below the print, trimming more on the side of
// the ink. A single channel can differ by just 2 or 3 between pale fills.
function chipFill(pixels,grid,sw){
 const rgb=[[],[],[]],{width,data}=pixels;
 for(const offset of [.15,.2,.25,.75,.8,.85]){
  const y=Math.floor(sw.top+offset*grid.y.step);
  for(let x=Math.ceil(sw.left+.14*grid.x.step);x<sw.left+.86*grid.x.step;x++){
   if(x<0||y<0||x>=width||y>=pixels.height)continue;
   const i=(y*width+x)*4;
   for(let c=0;c<3;c++)rgb[c].push(data[i+c]);
  }
 }
 const low=Math.min(...sw.background)>200 ? .35 : .2;
 return rgb.map(v=>{
  const middle=v.sort((a,b)=>a-b).slice(Math.floor(v.length*low),Math.ceil(v.length*(low+.5)));
  return middle.reduce((a,b)=>a+b)/middle.length;
 });
}

function readChipCodes(pixels,grid,chips){
 for(const chip of chips){
  const labels=[];
  for(let j=0;j<chip.items.length;j+=Math.ceil(chip.items.length/28)){
   const label=compactLabel(pixels,grid,chip.items[j].swatch,true);
   if(label)labels.push(label);
  }
  const key=compactLabel(pixels,chip.chipGrid,chip.swatch,true);
  // When the two digits have the same strokes, prefer a repeated digit.
  const pairs=[...labels,key].map(a=>a?.scores[3]).filter(Boolean);
  const repeat=pairs.reduce((sum,chars)=>sum+chars[1].coverage.reduce((s,a,i)=>s+a*chars[2].coverage[i],0),0)/(pairs.length||1);
  chip.choices=chartColors.map(({code,rgb},rank)=>{
   function score(label){
    const chars=label?.scores[code.length];
    if(!chars)return .6;
    const glyph=[...code].reduce((sum,s,i)=>sum+chars[i][s],0)/code.length;
    return chars[0][code[0]]*.32+glyph*.68+Math.abs(label.aspect/code.length-.78)*.24;
   }
   const body=labels.length?labels.reduce((sum,l)=>sum+score(l),0)/labels.length:score(key);
   const d=rgbDistance(chip.background,rgb);
   const cost=body*.65+score(key)*.35+Math.log1p(d/30)*.078-.102*Math.max(0,1-d/7);
   const repeated=code.length===3&&code[1]===code[2]&&repeat>.96;
   return {code,score:cost-(repeated ? .105 : 0),rank};
  }).sort((a,b)=>a.score-b.score);
 }
 return orderedCodes(chips);
}

function matchChips(pixels,grid,chips){
 for(const chip of chips){
  chip.mark=chipMark(pixels,chip.chipGrid,chip.swatch);
  chip.items=[];
  chip.samples=[];
 }
 const unsure=new Set(),pending=[];
 for(let index=0;index<grid.x.count*grid.y.count;index++){
  const swatch=swatchAt(pixels,grid,index%grid.x.count,Math.floor(index/grid.x.count));
  if(!swatch)continue;
  const ranked=chips.map(chip=>({chip,d:rgbDistance(chip.background,swatch.background)})).sort((a,b)=>a.d-b.d);
  const winner=ranked[0];
  // An incomplete legend must not force an unrelated color onto the chart.
  if(winner.d>42)return null;
  if(ranked[1].d-winner.d<16){
   const color=chipFill(pixels,grid,swatch),shape=chipMark(pixels,grid,swatch);
   const near=ranked.filter(m=>m.d<ranked[0].d+16);
   for(const m of near){
    m.glyph=markDiff(shape,m.chip.mark);
    m.cost=m.glyph+rgbDistance(color,m.chip.background)*.052;
   }
   const [first,second]=near.sort((a,b)=>a.cost-b.cost);
   if(second.cost-first.cost>.06)first.chip.samples.push(color);
   pending.push({index,swatch,color,near,hasMark:!!shape});
   continue;
  }
  if(winner.d>24)unsure.add(index);
  winner.chip.items.push({index,swatch});
 }
 // JPEG resampling can shift a legend chip by more than the difference
 // between two whites. Re-estimate the colors from clear cells on this sheet.
 for(const chip of chips){
  const samples=chip.samples;
  chip.center=samples.length<4?chip.background:
   [0,1,2].map(ch=>samples.map(rgb=>rgb[ch]).sort((a,b)=>a-b)[Math.floor(samples.length/2)]);
 }
 for(const {index,swatch,color,near,hasMark} of pending){
  for(const m of near)m.cost=m.glyph+rgbDistance(color,m.chip.center)*.064;
  const [first,second]=near.sort((a,b)=>a.cost-b.cost);
  if(!hasMark||!first.chip.mark||second.cost-first.cost<.012)unsure.add(index);
  first.chip.items.push({index,swatch});
 }
 if(chips.some(c=>!c.items.length))return null;
 const sorted=readChipCodes(pixels,grid,chips);
 const used=new Set();
 for(const chip of chips){
  const [first,second]=chip.choices;
  chip.code=sorted.get(chip)??first.code;
  if(used.has(chip.code))return null;
  used.add(chip.code);
  if((!sorted.size&&second.score-first.score<.015)||first.score>.53){
   for(const item of chip.items)unsure.add(item.index);
  }
 }
 return unsure.size;
}

export function chartProject(image,name){
 return projectFromChartPixels(chartPixels(image),name);
}

export function projectFromChartPixels(pixels,name){
 const grid=detectChartGrid(pixels);
 const width=grid.x.count,height=grid.y.count;
 const cells=new Array(width*height).fill(null),sourceColors=new Map();
 const chips=grid.indexed?chipRow(pixels,grid):[];
 const matched=chips.length?matchChips(pixels,grid,chips):null;
 if(matched!==null){
  for(const {code,items,background} of chips){
   for(const {index} of items)cells[index]=code;
   sourceColors.set(code,{hex:chartHex(background)});
  }
 }
 const uncertain=matched??readChartFills(pixels,grid,cells,sourceColors);
 const basicColors=new Set(codes(221)),paletteSize=cells.some(c=>c&&!basicColors.has(c))?291:221;
 const inks=Object.fromEntries([...sourceColors].map(([code,{hex}])=>[code,hex]));
 return {project:validate({format:'BDS',version:1,name,width,height,palette:paletteSize,cells,...(sourceColors.size&&{inks})}),uncertain};
}

function chartHex(rgb){
 return '#'+rgb.map(channel=>channel.toString(16).padStart(2,'0')).join('');
}

function readChartFills(pixels,grid,cells,sourceColors){
 const width=grid.x.count,height=grid.y.count;
 const legend=chartLegend(pixels,grid);
 const fills=[];
 for(let row=0;row<height;row++)for(let col=0;col<width;col++){
  const swatch=swatchAt(pixels,grid,col,row);
  if(!swatch)continue;
  // Allow JPEG bleed on near-white paper without merging similar colored fills.
  const minChannel=Math.min(...swatch.background);
  const tolerance=grid.indexed?(minChannel>220?16:12):
   (!legend.length&&grid.x.step<=36&&minChannel<205?10:6);
  let group=fills.find(g=>rgbDistance(g.background,swatch.background)<tolerance);
  if(!group){group={background:swatch.background,items:[]};fills.push(group)}
  group.items.push({swatch,index:row*width+col});
 }
 if(!fills.length)throw Error('图纸里没有识别到拼豆。');
 const strips=stripOrder(pixels,grid,fills);
 // Native exports use half-cell legend chips and proportional labels, even
 // when resizing has made them as small as the fixed-width screenshot type.
 const smallPrint=!grid.indexed&&legend.every(l=>l.chipRatio>.6)&&strips.length<4&&grid.x.step<=36;
 const groups=smallPrint?repairPrint(pixels,grid,fills):fills;
 let uncertain=0;
 for(const group of groups){
  const clean=smallPrint?group.items.filter(i=>!i.swatch.exposed):group.items;
  const evidence=clean.length>=3?clean:group.items;
  const votes=new Map(),scores=new Map(),count=evidence.length;
  const step=Math.max(1,Math.floor(count/16));
  let samples=0;
  for(let i=0;i<count;i+=step){
   const swatch=evidence[i].swatch;
   const compact=smallPrint&&compactLabel(pixels,grid,swatch);
   const labels=compact?[]:readLabel(pixels,grid,swatch);
   if(labels.length===1)group.label??=labels[0];
   const choices=compact?compactChoices(compact,swatch.background,group.reference):matchChoices(labels,swatch.background);
   const [{code,score}]=choices;
   for(const choice of choices){
    if(!scores.has(choice.code))scores.set(choice.code,{...choice,score:0});
    scores.get(choice.code).score+=choice.score-1;
   }
   if(!votes.has(code))votes.set(code,{code,weight:0,hits:0,cost:0});
   const vote=votes.get(code);
   vote.weight+=Math.max(.04,1-score)**2;vote.hits++;vote.cost+=score;samples++;
  }
  group.choices=[...scores.values()].map(choice=>({...choice,score:1+choice.score/samples})).sort((a,b)=>a.score-b.score);
  group.votes=[...votes.values()].sort((a,b)=>b.weight-a.weight);
  group.samples=samples;
 }
 const sorted=orderedCodes(strips);
 if(!sorted.size&&!legend.length)resolveTies(groups);
 for(const group of groups){
  const [winner,runner]=group.votes,count=group.items.length,samples=group.samples;
  const key=legend.map(entry=>({entry,distance:rgbDistance(entry.background,group.background)})).sort((a,b)=>a.distance-b.distance)[0];
  const strong=winner.hits/samples>=.6&&winner.cost/winner.hits<.19;
  // A legend code can lose a narrow digit. Clear repeated labels in the grid win.
  const useLegend=key&&key.distance<=17&&key.entry.score<.32&&(!strong||key.entry.code===winner.code);
  const consensus=smallPrint&&group.choices[0].score>.36?group.choices[0].code:group.code??winner.code;
  const code=sorted.get(group)??(useLegend?key.entry.code:consensus);
  const close=group.choices.length>1&&group.choices[1].score-group.choices[0].score<.01;
  if(!useLegend&&!sorted.has(group)&&(close||code!==winner.code||winner.weight<.11||runner&&runner.weight>.65*winner.weight))uncertain+=count;
  for(const {index} of group.items)cells[index]=code;
  if((smallPrint||sorted.has(group)||(!grid.indexed&&legend.length))&&count>(sourceColors.get(code)?.count??0)){
   const fill=smallPrint?[0,1,2].map(ch=>{
    const values=group.items.map(i=>i.swatch.background[ch]).sort((a,b)=>a-b);
    return values[Math.floor(values.length/2)];
   }):group.background;
   sourceColors.set(code,{count,hex:chartHex(fill)});
  }
 }
 return uncertain;
}
