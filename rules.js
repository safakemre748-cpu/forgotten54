import {detailBlocked,mapDetails} from './maps.js';
export const ITEMS = {light:'El feneri',battery:'Yedek pil',radio:'Telsiz',key:'Servis anahtarı',tablet:'Güvenlik tableti',sensor:'Hareket sensörü',nightcam:'Gece görüş kamerası',document:'Nöbet defteri',fuse:'Seramik sigorta'};
export const STATIONS = {generator:'Jeneratör',panel:'Dağıtım panosu',keypad:'Şifre terminali',camera:'Güvenlik monitörü',exit:'Tahliye kapısı'};
export const DIFFICULTIES = {easy:'Kolay',normal:'Normal',hard:'Zor',nightmare:'Kâbus'};
export const CHARACTERS = ['Deniz','Ekin','Aras','İdil'];
export const clamp=(n,low,high)=>Math.max(low,Math.min(high,n));
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const atPair=([x,z])=>({x,z});
export const cellOf=(map,p)=>[Math.round(p.x/map.cell),Math.round(p.z/map.cell)];
export function openCell(map,c,r){return map.grid[r]?.[c]==='.';}
export function solid(map,doors,x,z,radius=.29){
  if(detailBlocked(map,x,z,radius))return true;
  for(const dx of [-radius,radius])for(const dz of [-radius,radius]){
    if(!openCell(map,Math.round((x+dx)/map.cell),Math.round((z+dz)/map.cell)))return true;
  }
  return map.doors.some((d,i)=>!doors[i] && (d.axis==='x'
    ?Math.abs(z-d.z)<radius+.1 && Math.abs(x-d.x)<map.cell*.5+radius
    :Math.abs(x-d.x)<radius+.1 && Math.abs(z-d.z)<map.cell*.5+radius));
}
export function moveBody(map,doors,p,dx,dz){
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.22));
  for(let i=0;i<steps;i++){
    if(!solid(map,doors,p.x+dx/steps,p.z))p.x+=dx/steps;
    if(!solid(map,doors,p.x,p.z+dz/steps))p.z+=dz/steps;
  }
}
export function visible(map,doors,a,b){
  const len=distance(a,b),steps=Math.ceil(len/.4);
  for(let i=1;i<steps;i++)if(solid(map,doors,a.x+(b.x-a.x)*i/steps,a.z+(b.z-a.z)*i/steps,.025))return false;
  return true;
}
export function pathTo(map,from,to){
  const [sx,sz]=cellOf(map,from),[tx,tz]=cellOf(map,to),width=map.grid[0].length;
  if(!openCell(map,tx,tz)||!openCell(map,sx,sz))return [];
  const start=sz*width+sx,end=tz*width+tx,queue=[start],parent=new Map([[start,-1]]);
  for(let i=0;i<queue.length&&!parent.has(end);i++){
    const idx=queue[i],x=idx%width,z=Math.floor(idx/width);
    for(const [dx,dz] of [[0,1],[1,0],[0,-1],[-1,0]]){
      const n=(z+dz)*width+x+dx;
      if(openCell(map,x+dx,z+dz)&&!parent.has(n)){parent.set(n,idx);queue.push(n);}
    }
  }
  if(!parent.has(end))return [];
  const out=[];
  for(let k=end;k!==start;k=parent.get(k))out.push({x:(k%width)*map.cell,z:Math.floor(k/width)*map.cell});
  return out.reverse();
}
export function candidates(map,s,p){
  if(p.hidden!=null)return [{kind:'locker',id:p.hidden,x:p.x,z:p.z,d:0,label:'Dolaptan çık'}];
  const choices=[];
  const add=(kind,id,pos,label)=>{const d=distance(p,pos);if(d<=Math.max(2.25,map.cell*.66) && (kind==='door'||visible(map,s.doors,p,pos)))choices.push({kind,id,...pos,d,label});};
  for(const q of s.items)add('item',q.id,q,q.archive?'Mühürlü kaydı oku':ITEMS[q.type]+' al');
  for(const q of s.players)if(q.id!==p.id&&q.status==='down'&&q.connected)add('rescue',q.id,q,q.name+' • yardım et');
  for(const locker of mapDetails(map).lockers){
    if(s.players.some(q=>q.hidden===locker.id))continue;
    const offset=map.cell/2-.85;
    add('locker',locker.id,{x:locker.x+locker.dx*offset,z:locker.z+locker.dz*offset},'Dolaba saklan');
  }
  for(const [id,point] of Object.entries(map.stations)){
    if(id==='camera'){
      const {wx,wz,dx,dz}=mapDetails(map).stationMounts.camera;
      // Both keyboards work from the front and sides of the console.
      const along=clamp((p.x-wx)*dz-(p.z-wz)*dx,-.78,.78);
      const x=wx-dx*.98+along*dz,z=wz-dz*.98-along*dx;
      const d=Math.hypot(p.x-x,p.z-z);
      if(d<3.25&&visible(map,s.doors,p,{x,z}))choices.push({kind:'station',id,x,z,d,label:'Kameraları izle'});
    }else add('station',id,atPair(point),STATIONS[id]);
  }
  map.doors.forEach((door,i)=>add('door',i,door,door.label+' • '+(s.doors[i]?'kapat':'aç')));
  return choices;
}
export function mission(s){
  const carrier=item=>s.players.find(p=>p.bag.includes(item));
  if(!s.flags.service)return carrier('key')?'Servis anahtarı ekipte. Jeneratör kapağını aç.':'Servis anahtarını bul.';
  if(!s.flags.generator)return carrier('fuse')?'Seramik sigortayı jeneratöre tak.':'Jeneratör için seramik sigortayı bul.';
  if(!s.flags.power)return 'Dağıtım panosundan elektriği geri ver.';
  if(!s.flags.unlocked)return s.flags.clue?'Nöbet defterindeki kodu şifre terminaline gir.':'Nöbet defterini bul ve tahliye kodunu oku.';
  return 'Tahliye kapısını aç ve dışarı çık.';
}
