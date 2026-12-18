import http from 'node:http';
import {networkInterfaces} from 'node:os';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHmac,randomBytes,randomInt,randomUUID,timingSafeEqual } from 'node:crypto';
import { createRequire } from 'node:module';
import { Match } from './game.js';
import { MAPS } from '../public/maps.js';
import { DIFFICULTIES,clamp } from '../public/rules.js';

const require=createRequire(import.meta.url);
let ws;try{ws=require('ws');}catch{ws=require('../vendor/ws');}
const {WebSocketServer,WebSocket}=ws;
const root=fileURLToPath(new URL('../public/',import.meta.url)),rooms=new Map(),key=randomBytes(32);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.glb':'model/gltf-binary','.bin':'application/octet-stream','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.wav':'audio/wav','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8','.svg':'image/svg+xml'};
const clean=(v,n)=>String(v??'').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,n);
const digest=x=>createHmac('sha256',key).update(x).digest();
const ice=()=>{try{return JSON.parse(process.env.ICE_SERVERS_JSON||'null')||[{urls:'stun:stun.l.google.com:19302'}];}catch{return [];}};
const server=http.createServer(async(req,res)=>{
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405).end();return;}
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://local').pathname);
    if(pathname==='/api/local-invite'){
      const local=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
      const addresses=[];
      if(local){
        for(const [name,entries] of Object.entries(networkInterfaces())){
          for(const nic of entries||[]){
            if(nic.family!=='IPv4'||nic.internal||nic.address.startsWith('169.254.'))continue;
            if(!/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(nic.address))continue;
            addresses.push({name,host:nic.address});
          }
        }
      }
      res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(addresses));return;
    }
    if(pathname==='/health'||pathname==='/api/ice'){
      res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(pathname==='/health'?{ok:true,game:'the-forgotten'}:{iceServers:ice()}));return;
    }
    const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    if(!file.startsWith(path.resolve(root)+path.sep)){res.writeHead(403).end();return;}
    const meta=await stat(file);if(!meta.isFile()){res.writeHead(404).end();return;}
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':meta.size,'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache','Referrer-Policy':'same-origin','Permissions-Policy':'camera=(), microphone=(self)'});
    if(req.method==='HEAD')res.end();else createReadStream(file).on('error',()=>res.destroy()).pipe(res);
  }catch{res.writeHead(404).end();}
});
const hub=new WebSocketServer({noServer:true,maxPayload:70000,perMessageDeflate:false});
server.on('upgrade',(req,socket,head)=>{
  if(req.url!=='/ws'||hub.clients.size>=320){socket.destroy();return;}
  if(req.headers.origin){try{if(new URL(req.headers.origin).host!==req.headers.host){socket.destroy();return;}}catch{socket.destroy();return;}}
  hub.handleUpgrade(req,socket,head,peer=>hub.emit('connection',peer,req));
});
function send(peer,obj){if(peer?.readyState===WebSocket.OPEN && peer.bufferedAmount<256000)peer.send(JSON.stringify(obj));}
function broadcast(r,obj,id){for(const m of r.members.values())if(!id||id===m.id)send(m.peer,obj);}
function info(r){return {t:'room',code:r.code,name:r.name,map:r.map,level:r.level,host:r.host,solo:r.solo,private:r.private,phase:r.game?.s.phase||'lobby',
  members:[...r.members.values()].map(m=>({id:m.id,name:m.name,variant:m.variant,skin:m.skin,lamp:m.lamp,ready:m.ready,connected:!!m.peer}))};}
