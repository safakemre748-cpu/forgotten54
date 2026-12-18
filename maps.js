// Authored floor plans. One source of geometry is used by rendering, navigation and game rules.
import {furnish,station,officeDesk} from './assets/environment/fixtures.js';
export const MAPS = [
  { id:'hospital', name:'Karadere Psikiyatri Hastanesi', short:'Hastane', description:'Nöbetçi masası boş. Bodrumdaki jeneratör durduğundan beri kapalı servisin telefonları çalıyor.' },
  { id:'village', name:'Sarnıç Köyü', short:'Köy', description:'Çan kulesinin altında bir köy meydanı, taş evler ve sisin yuttuğu eski bir su yolu.' },
  { id:'forest', name:'Kuzgun Ormanı', short:'Orman', description:'Gözetleme kulübesini, kayıp kampı ve kesim sahasını dar patikalar birbirine bağlıyor.' },
  { id:'inn', name:'Sahil Pansiyonu', short:'Pansiyon', description:'Resepsiyondaki zil sustu. Misafir odalarından kış bahçesine açılan servis yolunu bul.' },
  { id:'lab', name:'Eşik Araştırma İstasyonu', short:'Laboratuvar', description:'Yeraltındaki arşiv kasetleri hâlâ dönüyor. Yalıtım sektörü karantinaya alınmış.' }
];

function createPlan(id, width, depth, cell, surface, outdoors = false) {
  const grid = Array.from({length:depth}, () => Array(width).fill('#'));
  const rooms = [], doors = [], sites = [];
  const point = (c,r) => [c*cell,r*cell];
  function carve(c,r) { grid[r][c]='.'; }
  function rect(x1,z1,x2,z2) {
    for(let z=z1;z<=z2;z++) for(let x=x1;x<=x2;x++) carve(x,z);
  }
  function line(points) {
    for(let i=1;i<points.length;i++){
      let [x,z]=points[i-1]; const [endX,endZ]=points[i];
      carve(x,z);
      while(x!==endX){x+=Math.sign(endX-x);carve(x,z);}
      while(z!==endZ){z+=Math.sign(endZ-z);carve(x,z);}
    }
  }
  function room(x1,z1,x2,z2,kind,label,roof=true) {
    rect(x1,z1,x2,z2);
    rooms.push({x1,z1,x2,z2,kind,label,roof});
  }
  function door(c,r,axis,label,secret=false) {
    carve(c,r);doors.push({x:c*cell,z:r*cell,axis,label,secret});
  }
  function loot(c,r,label) { sites.push({x:c*cell,z:r*cell,label}); }
  function finish(spawn,creature,stations,ramp=null) {
    const [cx,cz]=stations.camera;
    const office=rooms.find(r=>cx>=r.x1&&cx<=r.x2&&cz>=r.z1&&cz<=r.z2);
    office.label='Ofis';office.office=true;
    for(const door of doors){
      const x=Math.round(door.x/cell),z=Math.round(door.z/cell);
      const gap=Math.max(office.x1-x,0,x-office.x2)+Math.max(office.z1-z,0,z-office.z2);
      if(!door.secret&&gap===1)door.label='Ofis';
    }
    return {...MAPS.find(m=>m.id===id),grid:grid.map(row=>row.join('')),cell,surface,outdoors,
      rooms,doors,sites,spawn:point(...spawn),creature:point(...creature),ramp,
      stations:Object.fromEntries(Object.entries(stations).map(([k,v])=>[k,point(...v)]))};
  }
  return {rect,line,room,door,loot,finish};
}

