import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';

const originalFetch=globalThis.fetch;
globalThis.fetch=async path=>new Response(await readFile(new URL('../'+path,import.meta.url)));
const {fusedPreview}=await import('../engine.js').finally(()=>{globalThis.fetch=originalFetch});

// Capture the same RGBA buffer used for the preview and transparent PNG.
function render(rows,inks){
 const cells=rows.join('').split('').map(c=>({'.':null,'#':'H7',W:'H2',B:'C3'})[c]);
 const p={width:rows[0].length,height:rows.length,cells,inks};
 const before=structuredClone(p);
 let result;
 const canvas={getContext:()=>({
  createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),
  putImageData:image=>{result=image}
 })};
 const visible=fusedPreview(canvas,p);
 assert.deepEqual(p,before);
 assert.equal(visible,!!result);
 if(!visible)return null;
 const {width,height,data}=result;
 const alpha=(x,y)=>data[(y*width+x)*4+3];
 for(let x=0;x<width;x++)assert.equal(alpha(x,0)+alpha(x,height-1),0);
 for(let y=0;y<height;y++)assert.equal(alpha(0,y)+alpha(width-1,y),0);
 return {width,height,data,alpha};
}

test('a cropped solitary bead extends beyond its square and is round',()=>{
 assert.equal(render(['...']),null);
 const {width,height,alpha}=render(['.....','..#..','.....']);
 assert.equal(width,height);
 const mid=width/2;
 assert.equal(alpha(mid,mid),255);
 assert.equal(alpha(mid,Math.floor(width*.1)),255);
 assert.equal(alpha(Math.floor(width*.1),Math.floor(width*.1)),0);
});

test('a free tip spreads farther than a straight outside edge',()=>{
 const {alpha,width}=render(['...#...','#######','#######']);
 const pitch=width/8;
 const extent=(x,start)=>{
  let y=start;
  while(y>0&&alpha(x,y-1)>127)y--;
  return start-y;
 };
 const tip=extent(pitch*4,pitch/2),edge=extent(pitch*2,pitch*1.5);
 assert.ok(edge>pitch*.15&&tip>edge+pitch*.07);
});

test('a square of custom ink keeps all four inner corners and no seams open',()=>{
 const {alpha,width,data}=render(['WWW','WBW','WWW'],{C3:'#1010ed'});
 const pitch=width/4;
 for(let x=pitch;x<3*pitch;x++)for(let y=pitch;y<3*pitch;y++)assert.equal(alpha(x,y),255);
 for(const x of [1.58,2.42])for(const y of [1.58,2.42]){
  const i=(Math.round(y*pitch)*width+Math.round(x*pitch))*4;
  assert.ok(data[i+2]>data[i]+90);
 }
});

test('enclosed cutouts stay transparent and separate beads do not bridge a gap',()=>{
 const {alpha,width}=render(['###.#','#.#.#','###.#']);
 const pitch=width/6;
 for(let y=pitch*1.5;y<pitch*2.5;y++)for(let x=pitch*1.5;x<pitch*2.5;x++)assert.equal(alpha(x,y),0);
 for(let y=pitch;y<=3*pitch;y++)assert.equal(alpha(4*pitch,y),0);
});

test('the padded maximum project fits within the PNG size limit',()=>{
 const {width,height}=render(Array(256).fill('W'.repeat(256)));
 assert.equal(width,height);
 assert.ok(width<=3072);
});
