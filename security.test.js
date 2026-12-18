import test from 'node:test';
import assert from 'node:assert/strict';
import {Match} from '../server/game.js';
import {MAPS,roomAt,mapDetails} from '../public/maps.js';
import {solid,candidates,openCell} from '../public/rules.js';
import {securityCameras} from '../public/security.js';

for(const {id} of MAPS)test(id+' • office, security feeds and handheld controls',()=>{
  const events=[],members=new Map([['a',{id:'a',name:'Ada',variant:0}],['b',{id:'b',name:'Deniz',variant:1}]]);
  const game=new Match({map:id,level:'easy',members},(event,target)=>events.push({event,target}));
  const {map,s}=game,p=s.players[0],cams=securityCameras(map);
  assert.equal(roomAt(map,...map.stations.camera).label,'Ofis');
  assert.ok(cams.length>map.rooms.length);
  for(const r of map.rooms)assert.ok(cams.some(cam=>cam.label===r.label));
  for(const cam of cams){
    assert.ok(openCell(map,Math.round(cam.x/map.cell),Math.round(cam.z/map.cell)),cam.label);
    assert.ok(openCell(map,Math.round(cam.ax/map.cell),Math.round(cam.az/map.cell)),cam.label);
    assert.ok(Math.hypot(cam.ax-cam.x,cam.az-cam.z)>.6,cam.label);
  }
  const night=s.items.find(q=>q.type==='nightcam');
  assert.equal(roomAt(map,night.x,night.z)?.label,'Ofis');
  const {wx,wz,dx,dz}=mapDetails(map).stationMounts.camera;
  p.x=wx-1.72*dx;p.z=wz-1.72*dz;
  assert.ok(!solid(map,s.doors,p.x,p.z));
  assert.ok(candidates(map,s,p).some(q=>q.kind==='station'&&q.id==='camera'));
  assert.equal(s.flags.power,false);
  game.action(p,{a:'interact',kind:'station',id:'camera'});
  assert.equal(events.at(-1)?.event.kind,'camera');assert.equal(events.at(-1)?.target,'a');
  p.bag[1]='nightcam';p.bag[2]='tablet';
  game.action(p,{a:'slot',n:1});assert.equal(events.at(-1).event.kind,'night');
  game.action(p,{a:'slot',n:2});assert.equal(events.at(-1).event.kind,'camera');
  assert.equal(s.players[1].slot,0);
});