function hospital(){
  const p=createPlan('hospital',17,26,2.8,'concrete');
  p.rect(8,1,8,24);
  const wards=[
    [1,1,6,4,'morgue','Morg'],[1,6,6,9,'plant','Kazan dairesi'],
    [1,11,6,14,'records','Hasta arşivi'],[1,16,6,19,'surgery','Müdahale odası'],
    [2,21,6,24,'reception','Danışma'],[10,1,15,4,'isolation','Tecrit'],
    [10,6,15,9,'hydro','Hidroterapi'],[10,11,15,14,'ward','Kadın koğuşu'],
    [10,16,15,19,'ward','Erkek koğuşu'],[10,21,14,24,'canteen','Yemekhane']
  ];
  for(const r of wards)p.room(...r);
  for(const [z,left,right] of [[3,'Morg','Tecrit'],[7,'Teknik servis','Hidroterapi'],[12,'Arşiv','Koğuş B'],[17,'Müdahale','Koğuş A'],[22,'Danışma','Yemekhane']]){
    p.door(7,z,'z',left);p.door(9,z,'z',right);
  }
  p.door(3,5,'x','Soğuk oda');
  p.door(13,10,'x','Servis geçidi',true);
  p.door(3,15,'x','Personel kapısı');
  p.door(12,20,'x','Mutfak geçidi');
  p.door(8,10,'x','Bodrum yangın kapısı');
  [[4,2,'Morg'],[6,7,'Kazan dairesi'],[2,8,'Atölye'],[2,12,'Arşiv'],[5,14,'Dosyalık'],[3,17,'Müdahale'],
    [6,19,'Nöbet masası'],[3,23,'Danışma'],[12,2,'Tecrit'],[14,7,'Hidroterapi'],[10,9,'Çamaşır odası'],[12,12,'Koğuş B'],
    [14,14,'İlaç dolabı'],[12,18,'Koğuş A'],[14,16,'Hemşire odası'],[11,23,'Yemekhane']].forEach(s=>p.loot(...s));
  return p.finish([8,23],[8,2],{exit:[8,24],panel:[1,9],generator:[2,6],keypad:[10,2],camera:[2,22]},
    {axis:'z',from:11*2.8,to:8*2.8,drop:1.55});
}

function village() {
  const p=createPlan('village',25,22,3.05,'stone',true);
  p.rect(8,8,15,14); // market square
  p.line([[2,12],[8,12]]);p.line([[13,2],[13,8]]);p.line([[15,11],[23,11],[23,18],[17,18]]);
  p.line([[11,14],[11,19],[4,19]]);p.line([[8,10],[6,10],[6,8],[7,8],[7,4]]);p.line([[7,5],[8,5]]);
  p.room(2,2,5,6,'cottage','Muhtarın evi');p.door(6,4,'z','Ahşap bahçe kapısı');
  p.room(8,2,11,6,'chapel','Eski şapel');p.door(12,4,'z','Şapel kapısı');
  p.room(15,2,19,6,'smith','Demirci');p.door(14,3,'z','Demirci kapısı');
  p.room(18,8,21,9,'barn','Ambar');p.door(20,10,'x','Ambar kepengi');
  p.room(17,13,20,16,'cottage','Kuyu evi');p.door(18,17,'x','Kuyu evi kapısı');
  p.room(13,16,16,19,'plant','Trafo evi');p.door(12,18,'z','Trafo kapısı');
  p.room(2,13,6,16,'tavern','Kahvehane');p.door(4,17,'x','Arka kapı',true);p.line([[4,18],[4,19]]);
  [[3,3,'Muhtarın evi'],[5,6,'Ocak'],[8,5,'Şapel'],[10,2,'Çan odası'],[17,4,'Demirci'],[15,6,'Demirci deposu'],
    [19,8,'Ambar'],[21,9,'Tahıl deposu'],[18,14,'Kuyu evi'],[20,16,'Pencere'],[13,17,'Trafo'],[15,19,'Atölye'],
    [2,15,'Kahvehane'],[5,14,'Kiler'],[9,11,'Pazar meydanı'],[14,13,'Çeşme']].forEach(s=>p.loot(...s));
  return p.finish([11,13],[13,2],{exit:[2,12],panel:[16,17],generator:[14,16],keypad:[10,6],camera:[3,2]});
}

