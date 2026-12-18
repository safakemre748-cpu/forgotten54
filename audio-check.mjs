// Optional real-browser check. Node 22+: node tools/audio-check.mjs /path/to/chrome
// The browser must use a synthetic microphone and an isolated temporary profile.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const publicPath = fileURLToPath(new URL('../public/',import.meta.url));
const audioPath = path.join(publicPath,'assets','audio');
const names = (await readdir(audioPath)).filter(n => n.endsWith('.wav'));
assert.equal(names.length,19);
for (const name of names) {
  const data = await readFile(path.join(audioPath,name));
  assert.equal(data.toString('ascii',0,4),'RIFF');
  assert.equal(data.readUInt32LE(4),data.length-8);
  assert.equal(data.readUInt16LE(20),1);
  assert.equal(data.readUInt16LE(22),1);
  assert.equal(data.readUInt32LE(24),22050);
  assert.equal(data.readUInt16LE(34),16);
  assert.equal(data.readUInt32LE(40),data.length-44);
  let energy = 0, peak = 0;
  for (let i = 44; i < data.length; i += 2) {
    const v = data.readInt16LE(i) / 32768;
    energy += v*v; peak = Math.max(peak,Math.abs(v));
  }
  assert(energy > .05 && peak > .2 && peak < .9,name);
}
console.log('Verified ' + names.length + ' original PCM waveforms.');
const binary = process.argv[2] || process.env.CHROME_PATH;
if (!binary) process.exit(0);
const profile = await mkdtemp(path.join(os.tmpdir(),'forgotten-audio-'));
const page = `<!doctype html><meta charset="utf-8"><body><script type="module">
import { Soundscape } from '/audio.js';
import { Voice } from '/voice.js';
window.ICE_SERVERS = [];
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
const until = async (test,desc) => {
  for(let i=0;i<120;i++) { if (test()) return; await sleep(100); }
  throw Error(desc);
};
const assert = (test,desc) => {if(!test) throw Error(desc)};
try {
  const scene = new Soundscape();
  assert(await scene.unlock(),'AudioContext resume');
  assert(scene.buffers.size === 19,'decoded sound bank');
  scene.listener({x:1,y:2,z:3,yaw:.3});
  scene.tick({dt:.016,speed:3,running:true,stamina:.5,danger:.9,roomSize:10});
  scene.play('door',{x:4,y:1,z:8});
  assert(scene.stems.size === 2,'environment loops');
  scene.dispose();
  const roster=[{id:'a',x:0,z:0},{id:'b',x:1,z:1}];
  const users={},status=[],errors=[];
  for (const id of ['a','b']) {
    users[id] = new Voice((to,data)=>setTimeout(()=>users[to].signal(id,data).catch(e=>errors.push(e.message)),0),
      line=>status.push(line));
    users[id].setRoster(id,roster);
  }
  const allow = users.a.press();
  users.a.release();
  assert(await allow,'first permission');
  assert(!users.a.stream.getAudioTracks()[0].enabled,'released during permission');
  assert(await users.b.press(),'second permission');
  assert(await users.a.press(),'push to talk');
  await until(()=> users.a.peers.get('b')?.pc.connectionState==='connected' &&
    users.b.peers.get('a')?.pc.connectionState==='connected','ICE/DTLS peers connected');
  await until(()=>users.a.peers.get('b')?.input && users.b.peers.get('a')?.input,'incoming streams');
  await until(()=>users.a.peers.get('b').gain.gain.value>.7,'nearby voice attenuation');
  const receiver = users.a.peers.get('b').pc.getReceivers()[0];
  let packets=0;
  for(let i=0;i<30 && !packets;i++) {
    const stats=await receiver.getStats();
    stats.forEach(report=>{if(report.type==='inbound-rtp') packets=report.packetsReceived || 0});
    if(!packets) await sleep(100);
  }
  assert(packets>0,'real inbound audio packets');
  users.a.setRoster('a',[roster[0],{id:'b',x:42,z:0}]);
  await until(()=>users.a.peers.get('b').gain.gain.value<.01,'out-of-range mute');
  users.b.release();
  assert(!users.b.stream.getAudioTracks()[0].enabled,'push-to-talk release');
  const track = users.a.stream.getTracks()[0];
  users.a.close(); users.b.close();
  assert(track.readyState==='ended','microphone disposed');
  assert(!errors.length,errors.join(', '));
  window.result = {ok:true,decoded:19,webRTC:'connected',inboundAudioPackets:packets};
} catch (e) {window.result={ok:false,error:e.stack||e.message}}
</script></body>`;
const server = http.createServer(async (req,res) => {
  try {
    if (req.url === '/') {res.setHeader('Content-Type','text/html');res.end(page);return;}
    const name = req.url.slice(1);
    const allowed = ['audio.js','voice.js'].includes(name) ||
      names.some(file => 'assets/audio/'+file === name);
    if (!allowed) {res.writeHead(404).end();return;}
    res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript':'audio/wav');
    res.end(await readFile(path.join(publicPath,name)));
  } catch {res.writeHead(500).end();}
});
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
const port = server.address().port;
const child = spawn(binary,['--headless=new','--disable-gpu','--no-first-run',
  '--disable-component-update','--disable-background-networking','--disable-extensions',
  '--autoplay-policy=no-user-gesture-required','--use-fake-device-for-media-stream',
  '--use-fake-ui-for-media-stream','--remote-debugging-port=0','--user-data-dir='+profile,
  'http://127.0.0.1:'+port+'/'],{stdio:'ignore',windowsHide:true});
let childError, socket;
child.on('error',e=>{childError=e});
try {
  let debugPort;
  for(let i=0;i<120;i++) {
    if(childError) throw childError;
    if(child.exitCode!==null) throw Error('Chromium exited with '+child.exitCode);
    try {debugPort=Number((await readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]);} catch {}
    if(debugPort) break;
    await sleep(125);
  }
  assert(debugPort,'Chrome remote debugging port');
  const pages=await (await fetch('http://127.0.0.1:'+debugPort+'/json/list')).json();
  const tab=pages.find(v=>v.type==='page' && v.url.startsWith('http://127.0.0.1:'+port));
  assert(tab,'test tab');
  socket=new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  const pending=new Map();
  socket.onmessage=event=>{
    const data=JSON.parse(event.data);
    if (pending.has(data.id)) {pending.get(data.id)(data);pending.delete(data.id);}
  };
  let next=0, result;
  for(let i=0;i<180 && !result;i++) {
    const id=++next;
    const response=new Promise(resolve=>pending.set(id,resolve));
    socket.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression:'window.result',returnByValue:true}}));
    result=(await response).result?.result?.value;
    if(!result) await sleep(200);
  }
  assert(result?.ok,result?.error || 'Timed out waiting for audio test');
  console.log('Verified audio in Chromium:',JSON.stringify(result));
} finally {
  if(socket?.readyState===1) {
    socket.send(JSON.stringify({id:9999,method:'Browser.close'}));
    socket.close();
  }
  for(let i=0;i<30 && child.exitCode===null && !childError;i++) await sleep(100);
  if(child.exitCode===null && !childError) child.kill();
  server.closeAllConnections(); server.close();
  if(path.resolve(path.dirname(profile))===path.resolve(os.tmpdir()) &&
    /^forgotten-audio-[A-Za-z0-9]+$/.test(path.basename(profile))) {
    await rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:150});
  }
}
