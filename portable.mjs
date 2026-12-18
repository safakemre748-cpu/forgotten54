import {readFile,readdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const source=file=>readFile(path.join(root,file),'utf8');
const entries=await readdir(path.join(root,'public'),{recursive:true});
const assets={},imports={};
const asModule=js=>'data:text/javascript;base64,'+Buffer.from(js).toString('base64');
const mime={'.glb':'model/gltf-binary','.wav':'audio/wav','.jpg':'image/jpeg','.png':'image/png'};
const modules=entries.filter(f=>f.endsWith('.js')).map(f=>'public/'+f.replaceAll('\\','/'));
modules.push('server/game.js','tools/solo.js');
const moduleName=id=>'forgotten/'+id;
for(const file of modules){
  const raw=await source(file);
  // Preserve browser ES modules. A data URL has no directory for relative imports.
  const code=raw.replace(/(['"])(\.\.?\/[a-zA-Z0-9_./-]+\.js)\1/g,(text,quote,specifier)=>{
    const id=path.posix.normalize(path.posix.join(path.posix.dirname(file),specifier));
    return modules.includes(id)?quote+moduleName(id)+quote:text;
  });
  imports[moduleName(file)]=asModule(code);
}
imports.three=imports[moduleName('public/vendor/three.module.min.js')];
for(const suffix of ['loaders/GLTFLoader.js','objects/Reflector.js']){
  imports['three/addons/'+suffix]=imports[moduleName('public/vendor/'+suffix)];
}
imports['node:crypto']=asModule(`
  export function randomInt(min,max){
    if(max===undefined){max=min;min=0;}
    const word=crypto.getRandomValues(new Uint32Array(1))[0];
    return min+Math.floor(word/4294967296*(max-min));
  }
  export function randomUUID(){
    return Array.from(crypto.getRandomValues(new Uint32Array(4)),word=>word.toString(16).padStart(8,'0')).join('');
  }
`);
for(const entry of entries){
  const file=entry.replaceAll('\\','/');
  if(!file.startsWith('assets/'))continue;
  const type=mime[path.extname(file)];
  if(!type||file==='assets/locations.png'||file==='assets/hospital.png')continue;
  const buffer=await readFile(path.join(root,'public',file));
  assets[file.slice(7)]={type,bytes:buffer.toString('base64')};
}
const style=(await source('public/style.css')).replace("url('/assets/hospital.jpg')","none");
const license=await source('public/vendor/LICENSE');
const bootstrap=`<script>
  globalThis.forgottenAssets=Object.create(null);
  for(const [file,asset] of Object.entries(${JSON.stringify(assets)})){
    const raw=atob(asset.bytes),bytes=new Uint8Array(raw.length);
    for(let i=0;i<bytes.length;i++)bytes[i]=raw.charCodeAt(i);
    globalThis.forgottenAssets[file]=URL.createObjectURL(new Blob([bytes],{type:asset.type}));
  }
</script>
<script type="module">
  import {startSolo} from 'forgotten/tools/solo.js';
  globalThis.forgottenSolo=startSolo;
  await import('forgotten/public/app.js');
</script>`;
const html=(await source('public/index.html'))
  .replace('<link rel="stylesheet" href="/style.css">',()=>'<style>'+style+'</style>')
  .replace(/<script type="importmap">.*?<\/script>/,()=>'<script type="importmap">'+JSON.stringify({imports})+'</script>')
  .replace('<script type="module" src="/app.js"></script>',()=>bootstrap)
  .replace('</head>',()=>'\n<!--\n'+license+'\n-->\n</head>');
const output=process.argv[2]||path.join(root,'The-Forgotten-1.2.html');
await writeFile(output,html,'utf8');
console.log('Tek oyunculu HTML oluşturuldu. '+output);

