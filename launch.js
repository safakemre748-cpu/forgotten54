import {spawn} from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('../',import.meta.url));
const open=url=>spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true,stdio:'ignore'}).unref();
const port=Number(process.env.PORT||3000);
const url='http://localhost:'+port;
function launch(){
 const child=spawn(process.execPath,[path.join(dir,'server','index.js')],{cwd:dir,stdio:['inherit','pipe','inherit'],env:process.env});
 let opened=false;child.stdout.on('data',b=>{process.stdout.write(b);if(!opened&&String(b).includes('The Forgotten')){opened=true;open(url);}});
 child.on('exit',code=>process.exitCode=code||0);process.on('SIGINT',()=>child.kill());
}
const check=http.get(url+'/health',res=>{let body='';res.on('data',c=>body+=c);res.on('end',()=>{
 if(res.statusCode===200&&body.includes('"game":"the-forgotten"')){open(url);console.log(url);return;}
 launch();
});});check.setTimeout(800,()=>check.destroy());check.on('error',launch);

