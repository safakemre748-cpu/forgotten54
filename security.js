import {floorY} from './maps.js';

// Grid coordinates for the longer sight lines outside the rooms.
const lines={
  hospital:[['Ana koridor',8.22,24.15,8,17],['Bodrum',7.78,1,8,7.5]],
  village:[['Meydan',8,14,12,10],['Şapel yolu',13.18,8,13,3],['Su yolu',23,17.9,23,12]],
  forest:[['Kuzey patikası',14.15,9,14,5],['Pompa yolu',17,11,17,13.1],['Kamp yolu',13,16.95,13,12]],
  inn:[['Giriş',11.9,18,9,14],['Oda koridoru',9.18,2,9,8],['Servis koridoru',4,10.17,10,10]],
  lab:[['Kuzey kanadı',3.1,5.1,10,5],['Güney kanadı',19.9,15.85,13,16],['Doğu kanadı',20.18,5.1,20,11],['Merkez',12.18,15,12,8]]
};

export function securityCameras(map){
  const c=map.cell;
  function pose(label,u,v,tx,tz,roof,wide){
    const x=u*c,z=v*c,ax=tx*c,az=tz*c;
    const h=roof?(map.id==='inn'?2.64:2.89):4.1;
    return {label,x,z,y:floorY(map,x,z)+h,ax,az,ay:floorY(map,ax,az)+(wide?.56:.93),fov:wide?68:60};
  }
  const rooms=map.rooms.map((r,i)=>{
    const x=(r.x1+r.x2)/2,z=(r.z1+r.z2)/2;
    // Look into the room across its diagonal, away from wall-mounted fittings.
    const u=r.office||i%2?r.x2+.03:r.x1-.03,v=i%3?r.z1-.03:r.z2+.03;
    return pose(r.label,u,v,x,z,r.roof,true);
  });
  return [...lines[map.id].map(row=>pose(...row,!map.outdoors,false)),...rooms];
}

const two=n=>String(n).padStart(2,'0');
const clock=t=>[Math.floor(t/3600)%24,Math.floor(t/60)%60,Math.floor(t)%60].map(two).join(':');
const el=id=>document.getElementById(id);

export class SecurityDesk{
  constructor(map){
    this.cameras=securityCameras(map);
    this.index=-1;this.ir=false;this.grid=false;this.cursor=0;
    this.panel=el('monitor');this.tiles=el('matrix');this.world=el('world');
    this.tiles.replaceChildren();
    this.screens=this.cameras.map(({label},i)=>{
      const tile=document.createElement('button'),caption=document.createElement('span'),screen=document.createElement('canvas');
      tile.dataset.cam=String(i);tile.classList.add('tuning');screen.width=288;screen.height=162;
      caption.textContent=two(i+1)+'  '+label;
      tile.append(screen,caption);this.tiles.append(tile);
      return screen;
    });
    this.refresh();
  }
  open(){
    for(const screen of this.screens)screen.parentNode.classList.remove('motion');
    this.index=0;this.grid=true;this.ir=false;this.cursor=0;this.refresh();
  }
  close(){this.index=-1;this.grid=false;this.ir=false;this.refresh();}
  input(cmd){
    const count=this.cameras.length;
    if(cmd==='exit')return this.close();
    if(cmd==='ir')this.ir=!this.ir;
    else if(cmd==='grid')this.grid=!this.grid;
    else{
      const n=Number(cmd);
      if(cmd==='next'||cmd==='prev')this.index=(this.index+(cmd==='prev'?-1:1)+count)%count;
      else if(Number.isInteger(n)&&n>=0&&n<count)this.index=n;
      else return;
      this.grid=false;
    }
    this.refresh();
  }
  refresh(){
    const active=this.index>=0;
    this.world.classList.toggle('watching',active);
    this.panel.hidden=!active;this.tiles.hidden=!this.grid;
    this.panel.classList.toggle('overview',this.grid);
    this.panel.classList.toggle('infrared',this.ir);
    if(!active)return;
    const name=this.cameras[this.index].label,total=this.cameras.length;
    el('channel').textContent=this.grid?'GÜVENLİK  /  '+two(total)+' KAMERA':'KAM_'+two(this.index+1)+'  /  '+name;
    el('channels').textContent=this.grid?'Tek görüntü':'Tümü  '+two(this.index+1)+' / '+two(total);
    this.panel.querySelector('[data-cam=ir]').setAttribute('aria-pressed',String(this.ir));
    this.screens.forEach((screen,i)=>screen.parentNode.classList.toggle('selected',i===this.index));
    if(!this.grid)this.panel.animate([{opacity:.65},{opacity:1}],{duration:160});
  }
  place(camera,index){
    const v=this.cameras[index];
    camera.position.set(v.x,v.y,v.z);camera.lookAt(v.ax,v.ay,v.az);
    return v.fov;
  }
  tick(time,handheld){
    el('handheld').hidden=!handheld;
    if(handheld)el('tapeTime').textContent=clock(time);
    if(this.index>=0)el('camTime').textContent=clock(19*3600+25*60+time);
  }
  motion(index,moving){
    this.screens[index].parentNode.classList.toggle('motion',moving);
    this.panel.classList.toggle('activity',!this.grid&&moving);
  }
  // Use one small region of the same WebGL drawing buffer per frame.
  // Each tile receives a real view of the current match, including moving actors.
  drawTile(renderer,scene,camera,index){
    const canvas=renderer.domElement,out=this.screens[index],scale=renderer.getPixelRatio();
    out.parentNode.classList.remove('tuning');
    const w=Math.min(out.width,canvas.width,Math.floor(canvas.height*16/9)),h=Math.floor(w*9/16);
    renderer.setViewport(0,0,w/scale,h/scale);renderer.setScissor(0,0,w/scale,h/scale);renderer.setScissorTest(true);
    try{
      renderer.render(scene,camera);
      out.getContext('2d',{alpha:false}).drawImage(canvas,0,canvas.height-h,w,h,0,0,out.width,out.height);
    }finally{
      renderer.setScissorTest(false);renderer.setViewport(0,0,innerWidth,innerHeight);
    }
    this.cursor=(index+1)%this.cameras.length;
  }
  dispose(){this.close();this.tiles.replaceChildren();el('handheld').hidden=true;}
}

