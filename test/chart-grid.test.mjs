import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';

const fetchPalette=globalThis.fetch;
globalThis.fetch=async path=>new Response(await readFile(new URL('../'+path,import.meta.url)));
const {detectChartGrid,projectFromChartPixels}=await import('../chart.js').finally(()=>{globalThis.fetch=fetchPalette});

function gridImage(cols,rows,step,major){
 const left=38,top=66,right=left+cols*step,bottom=top+rows*step;
 const width=right+43,height=bottom+86,data=new Uint8ClampedArray(width*height*4).fill(255);
 function paint(x,y,r,g,b){
  const i=(y*width+x)*4;
  data[i]=r;data[i+1]=g;data[i+2]=b;
 }
 for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
  const col=Math.floor((x-left)/step),row=Math.floor((y-top)/step);
  const vertical=(x-left)%step===0,horizontal=(y-top)%step===0;
  if(vertical||horizontal){
   const guide=x===right||y===bottom||(vertical&&col%major===0)||(horizontal&&row%major===0);
   if(guide)paint(x,y,103,118,144);else paint(x,y,192,203,213);
  }else if(col>cols*.18&&col<cols*.84&&row>rows*.16&&row<rows*.74){
   const shade=40+((col*row)%3)*20;
   paint(x,y,shade,shade-2,shade+13);
  }
 }
 return {width,height,data};
}

test('uses the fine lines when every third line is stronger',()=>{
 const {x,y}=detectChartGrid(gridImage(64,64,13,3));
 assert.deepEqual(x,{start:38,step:13,count:64});
 assert.deepEqual(y,{start:66,step:13,count:64});
});

test('keeps a rectangular grid with guides every fifth line',()=>{
 const {x,y,indexed}=detectChartGrid(gridImage(64,48,17,5));
 assert.deepEqual(x,{start:38,step:17,count:64});
 assert.deepEqual(y,{start:66,step:17,count:48});
 assert.equal(indexed,false);
});

// Strong identical lettering down a column used to displace the fitted grid.
function labeledChart(cols,rows,step,bands){
 const offset=bands?step:0,top=bands?Math.round(step*2.25):0;
 const width=cols*step+2*offset,height=top+rows*step+3*offset;
 const data=new Uint8ClampedArray(width*height*4).fill(255);
 for(let y=top-offset;y<top+rows*step+offset;y++)for(let x=0;x<width;x++){
  const cx=(x-offset)/step,cy=(y-top)/step;
  const u=cx-Math.floor(cx),v=cy-Math.floor(cy);
  const band=cx<0||cy<0||cx>=cols||cy>=rows;
  const blank=!band&&(cx<1||cy<2||cx>cols-2||cy>rows-1);
  let rgb;
  if(u===0||v===0)rgb=[194,194,194];
  else if(blank){
   const gray=(Math.floor(u*4)+Math.floor(v*4))%2?230:240;
   rgb=[gray,gray,gray];
  }else{
   const stroke=v>.26&&v<.74&&([.2,.42,.61,.8].some(k=>Math.abs(u-k)<.032)||Math.abs(v-.5)<.035&&u>.2&&u<.8);
   rgb=stroke?[10,10,10]:band?[228,242,255]:[255,217,147];
  }
  data.set(rgb,(y*width+x)*4);
 }
 return {width,height,data};
}

for(const [cols,rows,step,bands] of [[22,22,60,true],[31,17,37,true],[16,25,44,false],[27,19,24,false]]){
 test(`aligns repeated labels on a ${cols} × ${rows} ${bands?'indexed':'edge-cropped'} chart`,()=>{
  const {x,y,indexed}=detectChartGrid(labeledChart(cols,rows,step,bands));
  assert.deepEqual([x.count,y.count,indexed],[cols,rows,bands]);
  for(const [axis,origin] of [[x,bands?step:0],[y,bands?Math.round(step*2.25):0]]){
   assert.ok(Math.abs(axis.start-origin)<2);
   assert.ok(Math.abs(axis.start+axis.count*axis.step-origin-axis.count*step)<2);
  }
 });
}

