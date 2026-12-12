import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';

const originalFetch=globalThis.fetch;
globalThis.fetch=async path=>new Response(await readFile(new URL('../'+path,import.meta.url)));
const {project,simplifyOutline,outlineColorCounts,validate}=await import('../engine.js').finally(()=>{globalThis.fetch=originalFetch});

function sample(...rows){
 const codes={'.':null,B:'H7',W:'H2',R:'F13',Y:'A20'};
 return project('轮廓',rows[0].length,rows.length,221,[...rows.join('')].map(c=>codes[c]));
}

test('uses the most frequent exterior code, leaves a closed cutout and its rim intact',()=>{
 const original=sample('BRBBB','RWWWR','BW.WB','BWWWB','YBBBR');
 const copy=structuredClone(original);
 const result=simplifyOutline(original);
 assert.deepEqual(result,sample('BBBBB','BWWWB','BW.WB','BWWWB','BBBBB'));
 assert.deepEqual(original,copy);
 assert.deepEqual(validate(result),result);
 assert.deepEqual(simplifyOutline(result),result);
});

test('follows open notches, cropped canvas edges and disconnected pieces one layer deep',()=>{
 const source=sample('.........','.BBB.BBB.','.BRY.YRB.','.BRRYRRB.','.BBBRBBB.','........Y');
 const result=simplifyOutline(source);
 assert.deepEqual(result,sample('.........','.BBB.BBB.','.BRB.BRB.','.BRRBRRB.','.BBBBBBB.','........B'));
});

test('votes once per bead and uses the darker actual ink to break ties',()=>{
 const p=sample('BWWB');
 assert.deepEqual(simplifyOutline(p).cells,sample('BBBB').cells);
 p.inks={H7:'#eeeeee',H2:'#110000'};
 assert.deepEqual(simplifyOutline(p).cells,sample('WWWW').cells);
 assert.deepEqual(simplifyOutline(sample('B','W','W','W','B')).cells,Array(5).fill('H2'));
});

test('does not introduce colors on empty or already uniform contours',()=>{
 for(const input of [sample('...'),sample('Y'),sample('WWW','WRW','WWW')]){
  assert.deepEqual(simplifyOutline(input),input);
 }
});

test('tolerances increase within each family without chaining across a gradient',()=>{
 const p=project('渐变',9,1,221,['H6','H5','H4','H3','H6','H6','H5','F13','F13']);
 p.inks={H6:'#333333',H5:'#444444',H4:'#555555',H3:'#CCCCCC',F13:'#FF0000'};
 const original=structuredClone(p);
 const row=mode=>simplifyOutline(p,mode).cells;
 assert.deepEqual(outlineColorCounts(p),{low:4,medium:3,high:2});
 assert.deepEqual(row('low'),['H6','H6','H4','H3','H6','H6','H6','F13','F13']);
 assert.deepEqual(row('medium'),['H6','H6','H6','H3','H6','H6','H6','F13','F13']);
 assert.deepEqual(row('high'),['H6','H6','H6','H6','H6','H6','H6','F13','F13']);
 assert.deepEqual(row('most'),Array(9).fill('H6'));
 assert.deepEqual(row('most'),row());
 assert.deepEqual(p,original);
});

test('tolerance counts exclude internal colors and closed holes',()=>{
 const one={low:1,medium:1,high:1};
 assert.deepEqual(outlineColorCounts(sample('...')),{low:0,medium:0,high:0});
 assert.deepEqual(outlineColorCounts(sample('R')),one);
 assert.deepEqual(outlineColorCounts(sample('BBBBB','BWRYB','BY.RB','BRYWB','BBBBB')),one);
});

test('forced edges can add one swatch without sacrificing any interior color',()=>{
 const source=sample('RRRRR','RRYRR','RY.YR','RRYYR','RRRRR');
 for(const [mode,code] of [['black','H7'],['white','H2']]){
  const result=simplifyOutline(source,mode);
  assert.equal(new Set(result.cells.filter(Boolean)).size,3);
  for(const [i,cell] of result.cells.entries()){
   const border=i<5||i>=20||i%5===0||i%5===4;
   assert.equal(cell,border?code:source.cells[i]);
  }
  assert.deepEqual(validate(result),result);
  assert.deepEqual(simplifyOutline(sample('R'),mode).cells,[code]);
  assert.deepEqual(simplifyOutline(sample('..'),mode),sample('..'));
 }
});

test('all six modes preserve the original silhouette and the enclosed hole',()=>{
 const p=sample('..RRW..','.WRBRW.','.BY.YB.','.WRBRW.','..BRY..');
 for(const mode of ['low','medium','high','most','black','white']){
  const result=simplifyOutline(p,mode);
  assert.deepEqual(result.cells.map(Boolean),p.cells.map(Boolean));
  for(const i of [10,16,18,24])assert.equal(result.cells[i],p.cells[i]);
 }
});