function update(r){broadcast(r,info(r));}
function err(peer,text){send(peer,{t:'error',text});}
function newCode(){const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let code;do{code=Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('');}while(rooms.has(code));return code;}
function profile(d){return {name:clean(d.name,20)||'Araştırmacı',variant:clamp(Math.trunc(Number(d.variant)||0),0,3),skin:Number(d.skin)===1?1:0,lamp:Number(d.lamp)===1?1:0};}
function start(r){r.game=new Match(r,(event,id)=>broadcast(r,event,id));update(r);broadcast(r,{t:'state',s:r.game.snapshot()});}
function bind(r,m,peer){
  m.peer=peer;m.disconnected=0;m.inputAt=Date.now();peer.room=r;peer.member=m;
  const p=r.game?.s.players.find(p=>p.id===m.id);if(p)p.connected=true;
  send(peer,{t:'joined',id:m.id,code:r.code,token:m.token});update(r);
  if(r.game)send(peer,{t:'state',s:r.game.snapshot()});
}
function enter(r,peer,d){
  const m={id:randomUUID(),token:randomBytes(24).toString('hex'),...profile(d),ready:r.solo,chatAt:0};
  if(!r.host)r.host=m.id;r.members.set(m.id,m);if(r.game)r.game.addMember(m);bind(r,m,peer);
}
function remove(r,m){
  const p=r.game?.s.players.find(v=>v.id===m.id);
  if(p){r.game.release(p);p.connected=false;if(p.status!=='escaped')p.status='spectator';r.game.finish();}
  if(m.peer){m.peer.room=null;m.peer.member=null;}r.members.delete(m.id);
  if(!r.members.size){rooms.delete(r.code);return;}
  if(r.host===m.id)r.host=([...r.members.values()].find(q=>q.peer)||[...r.members.values()][0]).id;update(r);
}
hub.on('connection',peer=>{
  peer.pongOk=true;peer.on('pong',()=>peer.pongOk=true);peer.on('error',()=>{});
  let windowAt=Date.now(),count=0;
  send(peer,{t:'hello'});
  peer.on('message',raw=>{
    const now=Date.now();if(now-windowAt>1000){windowAt=now;count=0;}if(++count>150){peer.close(1008);return;}
    let d;try{d=JSON.parse(raw.toString());}catch{return;}if(!d||typeof d!=='object')return;
    const r=peer.room,m=peer.member;
    if(d.t==='list'){send(peer,{t:'list',rooms:[...rooms.values()].filter(a=>!a.private&&!a.solo&&!a.game).map(a=>({code:a.code,name:a.name,map:a.map,level:a.level,count:a.members.size,locked:!!a.password}))});return;}
    if(!r){
      if(d.t==='create'){
        if(rooms.size>=160)return err(peer,'Sunucu dolu. Biraz sonra tekrar dene.');
        const code=newCode(),pass=clean(d.password,64),room={code,name:clean(d.title,34)||'Gece vardiyası',map:MAPS.some(a=>a.id===d.map)?d.map:'hospital',
          level:Object.hasOwn(DIFFICULTIES,d.level)?d.level:'normal',private:d.private!==false,solo:!!d.solo,host:null,members:new Map(),password:pass?digest(code+pass):null};
        rooms.set(code,room);enter(room,peer,d);if(room.solo)start(room);return;
      }
      const room=rooms.get(clean(d.code,6).toUpperCase());
      if(d.t==='resume'){
        const member=room?.members.get(clean(d.id,48));const token=clean(d.token,60);
        if(!member||!timingSafeEqual(digest(token),digest(member.token)))return send(peer,{t:'expired'});
        if(member.peer&&member.peer!==peer){member.peer.room=null;member.peer.member=null;member.peer.close(4001);}
        bind(room,member,peer);return;
      }
      if(d.t==='join'){
        if(!room||room.solo)return err(peer,'Bu kodla bir oda bulunamadı.');
        if((room.game&&room.game.s.phase!=='playing')||room.members.size>=4||room.game?.s.players.length>=4)return err(peer,'Oda dolu veya oyun başladı.');
        if(room.password&&!timingSafeEqual(digest(room.code+clean(d.password,64)),room.password))return err(peer,'Oda şifresi yanlış.');
        enter(room,peer,d);
      }return;
    }
    if(d.t==='leave'){remove(r,m);send(peer,{t:'left'});return;}
    if(d.t==='chat'){
      if(now-m.chatAt<650)return;m.chatAt=now;const text=clean(d.text,220);if(text)broadcast(r,{t:'chat',from:m.name,text});return;
    }
    if(d.t==='voice'){
      const target=r.members.get(d.to),type=d.data?.type;
      if(target&&target!==m&&['ready','ack','bye','offer','answer','ice'].includes(type))send(target.peer,{t:'voice',from:m.id,data:d.data});return;
    }
    if(d.t==='rematch'&&r.game&&r.game.s.phase!=='playing'&&m.id===r.host){
      r.game=null;
      for(const member of r.members.values())member.ready=r.solo;
      broadcast(r,{t:'reset'});
      if(r.solo)start(r);else update(r);
      return;
    }
    if(!r.game){
      if(d.t==='ready'){m.ready=!!d.ready;update(r);}
      if(d.t==='start'){
        if(m.id!==r.host)return err(peer,'Oyunu oda sahibi başlatabilir.');
        if([...r.members.values()].some(q=>!q.peer||!q.ready))return err(peer,'Başlamak için herkes hazır olmalı.');start(r);
      }return;
    }
    const p=r.game.s.players.find(v=>v.id===m.id);
    if(d.t==='input'){r.game.input(p,d);m.inputAt=now;}
    if(d.t==='act')r.game.action(p,d);
    if(d.t==='pause'&&r.solo&&r.game.s.phase==='playing'){r.game.s.paused=!!d.on;r.game.input(p,{});}
  });
  peer.on('close',()=>{
    const r=peer.room,m=peer.member;if(!r||m.peer!==peer)return;
    m.peer=null;m.disconnected=Date.now();
    const p=r.game?.s.players.find(q=>q.id===m.id);if(p){p.connected=false;r.game.input(p,{});}
    update(r);
  });
});
let prev=performance.now(),ticks=0;
setInterval(()=>{
  const now=performance.now(),dt=Math.min(.15,(now-prev)/1000);prev=now;ticks++;
  for(const room of rooms.values()){
    for(const m of room.members.values()){
      if(!m.peer&&Date.now()-m.disconnected>120000){remove(room,m);continue;}
      if(room.game&&Date.now()-m.inputAt>600){const p=room.game.s.players.find(p=>p.id===m.id);if(p)room.game.input(p,{yaw:p.yaw,pitch:p.pitch});}
    }
    if(room.game){room.game.tick(dt);if(ticks%3===0)broadcast(room,{t:'state',s:room.game.snapshot()});}
  }
},1000/30).unref();
setInterval(()=>{for(const peer of hub.clients){if(!peer.pongOk){peer.terminate();continue;}peer.pongOk=false;peer.ping();}},25000).unref();
server.listen(Number(process.env.PORT??3000),process.env.HOST||'0.0.0.0',()=>{
  console.log('The Forgotten • http://localhost:'+server.address().port);
});

