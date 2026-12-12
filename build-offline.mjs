import {readFileSync,writeFileSync} from 'node:fs';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const asset=(path,mime)=>'data:'+mime+';base64,'+readFileSync(new URL(path,import.meta.url)).toString('base64');
const inline=s=>s.replace(/^import .*$/gm,'').replace(/^export /gm,'');
const engine=inline(read('engine.js')).replace(/await \(await fetch\('\.\/(skill\/bead-pattern\/assets\/[\w.-]+\.json)'\)\)\.json\(\)/g,(_,path)=>read(path));
if(engine.includes('await fetch('))throw Error('离线版仍有未嵌入的转换资源');
const art=inline(read('art.js')).replace(
 /fetch\('\.\/(examples\/[\w.-]+\.bds)(?:\?v=\d+)?'\)\.then\(response => response\.json\(\)\)/g,
 (_,path)=>read(path).trim()
);
if(art.includes('fetch('))throw Error('离线版仍有未嵌入的默认工程');
const pet='{\n'+inline(read('skill/bead-pattern/scripts/pet.mjs'))+'\nreturn {petV1,petProject};\n}';
const script=[engine,art,inline(read('chart.js')),'const {petV1,petProject}=(()=>'+pet+')();',inline(read('app.js'))].join('\n');
const css=read('styles.css').replace('hero.webp',asset('hero.webp','image/webp'));
const doc=read('index.html')
 .replaceAll('logo.svg',asset('logo.svg','image/svg+xml'))
 .replace(/<link rel="stylesheet" href="styles\.css(?:\?v=\d+)?">/,()=>'<style>'+css+'</style>')
 .replace(/<script type="module" src="app\.js(?:\?v=\d+)?"><\/script>/,()=>'<script type="module">\n'+script+'\n</script>')
 .replace('</body>',()=>'<!--\n'+read('skill/bead-pattern/assets/LICENSE.txt')+'\n--></body>');
if(process.argv.includes('--check')){
 if(read('豆格离线版.html')!==doc)throw Error('离线版与源码不一致，请执行 node build-offline.mjs');
}else writeFileSync(new URL('./豆格离线版.html',import.meta.url),doc);