// A small screenshot with a dark margin or a real, labeled black border.
// Draw the type by hand so the test does not depend on OS fonts or Canvas.
function smallSheet(realBorder){
 const cols=18,rows=20,pitch=21,width=cols*pitch,height=rows*pitch;
 const data=new Uint8ClampedArray(width*height*4);
 const letters={
  H:['#...#','#...#','#...#','#####','#...#','#...#','#...#'],
  5:['#####','#....','####.','....#','....#','#...#','.###.'],
  6:['..##.','.#...','#....','####.','#...#','#...#','.###.'],
  7:['#####','....#','...#.','..#..','..#..','.#...','.#...']
 };
 const cells=[];
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
  const edge=x===0||y===0||x===cols-1||y===rows-1;
  const code=edge?'H7':(x+y)%2?'H5':'H6';
  const margin=edge&&!realBorder;
  if(!margin)cells.push(code);
  const gray=edge?0:code==='H5'?70:44;
  const start=code==='H7'?5:2;
  for(let j=0;j<pitch;j++)for(let i=0;i<pitch;i++){
   const u=i-start,v=j-7;
   const ink=u>=0&&u<12&&letters[code[Math.floor(u/6)]][v]?.[u%6]==='#';
   const stamped=x===4&&y===4;
   const shade=margin?0:i===0||j===0?145:ink?255:stamped?68:gray;
   data.set([shade,shade,shade,255],((y*pitch+j)*width+x*pitch+i)*4);
  }
 }
 return {pixels:{width,height,data},cells};
}

for(const border of [false,true]){
 test(border?'retains labeled black beads around the perimeter':'excludes a solid screenshot frame and reads tiny left-aligned codes',()=>{
  const {pixels,cells}=smallSheet(border);
  const {project}=projectFromChartPixels(pixels,'小字');
  assert.deepEqual([project.width,project.height],border?[18,20]:[16,18]);
  assert.deepEqual(project.cells,cells);
 });
}

// Reproduce the format with tinted index bands and codes inside chips.
// Each of the two white beads and the empty paper has the same RGB.
function squareKeySheet(labeledCorners=false){
 const step=24,cols=24,rows=17,top=40,width=(cols+2)*step,height=top+(rows+1)*step+80;
 const data=new Uint8ClampedArray(width*height*4).fill(255),cells=[];
 const colors={H1:255,H2:255,H5:70,H7:1};
 const glyphs={H:[17,17,17,31,17,17,17],1:[4,12,4,4,4,4,14],2:[14,17,1,2,4,8,31],
  5:[31,16,30,1,1,17,14],7:[31,1,2,4,4,8,8]};
 function tile(left,y,size,fill,code,ink){
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
   const x=i-size/2+6,v=j-size/2+3;
   const printed=x>=0&&x<code.length*6&&glyphs[code[Math.floor(x/6)]][v]&(16>>(x%6));
   const gray=printed?ink:i===0||j===0?128:null;
   data.set(gray===null?fill:[gray,gray,gray],((y+j)*width+left+i)*4);
  }
 }
 for(let y=-1;y<=rows;y++)for(let x=-1;x<=cols;x++){
  const side=x===-1||x===cols,end=y===-1||y===rows;
  if(side||end){
   const text=side&&end&&!labeledCorners?'':labeledCorners?'H5':'12';
   tile((x+1)*step,top+y*step,step,[133,142,221],text,0);
  }else{
   const code=['H1','H2',null,'H5','H7'][(x+2*y)%5];
   cells.push(code);
   const shade=colors[code]??255;
   tile((x+1)*step,top+y*step,step,[shade,shade,shade],code??'',shade>100?0:255);
  }
 }
 const keyTop=top+(rows+1)*step+12;
 for(const [k,[code,shade]] of Object.entries(colors).entries()){
  const left=16+k*44;
  tile(left,keyTop,38,[shade,shade,shade],code,shade>100?0:255);
  for(let j=0;j<9;j++)for(let i=0;i<9;i++)data.set([0,0,0],((keyTop+44+j)*width+left+15+i)*4);
 }
 return {pixels:{width,height,data},cells,cols,rows};
}

test('reads a square legend and distinguishes identical whites from blank paper',()=>{
 const {pixels,cells,cols,rows}=squareKeySheet();
 const {project}=projectFromChartPixels(pixels,'白色');
 assert.deepEqual([project.width,project.height],[cols,rows]);
 assert.deepEqual(project.cells,cells);
 assert.equal(project.inks.H1,'#ffffff');
 assert.equal(project.inks.H2,'#ffffff');
});

test('keeps a colored perimeter when the corner beads have labels',()=>{
 const {pixels,cols,rows}=squareKeySheet(true);
 const {x,y}=detectChartGrid(pixels);
 assert.deepEqual([x.count,y.count],[cols+2,rows+2]);
});