function forest(){
  const p=createPlan('forest',28,25,2.9,'earth',true);
  p.room(11,17,16,21,'camp','Kayıp kamp',false);p.room(3,11,7,15,'clearing','Dere yatağı',false);
  p.room(2,3,6,6,'watch','Yangın gözetleme');p.room(11,2,15,5,'logging','Kesim sahası',false);
  p.room(20,4,24,8,'clearing','Taş ocağı',false);p.room(19,12,24,15,'plant','Pompa istasyonu');
  p.room(21,19,25,22,'cabin','Ormancı kulübesi');
  p.line([[12,17],[12,15],[8,15],[8,13],[7,13]]);
  p.line([[4,11],[4,8],[5,8],[5,6]]);p.door(5,7,'x','Gözetleme kapısı');
  p.line([[6,4],[8,4],[8,3],[11,3]]);p.line([[14,5],[14,9],[11,9],[11,12],[13,12],[13,17]]);
  p.line([[15,3],[18,3],[18,6],[20,6]]);p.line([[23,8],[23,10],[21,10],[21,12]]);p.door(21,11,'x','Pompa istasyonu');
  p.line([[22,15],[22,17],[24,17],[24,19]]);p.door(24,18,'x','Kulübe kapısı');
  p.line([[21,21],[18,21],[18,20],[16,20]]);p.door(20,21,'z','Odunluk geçidi',true);
  p.line([[19,13],[17,13],[17,11],[14,11],[14,9]]);p.line([[14,21],[14,23],[11,23]]);
  [[12,20,'Kamp ateşi'],[16,17,'İlk yardım çadırı'],[5,14,'Dere'],[3,11,'Dere yatağı'],[3,5,'Gözetleme'],
    [6,3,'Telsiz odası'],[11,4,'Kereste'],[14,2,'Kesim sahası'],[22,7,'Taş ocağı'],[24,4,'Vinç temeli'],
    [19,14,'Pompa'],[23,12,'Kablo rafı'],[22,22,'Ormancı evi'],[25,20,'Odunluk'],[14,10,'Ana patika']].forEach(s=>p.loot(...s));
  return p.finish([14,20],[17,12],{exit:[11,23],panel:[24,13],generator:[20,12],keypad:[2,3],camera:[21,19]});
}

function inn(){
  const p=createPlan('inn',21,21,2.65,'wood');
  p.rect(9,2,9,18);p.rect(4,10,16,10);p.rect(7,15,12,18);
  p.room(1,2,4,7,'guest','Oda 101');p.room(6,2,7,7,'guest','Oda 102');
  p.room(11,2,14,7,'guest','Oda 103');p.room(16,2,19,7,'library','Okuma salonu');
  p.door(5,4,'z','Bitişik odalar',true);p.door(8,5,'z','Oda 102');p.door(10,5,'z','Oda 103');p.door(15,6,'z','Kütüphane');
  p.line([[3,7],[3,9],[4,9],[4,10]]);p.door(3,8,'x','Oda 101');
  p.line([[18,7],[18,9],[16,9],[16,10]]);p.door(18,8,'x','Okuma salonu');
  p.room(1,12,5,17,'kitchen','Mutfak');p.door(4,11,'x','Mutfak');
  p.room(7,12,12,14,'reception','Resepsiyon');p.room(14,12,19,17,'dining','Kış bahçesi');p.door(16,11,'x','Kış bahçesi');
  p.door(6,14,'z','Servis kapısı');p.door(13,14,'z','Bahçe salonu');
  p.room(2,19,6,19,'plant','Çamaşırhane');p.door(5,18,'x','Çamaşırhane');
  [[2,2,'Oda 101'],[4,7,'Banyo'],[6,3,'Oda 102'],[7,7,'Sandık'],[12,3,'Oda 103'],[14,7,'Misafir masası'],[17,4,'Okuma salonu'],
    [19,7,'Pencere'],[1,13,'Mutfak'],[3,16,'Kiler'],[7,12,'Resepsiyon'],[10,14,'Posta rafı'],[15,13,'Kış bahçesi'],[19,17,'Veranda'],[3,19,'Çamaşırhane']].forEach(s=>p.loot(...s));
  return p.finish([9,17],[18,5],{exit:[9,18],panel:[5,19],generator:[2,19],keypad:[1,7],camera:[7,13]});
}

