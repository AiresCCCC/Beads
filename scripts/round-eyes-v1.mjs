// Called by test/round_eyes_v1.py. Pillow supplies the original
// RGBA samples on stdin, just as the browser's full-resolution canvas would.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

globalThis.fetch=async path=>new Response(readFileSync(new URL('../'+path,import.meta.url)));
const {convert,roundEyesV1:p}=await import('../engine.js');
assert.equal(p.id,'round-eyes-v1');
assert.deepEqual([p.palette,p.size,p.colors,p.removeBackground,p.chibi,p.eyeLights],
                 [221,64,24,true,true,true]);
const [width,height,size=p.size,colors=p.colors]=process.argv.slice(2,6).map(Number);
const chibi=p.chibi&&!process.argv.includes('--no-chibi');
const data=new Uint8ClampedArray(readFileSync(0));
assert.equal(data.length,width*height*4);
globalThis.document={createElement(tag){
 assert.equal(tag,'canvas');
 return {getContext:()=>({
  drawImage(){},
  getImageData(x,y,w,h){
   assert.deepEqual([x,y,w,h],[0,0,width,height]);
   return {data};
  }
 })};
}};
const result=convert({width,height},'v1',size,colors,p.palette,p.removeBackground,
                     ()=>p.eyeLights,()=>chibi,true);
process.stdout.write(JSON.stringify(result));
