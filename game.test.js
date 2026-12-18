import test from 'node:test';
import assert from 'node:assert/strict';
import {Match} from '../server/game.js';
import {MAPS,getMap} from '../public/maps.js';
import {atPair,distance,pathTo,solid} from '../public/rules.js';
function create(map='hospital',count=1){
 const members=new Map(Array.from({length:count},(_,i)=>[String(i),{id:String(i),name:'Saha '+i,variant:i}]));
 const events=[],game=new Match({map,level:'easy',members},e=>events.push(e));
 return {game,s:game.s,p:game.s.players[0],events};
}
for(const mapInfo of MAPS)test(mapInfo.name+' • walk from spawn, collect parts, solve code and escape',()=>{
 const {game,s,p}=create(mapInfo.id),map=game.map;
 // Isolate navigation and objective logic from pursuit. Enemy decisions are tested separately.
 game.level=[1.4,8,Infinity];
 function walk(dest){
  const route=pathTo(map,p,dest);route.push(dest);
  for(const q of route){
   let i=0;
   while(distance(p,q)>.15&&i++<150){
    map.doors.forEach((d,id)=>{if(!s.doors[id]&&distance(p,d)<1.55)game.action(p,{a:'interact',kind:'door',id});});
    game.input(p,{f:1,s:0,yaw:Math.atan2(-(q.x-p.x),-(q.z-p.z))});game.tick(1/30);
   }
   assert(distance(p,q)<.18,JSON.stringify({map:map.id,at:[p.x,p.z],dest:q}));
  }
  game.input(p,{yaw:0});for(let i=0;i<10;i++)game.tick(1/30);
 }
 function item(type){const q=s.items.find(q=>q.type===type);walk(q);game.action(p,{a:'interact',kind:'item',id:q.id});assert(p.bag.includes(type),type);}
 function station(id,code){walk(atPair(map.stations[id]));game.action(p,{a:'interact',kind:'station',id,code});}
 item('key');station('generator');assert(s.flags.service);
 item('fuse');station('generator');assert(s.flags.generator);
 station('panel');assert(s.flags.power);
 item('document');assert(s.flags.clue);station('keypad','0000');assert(!s.flags.unlocked);station('keypad',game.code);assert(s.flags.unlocked);
 station('exit');assert.equal(s.phase,'won');assert.equal(p.status,'escaped');
});
test('inventory limits, battery, recovery and spectator loop',()=>{
 const {game,s,p}=create('hospital',2),other=s.players[1];p.bag=['light','battery','sensor','key'];p.charge=4;
 game.action(p,{a:'reload'});assert.equal(p.charge,100);assert.equal(p.bag[1],null);
 p.cooldown=0;game.action(p,{a:'slot',n:3});game.action(p,{a:'drop'});assert.equal(p.bag[3],null);assert(s.items.some(q=>q.type==='key'&&distance(q,p)<.1));
 s.time=80;s.creature.x=p.x;s.creature.z=p.z+.3;other.x=p.x+.8;
 game.tick(.04);assert.equal(p.status,'down');assert.equal(s.phase,'playing');
 game.action(other,{a:'interact',kind:'rescue',id:p.id});assert.equal(p.status,'alive');assert.equal(other.rescues,1);
 p.status='down';p.downUntil=s.time+.1;game.level=[1,4,Infinity];game.tick(.15);assert.equal(p.status,'spectator');
 other.status='down';game.finish();assert.equal(s.phase,'lost');
});
test('creature follows reachable waypoints and stays outside solid walls',()=>{
 const {game,s}=create();s.time=65;const start={...s.creature};
 for(let i=0;i<1000;i++){
  game.tick(1/30);
  assert.equal(solid(game.map,s.doors,s.creature.x,s.creature.z,.21),false);
 }
 assert(distance(start,s.creature)>1);
});