function lab(){
  const p=createPlan('lab',24,22,2.75,'metal');
  p.rect(3,5,20,5);p.rect(3,5,3,16);p.rect(3,16,20,16);p.rect(20,5,20,16);
  p.rect(12,6,12,15);
  p.room(2,1,7,3,'storage','Numune deposu');p.door(4,4,'x','Kriyo deposu');
  p.room(10,1,14,3,'control','Merkez kontrol');p.door(12,4,'x','Merkez kontrol');
  p.room(17,1,21,3,'plant','Hava arıtma');p.door(19,4,'x','Filtre odası');
  p.room(5,7,10,13,'wetlab','Islak laboratuvar');p.door(4,10,'z','Sektör A');p.door(11,11,'z','Numune geçidi',true);
  p.room(14,7,18,13,'isolation','Yalıtım hücreleri');p.door(19,9,'z','Yalıtım');p.door(13,8,'z','Dekontaminasyon');
  p.room(1,18,6,20,'reception','Güvenlik');p.door(3,17,'x','Güvenlik kontrolü');
  p.room(9,18,14,20,'server','Veri kasası');p.door(12,17,'x','Veri kasası');
  p.room(17,18,22,20,'plant','Güç merkezi');p.door(20,17,'x','Güç merkezi');
  [[2,2,'Depo'],[6,3,'Kriyo tankı'],[10,2,'Merkez kontrol'],[14,3,'Anons odası'],[18,2,'Hava arıtma'],[21,3,'Filtre'],
    [6,8,'Islak laboratuvar'],[9,13,'Numune rafı'],[15,12,'Yalıtım'],[18,7,'Steril dolap'],[2,19,'Güvenlik'],[5,20,'Giriş'],
    [10,19,'Veri kasası'],[14,20,'Yedek diskler'],[17,19,'Güç merkezi'],[22,18,'Röle']].forEach(s=>p.loot(...s));
  return p.finish([3,16],[20,6],{exit:[1,20],panel:[22,20],generator:[18,18],keypad:[17,13],camera:[11,1]});
}

const plans = Object.fromEntries([hospital(),village(),forest(),inn(),lab()].map(m=>[m.id,m]));
export function getMap(id) { return plans[id] || plans.hospital; }
// Keep the architecture fixed and remount service equipment within its assigned room each shift.
export function getMissionMap(id,seed=0) {
  const base=getMap(id),stations={...base.stations},cell=base.cell;
  let state=seed>>>0;
  const draw=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*n);};
  for(const name of ['generator','panel','keypad']){
    const [x,z]=stations[name],room=roomAt(base,x,z);
    if(!room)continue;
    const spots=[];
    for(let r=room.z1;r<=room.z2;r++)for(let c=room.x1;c<=room.x2;c++){
      const xx=c*cell,zz=r*cell;
      if(base.grid[r][c]!=='.'||Math.hypot(xx-x,zz-z)>cell*3.1)continue;
      if(![[0,1],[1,0],[0,-1],[-1,0]].some(([dc,dr])=>base.grid[r+dr]?.[c+dc]==='#'))continue;
      if(base.doors.some(d=>Math.hypot(d.x-xx,d.z-zz)<cell*1.1)||base.sites.some(p=>p.x===xx&&p.z===zz))continue;
      if(Object.entries(stations).some(([k,p])=>k!==name&&p[0]===xx&&p[1]===zz))continue;
      spots.push([xx,zz]);
    }
    if(spots.length)stations[name]=spots[draw(spots.length)];
  }
  return {...base,stations};
}
export function floorY(map,x,z) {
  if(!map.ramp)return 0;
  const {axis,from,to,drop}=map.ramp;
  return -drop*Math.max(0,Math.min(1,((axis==='x'?x:z)-from)/(to-from)));
}
export function roomAt(map,x,z) {
  const c=Math.round(x/map.cell),r=Math.round(z/map.cell);
  return map.rooms.find(a=>c>=a.x1&&c<=a.x2&&r>=a.z1&&r<=a.z2);
}

