import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import WebSocket from '../vendor/ws/wrapper.mjs';
import {setTimeout as sleep} from 'node:timers/promises';
import {getMap} from '../public/maps.js';
import {distance} from '../public/rules.js';

class Client{
 constructor(url){this.socket=new WebSocket(url);this.messages=[];this.socket.on('error',e=>this.error=e);this.socket.addEventListener('message',e=>{const d=JSON.parse(e.data);this.messages.push(d);if(d.t==='state')this.state=d.s;});}
 send(d){this.socket.send(JSON.stringify(d));}
 async take(t,pred=()=>true,timeout=4800){
  const until=Date.now()+timeout;
  while(Date.now()<until){if(this.error)throw this.error;const i=this.messages.findIndex(d=>d.t===t&&pred(d));if(i>=0)return this.messages.splice(i,1)[0];await sleep(12);}
  throw Error('Missing '+t+'; recent messages '+this.messages.slice(-5).map(d=>d.t+' '+(d.text||'')).join(', '));
 }
 close(){this.socket.close();}
}
test('four network clients, password, readiness, authority, chat, door sync and reconnect',{timeout:30000},async t=>{
 const proc=spawn(process.execPath,['server/index.js'],{cwd:new URL('../',import.meta.url),env:{...process.env,PORT:'0',HOST:'127.0.0.1'},stdio:['ignore','pipe','inherit'],windowsHide:true});
 t.after(()=>proc.kill());const output=String((await once(proc.stdout,'data'))[0]),port=output.match(/localhost:(\d+)/)[1],url='ws://127.0.0.1:'+port+'/ws';
 const peers=[];t.after(()=>peers.forEach(p=>p.close()));
 const open=async()=>{const p=new Client(url);peers.push(p);await p.take('hello');return p;};
 const host=await open();host.send({t:'create',name:'Deniz',map:'hospital',level:'easy',title:'Açık oda',private:false,password:'vardiya'});
 const ticket=await host.take('joined');const code=ticket.code;const member=await open();
 member.send({t:'list'});const list=await member.take('list');assert(list.rooms.some(r=>r.code===code&&r.locked));
 member.send({t:'join',code,password:'yanlış'});await member.take('error');
 member.send({t:'join',code,password:'vardiya',name:'Ekin'});const friend=await member.take('joined');
 const third=await open(),fourth=await open(),extra=await open();
 for(const p of [third,fourth]){p.send({t:'join',code,password:'vardiya'});await p.take('joined');}
 extra.send({t:'join',code,password:'vardiya'});await extra.take('error',d=>d.text.includes('dolu'));
 member.send({t:'start'});await member.take('error',d=>d.text.includes('sahibi'));
 host.send({t:'start'});await host.take('error',d=>d.text.includes('hazır'));
 for(const p of [host,member,third,fourth])p.send({t:'ready',ready:true});
 await host.take('room',r=>r.members.length===4&&r.members.every(m=>m.ready));host.send({t:'start'});
 const start=(await host.take('state')).s;const other=(await member.take('state')).s;
 assert.equal(start.match,other.match);assert.deepEqual(start.items,other.items);
 const player=start.players.find(p=>p.id===ticket.id),map=getMap(start.map);
 host.send({t:'act',a:'interact',kind:'station',id:'exit'});assert.equal(start.flags.unlocked,false);
 host.send({t:'chat',text:'Kuzey kapısı'});assert.equal((await member.take('chat')).text,'Kuzey kapısı');
 host.send({t:'voice',to:friend.id,data:{type:'ready'}});assert.equal((await member.take('voice')).from,ticket.id);
 const doorIndex=map.doors.findIndex(d=>d.z===22*map.cell&&d.x===7*map.cell),dest=map.doors[doorIndex];
 // Walk forward along the corridor, then approach the closed leaf.
 const walk=async(x,z)=>{
  const stop=Date.now()+4500;
  while(Date.now()<stop){const p=host.state.players.find(q=>q.id===ticket.id);if(Math.hypot(x-p.x,z-p.z)<.26)break;
   host.send({t:'input',f:1,s:0,yaw:Math.atan2(-(x-p.x),-(z-p.z)),run:false});await sleep(55);}
  host.send({t:'input',f:0,s:0,yaw:0});
 };
 await walk(player.x,dest.z);await walk(dest.x+.97,dest.z);
 host.send({t:'act',a:'interact',kind:'door',id:doorIndex});
 const doorState=(await member.take('state',d=>d.s.doors[doorIndex])).s;
 assert(distance(player,doorState.players.find(p=>p.id===ticket.id))>2);
 member.close();await host.take('room',r=>r.members.some(m=>m.id===friend.id&&!m.connected));
 const rejoined=await open();rejoined.send({t:'resume',id:friend.id,token:friend.token,code});
 assert.equal((await rejoined.take('joined')).id,friend.id);
 const restored=(await rejoined.take('state')).s;assert.equal(restored.match,start.match);assert(restored.doors[doorIndex]);
 host.send({t:'leave'});await rejoined.take('room',r=>r.host!==ticket.id);
});

