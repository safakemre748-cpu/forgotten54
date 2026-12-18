import { randomInt,randomUUID } from 'node:crypto';
import { getMissionMap,mapDetails } from '../public/maps.js';
import { atPair,clamp,distance,candidates,moveBody,pathTo,visible,ITEMS } from '../public/rules.js';

const LEVELS={easy:[1.35,6,55],normal:[1.9,8,43],hard:[2.55,10,30],nightmare:[3.05,12,21]};
const neutral=()=>({f:0,s:0,run:false,crouch:false,yaw:0,pitch:0});
function shuffle(values){
  const out=values.slice();
  for(let i=out.length-1;i>0;i--){const j=randomInt(i+1);[out[i],out[j]]=[out[j],out[i]];}
  return out;
}
export class Match{
  constructor(room,send){
    const seed=randomInt(0,0x100000000);
    this.map=getMissionMap(room.map,seed); this.send=send; this.level=LEVELS[room.level]||LEVELS.normal;
    this.code=String(randomInt(1000,10000)); this.inputs=new Map(); this.think=0;this.route=[];this.roam=0;
    this.interest=null;this.noise=null;this.startle=24+Math.random()*18;this.sequence=0;
    const sites=shuffle(this.map.sites),loot=['document','key','fuse','battery','tablet','battery','nightcam','sensor','radio','battery','battery'];
    // Keep a working handheld camera in the office on every shift.
    const [cx,cz]=this.map.stations.camera,night=loot.indexOf('nightcam');
    const nearest=sites.reduce((best,q,i)=>Math.hypot(q.x-cx,q.z-cz)<Math.hypot(sites[best].x-cx,sites[best].z-cz)?i:best,0);
    [sites[night],sites[nearest]]=[sites[nearest],sites[night]];
    this.s={match:randomUUID(),seed,time:0,map:room.map,level:room.level,phase:'playing',paused:false,
      players:[...room.members.values()].map((m,i)=>({id:m.id,name:m.name,variant:m.variant,skin:m.skin||0,lamp:m.lamp||0,
        x:this.map.spawn[0]+(i%2)*.48,z:this.map.spawn[1]-Math.floor(i/2)*.48,yaw:0,pitch:0,
        connected:true,status:'alive',crouch:false,run:false,speed:0,jump:0,vy:0,stamina:100,charge:100,
        lit:true,slot:0,bag:['light',null,null,null],rescues:0,finds:0,action:0,downUntil:0,cooldown:0,
        hidden:null,spotted:false,discovered:[],ping:null})),
      items:loot.map((type,i)=>({id:'q'+i,type,x:sites[i].x,z:sites[i].z})),
      flags:{service:false,generator:false,power:false,clue:false,unlocked:false,archive:false},
      doors:this.map.doors.map(()=>false),creature:{...atPair(this.map.creature),yaw:Math.PI,mode:'patrol',speed:0},escaped:0};
    const secretDoor=this.map.doors.find(d=>d.secret);
    const remaining=sites.slice(loot.length);
    if(secretDoor)remaining.sort((a,b)=>distance(a,secretDoor)-distance(b,secretDoor));
    const record=remaining[0];
    if(record)this.s.items.push({id:'archive',type:'document',archive:true,x:record.x,z:record.z});
    this.s.players.forEach(p=>this.inputs.set(p.id,neutral()));
  }
  addMember(m){const i=this.s.players.length;const p=({id:m.id,name:m.name,variant:m.variant,skin:m.skin||0,lamp:m.lamp||0,
        x:this.map.spawn[0]+(i%2)*.48,z:this.map.spawn[1]-Math.floor(i/2)*.48,yaw:0,pitch:0,
        connected:true,status:'alive',crouch:false,run:false,speed:0,jump:0,vy:0,stamina:100,charge:100,
        lit:true,slot:0,bag:['light',null,null,null],rescues:0,finds:0,action:0,downUntil:0,cooldown:0,
        hidden:null,spotted:false,discovered:[],ping:null});this.s.players.push(p);this.inputs.set(p.id,neutral());}
  emit(kind,data={},target){this.send({t:'event',kind,...data},target);}
  note(p,text){this.emit('note',{text},p.id);}
  input(p,d){
    if(!p||p.status!=='alive')return;
    const n=k=>Number.isFinite(d[k])?d[k]:0;
    this.inputs.set(p.id,{f:clamp(n('f'),-1,1),s:clamp(n('s'),-1,1),yaw:n('yaw')%(2*Math.PI),
      pitch:clamp(n('pitch'),-1.35,1.35),crouch:!!d.crouch,run:!!d.run});
  }
  spill(p,slot){
    const type=p.bag[slot];if(!type||type==='light')return false;
    this.s.items.push({id:'d'+(++this.sequence),type,x:p.x,z:p.z});p.bag[slot]=null;return true;
  }
  release(p){
    p.hidden=null;p.spotted=false;p.ping=null;
    p.bag.forEach((_,i)=>this.spill(p,i));
  }
  hide(p,id){
    const spot=mapDetails(this.map).lockers[id];
    if(!spot||p.jump>0)return;
    const s=this.s,c=s.creature;
    const sawEntry=s.time>=this.level[2]&&distance(c,p)<this.level[1]+1&&
      (c.mode==='chase'||distance(c,p)<3)&&visible(this.map,s.doors,c,p);
    p.x=spot.x;p.z=spot.z;p.yaw=Math.atan2(spot.dx,spot.dz);p.pitch=0;
    p.speed=0;p.run=false;p.lit=false;p.hidden=id;p.spotted=sawEntry;
    p.crouch=false;p.vy=0;
    if(sawEntry){
      this.interest={x:p.x,z:p.z,until:s.time+9};
      this.think=0;this.note(p,'Seni gördü. Dolaptan çık ve izini kaybettir.');
    }else this.note(p,'Saklandın. Çıkmak için tekrar etkileşime gir.');
    this.emit('door',{x:p.x,z:p.z});
  }
  mark(p){
    if(this.s.time<(p.nextPing||0))return;
    p.nextPing=this.s.time+2;
    p.ping={x:p.x,z:p.z,until:this.s.time+15};
    this.emit('notice',{text:p.name+' konumunu işaretledi.'});
  }
  action(p,d){
    if(!p||this.s.phase!=='playing'||this.s.paused||p.status!=='alive')return;
    const s=this.s,bag=p.bag;
    if(d.a==='ping')return this.mark(p);
    if(p.hidden!=null){
      if(d.a==='interact'&&d.kind==='locker'&&d.id===p.hidden&&s.time>=p.cooldown){
        p.hidden=null;p.spotted=false;p.cooldown=s.time+.35;this.emit('door',{x:p.x,z:p.z});
      }
      return;
    }
    if(d.a==='slot'){
      if(!Number.isInteger(d.n))return;
      p.slot=clamp(d.n,0,3);
      if(bag[p.slot]==='nightcam')this.emit('night',{slot:p.slot},p.id);
      if(bag[p.slot]==='tablet')this.emit('camera',{},p.id);
      return;
    }
    if(d.a==='light'){p.lit=p.charge>0&&!p.lit;return;}
    if(d.a==='jump'){if(p.jump===0&&!p.crouch)p.vy=3.65;return;}
    const submitting=d.a==='interact'&&d.id==='keypad'&&d.kind==='station'&&typeof d.code==='string';
    if(s.time<p.cooldown&&!submitting)return;
    p.cooldown=s.time+.26;
    if(d.a==='drop'){if(this.spill(p,p.slot)){p.action=s.time;this.emit('pickup',{x:p.x,z:p.z});}else this.note(p,'Fener kemerine bağlı.');return;}
    if(d.a==='reload'){
      const i=bag.indexOf('battery');if(i<0)return this.note(p,'Çantanda yedek pil yok.');
      if(p.charge>98)return this.note(p,'Pil zaten dolu.');
      bag[i]=null;p.charge=100;p.lit=true;this.note(p,'Yeni pil takıldı.');return;
    }
    if(d.a==='use'){
      const type=bag[p.slot];
      if(type==='light'){p.lit=p.charge>0&&!p.lit;return;}
      if(type==='battery'){p.cooldown=0;return this.action(p,{a:'reload'});}
      if(type==='document'){s.flags.clue=true;this.emit('document',{code:this.code,manual:true},p.id);return;}
      if(type==='tablet'){this.emit('camera',{},p.id);return;}
      if(type==='nightcam'){this.emit('night',{},p.id);return;}
      if(type==='sensor'){this.note(p,'Sensör yankısı • '+Math.round(distance(p,s.creature))+' metre');return;}
      if(type==='radio'){this.noise={x:p.x,z:p.z,until:s.time+8};this.emit('radio',{x:p.x,z:p.z});this.note(p,'Telsiz çevreye parazit yaydı.');return;}
      this.note(p,type?'Bu parçayı jeneratörün yanında kullan.':'Bu yuva boş.');return;
    }
    if(d.a!=='interact')return;
    const choice=candidates(this.map,s,p).find(v=>v.kind===d.kind && v.id===d.id);
    if(!choice)return;
    p.action=s.time;const loc={x:choice.x,z:choice.z};
    if(choice.kind==='locker')return this.hide(p,choice.id);
    if(choice.kind==='door'){
      const door=this.map.doors[choice.id];
      if(s.doors[choice.id]&&s.players.some(q=>q.status==='alive'&&Math.abs(q[door.axis==='x'?'z':'x']-door[door.axis==='x'?'z':'x'])<.42&&distance(q,door)<this.map.cell*.6))return;
      s.doors[choice.id]=!s.doors[choice.id];this.noise={...loc,until:s.time+4};this.emit('door',loc);
      if(s.doors[choice.id]&&s.time>this.level[2]&&s.time>(this.lastDoorOmen||0)+22&&distance(s.creature,door)<7){
        this.lastDoorOmen=s.time;this.emit('omen',{effect:'lamp',...loc},p.id);
      }
      return;
    }
    if(choice.kind==='item'){
      const i=s.items.findIndex(q=>q.id===choice.id);if(i<0)return;
      const item=s.items[i];
      if(item.archive){
        s.flags.archive=true;s.items.splice(i,1);this.emit('pickup',loc);
        this.emit('archive',{map:s.map,by:p.id});return;
      }
      const slot=bag.indexOf(null);if(slot<0)return this.note(p,'Çanta dolu. Bir yuva seçip G ile boşalt.');
      bag[slot]=item.type;
      if(!p.discovered.includes(item.type)){p.discovered.push(item.type);p.finds++;}
      s.items.splice(i,1);this.emit('pickup',loc);
      if(item.type==='document'){s.flags.clue=true;this.emit('document',{code:this.code});}
      else this.note(p,ITEMS[item.type]+' çantaya eklendi.');return;
    }
    if(choice.kind==='rescue'){
      const friend=s.players.find(v=>v.id===choice.id);
      if(!friend?.connected||friend.status!=='down'||friend.downUntil<=s.time)return;
      friend.status='alive';friend.downUntil=0;friend.safe=s.time+9;friend.stamina=Math.max(45,friend.stamina);
      p.rescues++;p.safe=s.time+3;
      this.emit('notice',{text:p.name+', '+friend.name+' adlı oyuncuyu kurtardı.'});
      this.emit('pickup',loc);return;
    }
    const flags=s.flags;
    if(choice.id==='generator'){
      const part=flags.service?'fuse':'key',i=bag.indexOf(part);
      if(flags.generator)return this.note(p,'Jeneratör çalışıyor. Dağıtım panosunu bul.');
      if(i<0)return this.note(p,flags.service?'Sigorta yuvası boş. Seramik sigorta gerekiyor.':'Servis kapağı kilitli. Anahtarı bul.');
      bag[i]=null;if(flags.service)flags.generator=true;else flags.service=true;
      this.emit('notice',{text:flags.generator?'Jeneratör çalıştı. Panoya güç verilebilir.':'Servis kapağı açıldı. Sigorta yuvası erişilebilir.'});this.emit('power',loc);
    }else if(choice.id==='panel'){
      if(!flags.generator)return this.note(p,'Ana hat ölü. Önce jeneratörü onar.');
      flags.power=true;this.emit('power',loc);this.note(p,'Elektrik hattı açık.');
    }else if(choice.id==='keypad'){
      if(!flags.power)return this.note(p,'Terminale elektrik gelmiyor.');
      if(flags.unlocked)return this.note(p,'Tahliye kilidi açık.');
      if(!d.code)return this.emit('keypad',{},p.id);
      if(!flags.clue||String(d.code)!==this.code)return this.note(p,'Kod kabul edilmedi. Nöbet defterini kontrol et.');
      flags.unlocked=true;this.emit('notice',{text:'Tahliye kilidi serbest. Çıkışa ilerleyin.'});
    }else if(choice.id==='camera'){
      this.emit('camera',{},p.id);
    }else if(choice.id==='exit'){
      if(!flags.unlocked)return this.note(p,'Manyetik kilit kapalı. Görev defterini kontrol et.');
      p.status='escaped';s.escaped++;this.release(p);this.emit('notice',{text:p.name+' güvenli alana ulaştı.'});this.finish();
    }
  }
  finish(){
    const s=this.s;if(s.phase!=='playing'||s.players.some(p=>p.status==='alive'))return;
    s.phase=s.escaped?'won':'lost';this.emit('end',{phase:s.phase});
  }
  steer(dt){
    const s=this.s,c=s.creature,map=this.map;
    const targets=s.players.filter(p=>p.connected&&p.status==='alive'&&!(p.safe>s.time)&&(p.hidden==null||p.spotted));
    if(s.time<this.level[2]){c.speed=0;return;}
    this.think-=dt;
    if(this.think<=0){
      this.think=.55;
      const nearest=targets.slice().sort((a,b)=>distance(c,a)-distance(c,b));
      const seen=nearest.find(p=>{
        if(p.spotted)return true;
        const d=distance(c,p),lit=p.lit&&p.charge>0,hears=d<(p.run?10:p.speed&&!p.crouch?4.2:1.3);
        const sight=d<this.level[1]+(lit?6:0)-(p.crouch?2:0) && (lit || Math.cos(Math.atan2(-(p.x-c.x),-(p.z-c.z))-c.yaw)>-.1);
        return (hears||sight)&&visible(map,s.doors,c,p);
      });
      let target;
      if(seen){this.interest={x:seen.x,z:seen.z,until:s.time+6};target=seen;c.mode='chase';}
      else if(this.noise?.until>s.time&&distance(c,this.noise)<18){target=this.noise;c.mode='search';}
      else if(this.interest?.until>s.time){target=this.interest;c.mode='search';}
      else if(!this.route.length||s.time>this.roam){target=map.sites[randomInt(map.sites.length)];this.roam=s.time+17;c.mode=Math.random()<.19?'watch':'patrol';this.watchUntil=s.time+2.4;}
      if(target){
        const route=pathTo(map,c,target);
        // Finish a turn at the cell centre before switching corridors.
        const centre={x:Math.round(c.x/map.cell)*map.cell,z:Math.round(c.z/map.cell)*map.cell};
        const next=route[0];
        if(next&&distance(c,centre)>.18){
          const turnX=next.x!==centre.x&&Math.abs(c.z-centre.z)>.16;
          const turnZ=next.z!==centre.z&&Math.abs(c.x-centre.x)>.16;
          if(turnX||turnZ)route.unshift(centre);
        }
        route.push({x:target.x,z:target.z});
        this.route=route;
      }
    }
    if(c.mode==='watch'&&s.time<this.watchUntil){c.speed=0;return;}
    for(const p of targets)if(distance(c,p)<.76&&visible(map,s.doors,c,p)){
      p.status='down';p.downUntil=s.time+45;p.speed=0;p.lit=false;this.release(p);
      this.emit('caught',{id:p.id,x:p.x,z:p.z});this.finish();
      this.route=[];this.noise=null;this.interest=null;this.think=0;
      c.mode='search';c.speed=0;return;
    }
    const q=this.route[0];if(!q){c.speed=0;return;}
    const len=distance(c,q);
    if(len<.16){this.route.shift();return;}
    const speed=(c.mode==='chase'?this.level[0]:1.07),step=Math.min(len,speed*dt);
    map.doors.forEach((d,i)=>{if(!s.doors[i]&&distance(c,d)<1.7){s.doors[i]=true;this.emit('door',{x:d.x,z:d.z});}});
    c.yaw=Math.atan2(-(q.x-c.x),-(q.z-c.z));
    const old={x:c.x,z:c.z};
    moveBody(map,s.doors,c,(q.x-c.x)*step/len,(q.z-c.z)*step/len);
    c.speed=distance(old,c)/dt;
    this.stuck=c.speed<.08?(this.stuck||0)+dt:0;
    if(this.stuck>.65){
      this.stuck=0;this.think=.8;
      this.route=[{x:Math.round(c.x/map.cell)*map.cell,z:Math.round(c.z/map.cell)*map.cell}];
    }
  }
  tick(dt){
    const s=this.s;if(s.phase!=='playing'||s.paused||!s.players.some(p=>p.connected))return;
    s.time+=dt;
    for(const p of s.players){
      if(p.ping&&p.ping.until<=s.time)p.ping=null;
      if(p.status==='down'&&s.time>=p.downUntil)p.status='spectator';
      if(!p.connected||p.status!=='alive'){p.speed=0;continue;}
      if(p.hidden!=null){p.stamina=Math.min(100,p.stamina+8*dt);continue;}
      const inp=this.inputs.get(p.id)||neutral(),mag=Math.hypot(inp.f,inp.s);
      const cap=Math.max(mag,1);p.yaw=inp.yaw;p.pitch=inp.pitch;p.crouch=inp.crouch;
      if(p.stamina<1)p.tired=true;if(p.stamina>15)p.tired=false;
      p.run=inp.run&&!inp.crouch&&!p.tired&&mag>.1;
      p.stamina=clamp(p.stamina+(p.run?-13:8)*dt,0,100);
      p.charge=clamp(p.charge-(p.lit?.15:0)*dt,0,100);if(!p.charge)p.lit=false;
      const speed=p.run?4.5:p.crouch?1.18:2.7,co=Math.cos(p.yaw),si=Math.sin(p.yaw);
      const ox=p.x,oz=p.z;
      moveBody(this.map,s.doors,p,(-si*inp.f+co*inp.s)*speed*dt/cap,(-co*inp.f-si*inp.s)*speed*dt/cap);
      p.speed=Math.hypot(p.x-ox,p.z-oz)/dt;
      if(p.jump>0||p.vy>0){p.jump=Math.max(0,p.jump+p.vy*dt);p.vy-=9.8*dt;if(!p.jump)p.vy=0;}
      if(p.run&&p.speed>.1)this.noise={x:p.x,z:p.z,until:s.time+2};
    }
    this.steer(dt);
    if(s.time>this.startle){
      this.startle=s.time+39+Math.random()*47;
      const exposed=s.players.filter(q=>q.connected&&q.status==='alive'&&q.hidden==null);
      const p=exposed.length?exposed[randomInt(exposed.length)]:null;
      if(p)this.emit('omen',{effect:['lamp','shadow','echo'][randomInt(3)],x:p.x,z:p.z},p.id);
    }
  }
  snapshot(){return {...this.s,clueCode:this.s.flags.clue?this.code:null};}
}

