import {Match} from '../server/game.js';

// One local simulation per game. The exported HTML never connects to a network server.
export function startSolo(profile,receive){
  const member={id:'local',name:profile.name,variant:profile.variant,skin:profile.skin,lamp:profile.lamp};
  const members=new Map([[member.id,member]]);
  const room={map:profile.map,level:profile.level,members};
  const game=new Match(room,receive);
  const player=game.s.players[0];
  let running=true;
  let last=performance.now();
  const snapshot=()=>receive({t:'state',s:structuredClone(game.snapshot())});
  receive({t:'joined',id:member.id});
  receive({t:'room',solo:true,phase:'playing',map:room.map,level:room.level,members:[member]});
  game.s.paused=true;
  const timer=setInterval(()=>{
    const now=performance.now(),dt=Math.min(.12,(now-last)/1000);
    last=now;
    if(!running||game.s.paused||game.s.phase!=='playing')return;
    game.tick(dt);
    snapshot();
  },1000/30);
  // Give the caller its session handle before launch sends the initial pause.
  queueMicrotask(()=>{if(running)snapshot();});
  return {
    handle(message){
      if(!running)return;
      if(message.t==='input')game.input(player,message);
      if(message.t==='pause'){
        game.s.paused=message.on;
        game.input(player,{yaw:player.yaw,pitch:player.pitch});
        snapshot();
      }
      if(message.t==='act'){game.action(player,message);snapshot();}
      if(message.t==='leave')receive({t:'left'});
    },
    dispose(){running=false;clearInterval(timer);}
  };
}

