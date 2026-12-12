import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {petProject,petV1} from '../skill/bead-pattern/scripts/pet.mjs';

const palette=JSON.parse(readFileSync(new URL('../skill/bead-pattern/assets/mard.json',import.meta.url)));
function raster(w,h,pixel){
 const data=new Uint8ClampedArray(w*h*4);
 for(let i=0;i<w*h;i++)data.set(pixel(i%w,Math.floor(i/w)),4*i);
 return data;
}

test('pet v1 uses the requested defaults and does not invent eyes on a dim silhouette',()=>{
 assert.equal(petV1.id,'pet-v1');
 assert.deepEqual([petV1.size,petV1.colors,petV1.palette,petV1.chibi],[64,24,221,false]);
 const data=raster(160,160,(x,y)=>Math.hypot(x-80,y-80)<60?[72,72,72,255]:[13,78+y%14,31,255]);
 const copy=data.slice();
 const {project:p,isolated,eyes}=petProject(data,160,160,palette);
 assert.equal(isolated,true);
 assert.equal(eyes,false);
 assert.deepEqual(copy,data);
 assert.deepEqual([p.width,p.height,p.palette],[64,64,221]);
 assert.equal(p.cells[0],null);
 const center=p.cells[32*64+32];
 assert.ok(parseInt(palette[center].slice(1,3),16)>72);
 assert.equal(new Set(p.cells.filter(Boolean)).size,1);
});

test('transparent margins, narrow canvases and low color limits work without an eye pair',()=>{
 const data=raster(128,128,(x,y)=>x>=32&&x<96&&y>=16&&y<112?[x,y,32,255]:[0,0,0,0]);
 for(const colors of [1,2,8]){
  const {project:p}=petProject(data,128,128,palette,{colors,width:40,height:48,palette:291});
  assert.deepEqual([p.width,p.height,p.palette],[40,40,291]);
  assert.equal(p.cells[0],null);
  assert.equal(p.cells.filter(Boolean).length,20*30);
  assert.ok(new Set(p.cells.filter(Boolean)).size<=colors);
 }
 const {project:p}=petProject(data,128,128,palette,{removeBackground:false,width:1,height:1});
 assert.ok(p.cells[0]);
 assert.ok(petProject(new Uint8Array(256),8,8,palette).error);
});

test('bright fur and saturated warm colors keep the original MARD swatches',()=>{
 const codes=['H2','A18','G10','H6','G4','F7','G16','H12'];
 const data=raster(80,80,x=>[...Buffer.from(palette[codes[Math.floor(x/10)]].slice(1),'hex'),255]);
 for(const correction of ['off','light','medium','strong']){
  const {project,adjusted,eyes,cropped}=petProject(data,80,80,palette,{removeBackground:false,headOnly:true,correction});
  assert.equal(adjusted,false);
  assert.equal(eyes,false);
  assert.equal(cropped,false);
  assert.deepEqual(codes.map((_,i)=>project.cells[i*8+4]),codes);
 }
});

test('correction levels lift dim neutral and yellow samples progressively without cumulative changes',()=>{
 assert.equal(petV1.correction,'light');
 for(const rgb of [[86,86,86],[111,106,91]]){
  const data=raster(48,48,()=>[...rgb,255]);
  const convert=correction=>petProject(data,48,48,palette,{removeBackground:false,correction});
  const levels=['off','light','medium','strong'].map(convert);
  assert.deepEqual(levels.map(l=>l.adjusted),[false,true,true,true]);
  const brightness=levels.map(({project})=>{
   const c=project.cells[0];
   const [r,g,b]=Buffer.from(palette[c].slice(1),'hex');
   return r*.3+g*.6+b*.1;
  });
  assert.ok(brightness.every((v,i)=>!i||v>brightness[i-1]));
  assert.deepEqual(convert(),levels[1]);
  assert.deepEqual(convert('off'),levels[0]);
 }
});

test('red fabric patches are not recolored as eyes or used to crop',()=>{
 const data=raster(240,200,(x,y)=>{
  const r=Math.hypot(Math.abs(x-120)-48,y-97);
  return r<12?[82,12,8,255]:r<20?[169,52,35,255]:[191,127,87,255];
 });
 const settings={removeBackground:false};
 const full=petProject(data,240,200,palette,settings);
 const head=petProject(data,240,200,palette,{...settings,headOnly:true});
 assert.equal(head.eyes,false);
 assert.equal(head.adjusted,false);
 assert.deepEqual(head.project,full.project);
 const chibi=petProject(data,240,200,palette,{...settings,headOnly:true,chibi:true});
 assert.equal(chibi.roundEyes,false);
 assert.equal(chibi.cropped,false);
 assert.equal(chibi.project.cells.includes('H2'),false);
});

test('pet chibi fits round eyes to the source and keeps blue and amber irises distinct',()=>{
 const data=raster(320,320,(x,y)=>{
  const d=Math.hypot(Math.abs(x-160)-56,y-150);
  if(d<11)return [16,15,13,255];
  if(d<19)return x<160?[73,144,181,255]:[183,126,65,255];
  if(d<23||Math.hypot(x-160,y-210)<12)return [32,24,22,255];
  return [237,222,205,255];
 });
 const run=options=>petProject(data,320,320,palette,{removeBackground:false,...options});
 const original=run({});
 const {roundEyes,project,adjusted,cropped}=run({chibi:true});
 assert.ok(roundEyes);
 assert.equal(cropped,false);
 assert.equal(adjusted,false);
 assert.deepEqual(run({chibi:true,correction:'strong'}).project,project);
 assert.deepEqual(run({chibi:false}),original);
 const {cells,width}=project;
 for(const cx of [21,43]){
  const eye=cells.filter((_,i)=>Math.abs(i%width-cx)<6&&Math.abs(Math.floor(i/width)-30)<6);
  assert.equal(eye.filter(c=>c==='H2').length,3);
  assert.ok(eye.includes('H16'));
  assert.ok(eye.some(c=>{
   const [r,g,b]=Buffer.from(palette[c].slice(1),'hex');
   return cx===21?b-r>45:r-b>70&&g>110;
  }));
 }
 assert.ok(!run({chibi:true,eyeLights:false}).project.cells.includes('H2'));
 assert.ok(!run({chibi:true,width:8,height:8}).roundEyes);
 for(const colors of [1,4,8,24]){
  const {project:p}=run({chibi:true,colors,width:32,height:32});
  assert.ok(new Set(p.cells).size<=colors);
  assert.ok(p.cells.every(c=>Object.keys(palette).slice(0,221).includes(c)));
 }
});