export const WALL_DIRECTIONS=[[0,-1],[1,0],[0,1],[-1,0]];
const layoutCache=new WeakMap();
export function mapDetails(map) {
  if(layoutCache.has(map))return layoutCache.get(map);
  const cell=map.cell,half=cell/2,w=map.grid[0].length,stationList=Object.entries(map.stations);
  const open=(c,r)=>map.grid[r]?.[c]==='.';
  const features=new Map(),obstacles=new Map(),stationMounts={},lockers=[];
  const add=(c,r,b)=>{
    const key=r*w+c,list=obstacles.get(key)||[];list.push(b);obstacles.set(key,list);
  };
  // Find footprint from the same original furniture catalogue that draws the scene.
  // Bounding boxes cover the occupied volume and keep the navigation cell centre free.
  function measure(fn){
    let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
    function part(x,y,z,hw,hh,hd){
      if(y-hh>1.82||y+hh<.075)return;
      x0=Math.min(x0,x-hw);x1=Math.max(x1,x+hw);z0=Math.min(z0,z-hd);z1=Math.max(z1,z+hd);
    }
    const rec={
      b:(m,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>part(x,y,z,
        Math.abs(Math.cos(ry))*w/2+Math.abs(Math.sin(ry))*d/2+Math.abs(Math.sin(rz))*h/2,
        h/2,Math.abs(Math.cos(ry))*d/2+Math.abs(Math.sin(ry))*w/2+Math.abs(Math.sin(rx))*h/2),
      e:(m,x,y,z,a,b,c)=>part(x,y,z,a,b,c),
      c:(m,x,y,z,rt,rb,h,rx=0,ry=0,rz=0)=>{
        // Project the actual cylinder axis. A fan facing the aisle has only its
        // axial thickness in Z; its circular radius occupies the X/Y plane.
        const rad=Math.max(rt,rb),sx=Math.sin(rx),cx=Math.cos(rx),sy=Math.sin(ry);
        const sz=Math.sin(rz),cz=Math.cos(rz);
        const project=u=>Math.abs(u)*h/2+rad*Math.sqrt(Math.max(0,1-u*u));
        part(x,y,z,project(-Math.cos(ry)*sz),project(cx*cz-sx*sy*sz),project(sx*cz+cx*sy*sz));
      },
      rod:(m,x,y,z,u,v,t,rad)=>part((x+u)/2,(y+v)/2,(z+t)/2,Math.abs(x-u)/2+rad,Math.abs(y-v)/2+rad,Math.abs(z-t)/2+rad),
      sign:()=>{}
    };
    fn(rec);return Number.isFinite(x0)?[x0,x1,z0,z1]:null;
  }
  function attach(c,r,wx,wz,dx,dz,bounds){
    if(!bounds)return;
    const [x0,x1,z0,z1]=bounds;
    const points=[[x0,z0],[x0,z1],[x1,z0],[x1,z1]].map(([x,z])=>[wx-dz*x-dx*z,wz+dx*x-dz*z]);
    add(c,r,[Math.min(...points.map(p=>p[0])),Math.max(...points.map(p=>p[0])),
      Math.min(...points.map(p=>p[1])),Math.max(...points.map(p=>p[1]))]);
  }
  // Reserve an entire wall bay for each hideout, before dressing the other walls.
  const reserved=new Map();
  for(const room of map.rooms){
    if(!room.roof||room.kind==='plant')continue;
    const choices=[];
    for(let r=room.z1;r<=room.z2;r++)for(let c=room.x1;c<=room.x2;c++){
      const x=c*cell,z=r*cell;
      if(!open(c,r)||stationList.some(([,pos])=>pos[0]===x&&pos[1]===z))continue;
      if(map.sites.some(q=>q.x===x&&q.z===z)||map.doors.some(d=>Math.hypot(d.x-x,d.z-z)<cell*1.1))continue;
      for(const [side,[dx,dz]] of WALL_DIRECTIONS.entries()){
        if(!open(c+dx,r+dz))choices.push({c,r,side,dx,dz,x,z});
      }
    }
    if(!choices.length)continue;
    const bay=choices[(room.x1*7+room.z1*5)%choices.length];
    const {c,r,x,z,dx,dz}=bay;
    const wx=x+dx*half,wz=z+dz*half;
    const id=lockers.length;
    lockers.push({id,x,z,dx,dz,wx,wz,label:room.label});
    reserved.set(r*w+c,bay.side);
    attach(c,r,wx,wz,dx,dz,[-.47,.47,0,.73]);
  }
  const extents=new Map();
  for(let r=0;r<map.grid.length;r++)for(let c=0;c<w;c++){
    if(!open(c,r))continue;
    const x=c*cell,z=r*cell,room=roomAt(map,x,z);
    if(!room||map.doors.some(d=>d.x===x&&d.z===z)||stationList.some(([,p])=>p[0]===x&&p[1]===z))continue;
    const indoor=!map.outdoors||room.roof,kinds=Array(4).fill(null);
    if(reserved.has(r*w+c)){
      kinds[reserved.get(r*w+c)]={type:'hideout'};
      features.set(r*w+c,kinds);
      continue;
    }
    let decorated=false;
    for(const [s,[dx,dz]] of WALL_DIRECTIONS.entries()){
      if(open(c+dx,r+dz))continue;
      const k=c*53+r*31+s*83;
      if(indoor&&k%5===0){kinds[s]={type:'window'};continue;}
      if(decorated||(indoor?k%3===0:(c*19+r*71+s)%4!==0))continue;
      const variant=indoor?Math.floor(k/3):c*57+r+s;
      kinds[s]={type:'furniture',variant};decorated=true;
      const kind=room.office?'office':room.kind,ck=kind+'|'+variant;
      if(!extents.has(ck))extents.set(ck,measure(rec=>furnish(rec,kind,variant)));
      attach(c,r,x+dx*half,z+dz*half,dx,dz,extents.get(ck));
    }
    features.set(r*w+c,kinds);
  }
  for(const [kind,[x,z]] of stationList){
    const c=Math.round(x/cell),r=Math.round(z/cell);let best=WALL_DIRECTIONS[0],distance=Infinity;
    for(const d of WALL_DIRECTIONS){let n=1;while(n<20&&open(c+d[0]*n,r+d[1]*n))n++;
      if(n<distance){distance=n;best=d;}}
    const [dx,dz]=best,near=distance===1;
    const offset=near?half-.025:Math.max(1.2,half-.06);
    const wx=x+dx*offset,wz=z+dz*offset;
    stationMounts[kind]={wx,wz,dx,dz,near};
    attach(c,r,wx,wz,dx,dz,measure(rec=>station(rec,kind)));
  }
  for(const d of map.doors){
    const width=Math.min(1.46,cell-.45),c=Math.round(d.x/cell),r=Math.round(d.z/cell);
    for(const side of [-1,1]){
      const a=side*half,b=side*(width/2-.025),lo=Math.min(a,b),hi=Math.max(a,b);
      add(c,r,d.axis==='x'?[d.x+lo,d.x+hi,d.z-.13,d.z+.13]:[d.x-.13,d.x+.13,d.z+lo,d.z+hi]);
    }
  }
  const room=map.rooms.find(r=>r.office);
  const c=Math.floor((room.x1+room.x2-1)/2),r=Math.floor((room.z1+room.z2-1)/2);
  const desk={x:(c+.5)*cell,z:(r+.5)*cell},bounds=measure(officeDesk);
  for(const col of [c,c+1])for(const row of [r,r+1])attach(col,row,desk.x,desk.z,0,-1,bounds);
  const result={features,obstacles,stationMounts,lockers,desk};layoutCache.set(map,result);return result;
}
export function detailBlocked(map,x,z,radius=.29) {
  const {obstacles}=mapDetails(map),w=map.grid[0].length,cell=map.cell;
  for(let r=Math.round((z-radius)/cell);r<=Math.round((z+radius)/cell);r++){
    for(let c=Math.round((x-radius)/cell);c<=Math.round((x+radius)/cell);c++){
      const boxes=obstacles.get(r*w+c);
      if(boxes?.some(([x0,x1,z0,z1])=>x+radius>x0&&x-radius<x1&&z+radius>z0&&z-radius<z1))return true;
    }
  }
  return false;
}
