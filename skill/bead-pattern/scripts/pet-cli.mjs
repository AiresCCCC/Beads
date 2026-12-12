import {readFileSync} from 'node:fs';
import {petProject} from './pet.mjs';

const palette=JSON.parse(readFileSync(new URL('../assets/mard.json',import.meta.url),'utf8'));
const [w,h,width,height,colors,n,lights,headOnly]=process.argv.slice(2,10).map(Number);
const correction=process.argv[10];
const pixels=readFileSync(0);
if(pixels.length!==w*h*4)throw Error('Invalid RGBA dimensions');
const result=petProject(pixels,w,h,palette,{width,height,colors,palette:n,eyeLights:!!lights,headOnly:!!headOnly,correction,chibi:process.argv[11]==='1'});
process.stdout.write(JSON.stringify(result));
