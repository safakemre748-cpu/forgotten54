// Rebuild the original self-contained models with: node tools/model-build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const out = fileURLToPath(new URL('../public/assets/models/', import.meta.url));
fs.mkdirSync(out, { recursive: true });
const tau = Math.PI * 2;
const add = (a,b) => a.map((p,i)=>p+b[i]);
const sub = (a,b) => a.map((p,i)=>p-b[i]);
const mul = (a,b) => a.map(p=>p*b);
const cross = ([x,y,z],[u,v,w]) => [y*w-z*v,z*u-x*w,x*v-y*u];
const unit = a => mul(a, 1/(Math.hypot(...a)||1));
const crcTab = Array.from({length:256},(_,v)=>{for(let b=0;b<8;b++) v = v&1 ? 0xedb88320^(v>>>1) : v>>>1; return v>>>0;});
function pngChunk(type, data) {
  const header = Buffer.from(type), size = Buffer.alloc(4), sum=Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  let crc = 0xffffffff;
  for(const byte of Buffer.concat([header,data])) crc=crcTab[(crc^byte)&255]^(crc>>>8);
  sum.writeUInt32BE((~crc)>>>0);
  return Buffer.concat([size,header,data,sum]);
}
// Seamless close-range grain, twill and enamel imperfections for PBR base color/normal maps.
function texture(kind, normal) {
  const n=128, height=new Float32Array(n*n), clamp=x=>Math.max(0,Math.min(255,Math.round(x)));
  let seed = 173+kind.length;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296;};
  const noise=Array.from({length:n*n},random);
  const sample=(x,y)=>height[((y+n)%n)*n+((x+n)%n)];
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const grain=noise[y*n+x]-.5;
    const low=Math.sin(tau*x/n*3+Math.cos(tau*y/n*2))*Math.sin(tau*y/n*4);
    if(kind==='weave') height[y*n+x]=.22*Math.sin(tau*(x+y)/8)+.12*Math.cos(tau*y/4)+.11*Math.sin(tau*x/2.03)+grain*.39+low*.15;
    else if(kind==='hide') height[y*n+x]=grain*.66 + .16*Math.abs(Math.sin(tau*y/32+Math.sin(tau*x/32)*3))+low*.17;
    else height[y*n+x]=grain*.37+low*.14 + .07*Math.sin(tau*y/8);
  }
  const scan=Buffer.alloc(n*(n*3+1));
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const i=y*(n*3+1)+1+x*3,h=sample(x,y);
    if(normal){const v=unit([-(sample(x+1,y)-sample(x-1,y))*.55,-(sample(x,y+1)-sample(x,y-1))*.55,1]); for(let c=0;c<3;c++) scan[i+c]=clamp(127.5+127.5*v[c]);}
    else {const v=clamp(219+48*h); scan[i]=v;scan[i+1]=clamp(v-1);scan[i+2]=clamp(v-3);}
  }
  const hd=Buffer.alloc(13);hd.writeUInt32BE(n,0);hd.writeUInt32BE(n,4);hd[8]=8;hd[9]=2;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),pngChunk('IHDR',hd),pngChunk('IDAT',deflateSync(scan,{level:9})),pngChunk('IEND',Buffer.alloc(0))]);
}
const swatches = {
  jacket:['486366',.83,.02,'weave'], lining:['222c2e',.92,0,'weave'], webbing:['393f39',.88,0,'weave'],
  pants:['384044',.88,0,'weave'], seam:['84918b',.9,0,'weave'], leather:['493d33',.65,.01,'hide'],
  rubber:['242729',.71,0,'hide'], dark:['11171a',.65,.02], iron:['58646a',.5,.68,'metal'],
  nickel:['a7b4b3',.36,.79,'metal'], brass:['a88b51',.51,.6,'metal'], glass:['1c393e',.16,.63],
  enamel:['ad8851',.40,.45,'metal'],
  ivory:['c5c0ab',.62,.04,'hide'], pale:['99978c',.82,0,'hide'], cloth:['454a46',.93,0,'weave'],
  shade:['262b2a',.96,0,'weave'], cable:['382f2a',.76,0,'hide'], red:['a1442f',.58,.16,'metal'],
  amber:['c6a36c',.74,.02,'weave'], lamp:['ddd5a1',.2,.2,null,[.28,.26,.16]], glow:['90d5bc',.32,.2,null,[.16,.43,.34]],
  paper:['b9a27e',.92,0,'weave'], ink:['424747',.82,0], screen:['253e40',.25,.34],
};
const textures = new Map();
const pad=(buf,fill=0)=>Buffer.concat([buf,Buffer.alloc((4-buf.length%4)%4,fill)]);
const linear=v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);
class Model {
  constructor(name){
    this.name=name; this.nodes=[]; this.chunks=[]; this.views=[]; this.accessors=[]; this.meshes=[];this.mats=[];this.images=[];this.tex=[];this.textures=new Map();this.materials=new Map(); this.offset=0;
    this.root=this.joint(name);
  }
  joint(name,parent,at=[0,0,0]){
    const n={name,translation:at,groups:new Map(),children:[],index:this.nodes.length}; this.nodes.push(n);
    if(parent) parent.children.push(n.index);
    return n;
  }
  group(n,m){
    if(!n.groups.has(m)) n.groups.set(m,{p:[],uv:[],idx:[]});return n.groups.get(m);
  }
  geom(n,mat,p,uv,idx) {
    const g=this.group(n,mat),start=g.p.length/3;
    g.p.push(...p.flat());g.uv.push(...uv.flat());for(const value of idx)g.idx.push(value+start);
  }
  sheet(n,mat,p,uv,idx) {
    this.geom(n,mat,p,uv,idx);this.geom(n,mat,p,uv,idx.slice().reverse());
  }
  // Sections are [height, half width, half depth, center x, center z, radial ripple].
  profile(n,m,sections,sides=20){
    const p=[],uv=[],idx=[];
    for(let row=0;row<sections.length;row++){
      const [y,rx,rz,cx=0,cz=0,ripple=0]=sections[row];
      for(let i=0;i<=sides;i++){const a=i*tau/sides, r=1+ripple*Math.cos(a*7+row*.13);
        p.push([cx+Math.sin(a)*rx*r,y,cz+Math.cos(a)*rz*r]);uv.push([i/sides*2,2*(1-row/(sections.length-1))]);}
    }
    for(let row=0;row<sections.length-1;row++) for(let i=0;i<sides;i++){const a=row*(sides+1)+i,b=a+sides+1;idx.push(a,a+1,b+1,a,b+1,b);}
    for(const [row,sgn] of [[0,-1],[sections.length-1,1]]){
      const [y,rx,rz,cx=0,cz=0]=sections[row];if(rx*rz<1e-7)continue;
      const cap=p.length;p.push([cx,y,cz]);uv.push([.5,.5]);
      for(let i=0;i<=sides;i++){const x=p[row*(sides+1)+i];p.push(x.slice());uv.push([.5+(x[0]-cx)/(2*rx),.5+(x[2]-cz)/(2*rz)]);}
      for(let i=0;i<sides;i++){const a=cap+1+i;idx.push(...(sgn>0?[cap,a,a+1]:[cap,a+1,a]));}
    }
    this.geom(n,m,p,uv,idx);
  }
  oval(n,m,c,r,sides=18,rows=10){
    const s=[];for(let i=0;i<=rows;i++){const a=(i/rows-.5)*Math.PI;s.push([c[1]+Math.sin(a)*r[1],Math.max(.0001,Math.cos(a))*r[0],Math.max(.0001,Math.cos(a))*r[2],c[0],c[2]]);}this.profile(n,m,s,sides);
  }
  box(n,m,c,size){
    const [x,y,z]=size.map(v=>v/2);
    const a=[[-x,-y,-z],[x,-y,-z],[x,y,-z],[-x,y,-z],[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z]];
    const p=[],uv=[],idx=[];
    for(const face of [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]]){
      const i=p.length;for(const j of face)p.push(add(c,a[j]));uv.push([0,0],[0,1],[1,1],[1,0]);idx.push(i,i+1,i+2,i,i+2,i+3);}
    this.geom(n,m,p,uv,idx);
  }
  tube(n,m,start,end,r1,r2=r1,sides=12){
    const axis=unit(sub(end,start)), ref=Math.abs(axis[1])<.8?[0,1,0]:[1,0,0];
    const u=unit(cross(axis,ref)),v=cross(axis,u),p=[],uv=[],idx=[];
    for(const [j,c,r] of [[0,start,r1],[1,end,r2]]){
      for(let i=0;i<=sides;i++){const a=i*tau/sides;p.push(add(c,add(mul(u,r*Math.cos(a)),mul(v,r*Math.sin(a)))));uv.push([i/sides,j]);}
    }
    for(let i=0;i<sides;i++){const b=i+sides+1;idx.push(i,i+1,b+1,i,b+1,b);}
    for(const [row,c] of [[0,start],[1,end]]){const cap=p.length;p.push(c);uv.push([.5,.5]);for(let i=0;i<=sides;i++){p.push(p[row*(sides+1)+i]);uv.push([.5+.5*Math.cos(tau*i/sides),.5+.5*Math.sin(tau*i/sides)]);}for(let i=0;i<sides;i++){const a=cap+1+i;idx.push(...(row?[cap,a,a+1]:[cap,a+1,a]));}}
    this.geom(n,m,p,uv,idx);
  }
  cord(n,m,points,r,sides=8){
    for(let i=1;i<points.length;i++)this.tube(n,m,points[i-1],points[i],r,r,sides);
    for(const c of points.slice(1,-1))this.oval(n,m,c,[r,r,r],sides,5);
  }
  view(buf,target){
    const i=this.views.length;this.views.push({buffer:0,byteOffset:this.offset,byteLength:buf.length,...(target?{target}:{})}); const b=pad(buf);this.chunks.push(b);this.offset+=b.length;return i;
  }
  accessor(arr,type,dim,target,bounds=false){
    const a={bufferView:this.view(Buffer.from(arr.buffer,arr.byteOffset,arr.byteLength),target),componentType:type,count:arr.length/dim,type:['','SCALAR','VEC2','VEC3'][dim]};
    if(bounds){a.min=Array(dim).fill(Infinity);a.max=Array(dim).fill(-Infinity);for(let i=0;i<arr.length;i++){const j=i%dim;a.min[j]=Math.min(a.min[j],arr[i]);a.max[j]=Math.max(a.max[j],arr[i]);}}
    return this.accessors.push(a)-1;
  }
  texIndex(kind,normal) {
    const key=kind+normal;
    if(!this.textures.has(key)){if(!textures.has(key))textures.set(key,texture(kind,normal));const source=this.images.push({bufferView:this.view(textures.get(key)),mimeType:'image/png',name:key})-1;this.textures.set(key,this.tex.push({source,sampler:0})-1);}
    return this.textures.get(key);
  }
  material(k) {
    if(this.materials.has(k)) return this.materials.get(k);
    const [hex,rough,metal,t,em]=swatches[k];
    const color=hex.match(/../g).map(v=>linear(parseInt(v,16)/255));
    const pbr={baseColorFactor:[...color,1],roughnessFactor:rough,metallicFactor:metal};
    const mat={name:k,pbrMetallicRoughness:pbr};
    if(t){pbr.baseColorTexture={index:this.texIndex(t,false)};mat.normalTexture={index:this.texIndex(t,true),scale:.45};}
    if(em)mat.emissiveFactor=em;
    this.materials.set(k,this.mats.push(mat)-1);return this.materials.get(k);
  }
  write() {
    const nodes=this.nodes.map(n=>{
      const obj={name:n.name,translation:n.translation};if(n.children.length)obj.children=n.children;
      const prim=[];
      for(const [mat,g] of n.groups){
        const normals=new Float32Array(g.p.length);
        for(let i=0;i<g.idx.length;i+=3){const tri=g.idx.slice(i,i+3),[a,b,c]=tri.map(j=>g.p.slice(j*3,j*3+3));const f=cross(sub(b,a),sub(c,a));for(const j of tri)for(let k=0;k<3;k++)normals[j*3+k]+=f[k];}
        // Merge coincident smooth seam normals without rounding hard edges such as box corners.
        for(let i=0;i<normals.length;i+=3){const v=unit(normals.slice(i,i+3));if(!Math.hypot(...v))v[1]=1;normals.set(v,i);}
        const indices=g.p.length/3>65535?new Uint32Array(g.idx):new Uint16Array(g.idx);
        prim.push({material:this.material(mat),attributes:{POSITION:this.accessor(new Float32Array(g.p),5126,3,34962,true),NORMAL:this.accessor(normals,5126,3,34962),TEXCOORD_0:this.accessor(new Float32Array(g.uv),5126,2,34962)},indices:this.accessor(indices,indices.BYTES_PER_ELEMENT===4?5125:5123,1,34963)});
      }
      if(prim.length)obj.mesh=this.meshes.push({name:n.name,primitives:prim})-1;
      return obj;
    });
    const doc={asset:{version:'2.0',generator:'The Forgotten original procedural atelier',copyright:'CC0 1.0'},scene:0,scenes:[{nodes:[0]}],nodes,meshes:this.meshes,materials:this.mats,buffers:[{byteLength:this.offset}],bufferViews:this.views,accessors:this.accessors};
    if(this.tex.length)Object.assign(doc,{images:this.images,textures:this.tex,samplers:[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}]});
    const json=pad(Buffer.from(JSON.stringify(doc)),0x20),bin=Buffer.concat(this.chunks),header=Buffer.alloc(20),bh=Buffer.alloc(8);
    header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+bin.length,8);header.writeUInt32LE(json.length,12);header.write('JSON',16);bh.writeUInt32LE(bin.length);bh.write('BIN\0',4);
    const file=path.join(out,this.name+'.glb');fs.writeFileSync(file,Buffer.concat([header,json,bh,bin]));console.log(path.basename(file),fs.statSync(file).size);
  }
}

function glove(m,n,side,creature=false) {
  const skin=creature?'pale':'leather', s=side, stretch=creature?1.8:1;
  m.oval(n,skin,[0,-.033,0],[.044,.063,.031]);
  if(!creature)m.oval(n,'rubber',[s*.008,-.034,.017],[.039,.04,.016]);
  for(let i=0;i<4;i++){
    const x=s*(i-1.5)*.018, len=([.064,.081,.088,.075][i])*stretch;
    const a=[x,-.067,-.002],b=[x+s*(i-1.3)*.004,-.067-len*.53,-.013],c=[x+s*(i-1.3)*.007,-.067-len,-.031];
    m.tube(n,skin,a,b,.011,.01);m.oval(n,skin,b,[.01,.012,.011]);m.tube(n,skin,b,c,.01,creature?.002:.007);
    if(!creature)m.oval(n,'rubber',c,[.007,.009,.008]);
  }
  m.cord(n,skin,[[-s*.027,-.025,-.014],[-s*.05,-.065,-.03],[-s*.043,-.085,-.046]],.013);
}
function player() {
  const m=new Model('warden'), hips=m.joint('Pelvis',m.root,[0,.942,0]);
  m.profile(hips,'pants',[[-.16,.105,.08],[-.11,.18,.122],[.015,.164,.121],[.10,.136,.10]]);
  const t=m.joint('Chest',hips,[0,.06,0]);
  m.profile(t,'jacket',[[-.015,.16,.111],[.026,.18,.122],[.058,.185,.128,0,0,.013],[.095,.164,.119],[.21,.175,.13],[.31,.209,.147],[.39,.228,.134],[.435,.187,.116],[.47,.096,.084]],26);
  m.profile(t,'lining',[[.429,.098,.091],[.47,.105,.10],[.495,.087,.079]]);
  m.profile(t,'webbing',[[.02,.183,.13],[.061,.185,.132]]);
  m.box(t,'iron',[0,.045,-.129],[.055,.035,.014]);m.box(t,'dark',[0,.046,-.138],[.037,.018,.004]);
  m.cord(t,'iron',[[.005,.084,-.121],[.005,.22,-.133],[.005,.33,-.15],[.005,.448,-.113]],.003);
  m.box(t,'brass',[.006,.39,-.140],[.01,.021,.006]);
  for(const s of [-1,1]){
    // Shoulder straps follow the ribcage around to the canvas work pack.
    const strap=[[s*.135,.118,-.096],[s*.145,.26,-.112],[s*.144,.382,-.119],[s*.145,.446,-.048],[s*.15,.44,.08],[s*.13,.338,.131]];
    for(let i=1;i<strap.length;i++)m.tube(t,'webbing',strap[i-1],strap[i],.021,.021,10);
    m.box(t,'iron',[s*.145,.283,-.131],[.048,.033,.012]);m.box(t,'webbing',[s*.145,.283,-.139],[.031,.017,.005]);
    m.oval(t,'jacket',[s*.096,.184,-.117],[.058,.064,.023]);m.box(t,'lining',[s*.096,.215,-.137],[.09,.011,.006]);
    m.box(t,'brass',[s*.096,.212,-.141],[.009,.008,.004]);
    m.oval(t,'leather',[s*.16,.047,-.063],[.036,.045,.046]);
  }
  m.oval(t,'webbing',[0,.22,.14],[.145,.193,.092]);m.oval(t,'lining',[0,.197,.207],[.108,.105,.034]);
  m.box(t,'leather',[0,.293,.218],[.153,.021,.014]);m.box(t,'brass',[0,.293,.229],[.029,.022,.007]);
  m.box(t,'amber',[-.09,.347,-.14],[.053,.034,.006]);
  for(let i=0;i<3;i++)m.box(t,'ink',[-.09,.34+i*.005,-.144],[.037-i*.006,.002,.002]);
  for(const s of [-1,1]){
    // Rolled storm collar and stitched patch-pocket flaps sit against the coat surface.
    const collar=[[s*.027,.459,-.088],[s*.092,.454,-.082],[s*.128,.425,-.088],[s*.095,.381,-.133],[s*.062,.409,-.137]];
    m.sheet(t,'webbing',collar,[[0,1],[.6,1],[1,.7],[.6,0],[.1,.35]],[0,1,2,0,2,3,0,3,4]);
    m.cord(t,'jacket',[collar[2],collar[3],collar[4]],.0035,8);
    const flap=[[s*.047,.220,-.143],[s*.135,.219,-.116],[s*.131,.193,-.128],[s*.089,.181,-.147],[s*.047,.194,-.148]];
    m.sheet(t,'jacket',flap,[[0,1],[1,1],[1,.2],[.5,0],[0,.2]],[0,1,2,0,2,3,0,3,4]);
    m.cord(t,'webbing',[flap[2],flap[3],flap[4]],.002,8);
    m.oval(t,'brass',[s*.087,.194,-.148],[.0055,.0055,.0025],10,5);
    for(let i=0;i<3;i++){
      const yy=.095+i*.012;m.cord(t,'webbing',[[s*.017,yy,-.123],[s*.047,yy+.012,-.121],[s*.084,yy+.023,-.11]],.0019,6);
    }
    m.cord(t,'lining',[[s*.195,.358,-.061],[s*.174,.388,-.091],[s*.143,.405,-.109]],.003,8);
  }
  const h=m.joint('Head',t,[0,.477,0]);
  m.profile(h,'lining',[[0,.062,.07],[.032,.078,.08],[.06,.076,.079]]);
  m.profile(h,'jacket',[[.038,.078,.091,0,.008,.04],[.064,.103,.103,0,.008,.045],[.156,.109,.112,0,.014,.025],[.231,.094,.098,0,.014,.02],[.268,.065,.064,0,.014,.02],[.284,.012,.012,0,.014]],36);
  m.oval(h,'rubber',[0,.145,-.079],[.094,.107,.058],26);
  m.oval(h,'rubber',[0,.088,-.111],[.063,.052,.047]);
  m.profile(h,'rubber',[[.082,.023,.017,0,-.135],[.101,.038,.031,0,-.131],[.125,.032,.032,0,-.122],[.149,.019,.019,0,-.122],[.175,.014,.012,0,-.123],[.19,.012,.009,0,-.118]],22);
  for(const s of [-1,1]){
    m.oval(h,'leather',[s*.044,.167,-.119],[.045,.041,.017],20);
    m.oval(h,'nickel',[s*.044,.168,-.128],[.037,.032,.01]);
    m.oval(h,'glass',[s*.044,.169,-.136],[.032,.027,.007]);
    for(const angle of [-.65,.65,2.45,-2.45]){
      m.oval(h,'iron',[s*.044+Math.sin(angle)*.04,.167+Math.cos(angle)*.033,-.126],[.0025,.0025,.002],10,5);
    }
    m.cord(h,'rubber',[[s*.066,.133,-.115],[s*.05,.118,-.138],[s*.041,.099,-.147],[s*.034,.082,-.147]],.0035,8);
    m.cord(h,'webbing',[[s*.078,.155,-.094],[s*.108,.163,-.016],[s*.101,.17,.043]],.014);
    m.cord(h,'lining',[[s*.081,.196,-.109],[s*.043,.211,-.12],[s*.011,.2,-.119]],.0055);
    m.tube(h,'rubber',[s*.049,.091,-.115],[s*.086,.085,-.142],.024,.028,20);
    m.tube(h,'iron',[s*.078,.086,-.139],[s*.088,.084,-.145],.029,.028,20);
    m.tube(h,'dark',[s*.089,.084,-.146],[s*.09,.084,-.147],.022,.022,18);
    for(let i=-2;i<=2;i++)m.tube(h,'iron',[s*.083,.084+i*.006,-.157],[s*.101,.084+i*.006,-.139],.0014,.0014,8);
  }
  m.tube(h,'iron',[0,.104,-.14],[0,.098,-.164],.033,.032,26);
  m.tube(h,'rubber',[0,.098,-.164],[0,.098,-.166],.028,.028,26);
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)if(i*i+j*j<=6)
    m.oval(h,'iron',[j*.0085,.098+i*.0085,-.166],[.0024,.0024,.0013],8,4);
  const headlamp=m.joint('Style0',h);
  m.profile(headlamp,'webbing',[[.211,.104,.109,0,.007],[.231,.102,.107,0,.007]],30);
  m.box(headlamp,'rubber',[0,.225,-.105],[.077,.044,.029]);
  m.tube(headlamp,'iron',[0,.224,-.111],[0,.224,-.137],.022,.023,20);
  m.tube(headlamp,'ivory',[0,.224,-.137],[0,.224,-.138],.018,.018,20);
  const filter=m.joint('Style1',h);
  for(const side of [-1,1]){
    const p=[side*.076,.082,-.117],q=[side*.116,.068,-.165];
    m.tube(filter,'webbing',p,q,.034,.043,26);
    for(let i=1;i<=4;i++){const t=i/4,start=add(p,mul(sub(q,p),t)),end=add(start,mul(sub(q,p),.055));m.tube(filter,'iron',start,end,.035+t*.009,.035+t*.009,24);}
    m.tube(filter,'dark',q,add(q,[side*.005,-.002,-.006]),.036,.036,24);
    for(let i=-2;i<3;i++)m.tube(filter,'iron',[q[0]-side*.014,q[1]+i*.008,q[2]-.019],[q[0]+side*.017,q[1]+i*.008,q[2]+.006],.0018,.0018,8);
  }
  const helmet=m.joint('Style2',h);
  m.profile(helmet,'enamel',[[.198,.117,.135,0,-.007],[.204,.13,.155,0,-.009],[.214,.132,.155,0,-.009],[.226,.112,.12,0,.004],[.268,.106,.113,0,.006],[.299,.079,.092,0,.006],[.324,.035,.051,0,.006],[.329,.008,.022,0,.006]],36);
  m.cord(helmet,'brass',[[0,.229,-.115],[0,.28,-.092],[0,.318,-.044],[0,.33,.014],[0,.319,.06],[0,.291,.102]],.006);
  m.box(helmet,'ivory',[0,.248,-.112],[.029,.012,.0035]);
  const headset=m.joint('Style3',h);
  for(const side of [-1,1]){
    m.cord(headset,'iron',[[side*.03,.281,.012],[side*.081,.26,.015],[side*.111,.204,.005],[side*.116,.145,.006]],.005);
    m.oval(headset,'rubber',[side*.105,.152,.003],[.031,.057,.038]);
    m.oval(headset,'iron',[side*.120,.15,.005],[.024,.044,.028]);
  }
  m.cord(headset,'dark',[[-.129,.128,-.01],[-.13,.106,-.05],[-.11,.084,-.113],[-.056,.09,-.159]],.0045);
  m.oval(headset,'rubber',[-.052,.09,-.159],[.014,.008,.008]);
  const highvis=m.joint('ExtraCoat',t);
  for(const side of [-1,1]){
    const stripe=[[side*.163,.348,-.096],[side*.156,.391,-.105],[side*.144,.432,-.066],[side*.14,.446,-.013]];
    for(let i=1;i<stripe.length;i++)m.tube(highvis,'amber',stripe[i-1],stripe[i],.008,.008,8);
  }
  for(const s of [-1,1]){
    const side=s<0?'L':'R',arm=m.joint('Arm'+side,t,[s*.204,.38,0]);
    m.profile(arm,'jacket',[[-.273,.055,.055,s*.024,-.006],[-.241,.067,.065,s*.022,.008],[-.205,.063,.061,s*.022,.005],[-.115,.066,.07,s*.014,0],[-.04,.08,.082,s*.004,0],[.012,.066,.075],[.046,.036,.047]],18);
    m.oval(arm,'lining',[s*.03,-.226,.037],[.048,.042,.032]);
    if(s<0){m.box(arm,'amber',[s*.065,-.113,-.028],[.01,.045,.043]);m.box(arm,'ink',[s*.073,-.112,-.03],[.006,.008,.03]);}
    const fore=m.joint('Fore'+side,arm,[s*.024,-.257,.001]);
    m.profile(fore,'jacket',[[-.241,.043,.042,0,-.02],[-.218,.056,.049,0,-.018],[-.183,.05,.058,0,-.01],[-.095,.064,.068],[0,.052,.055],[.017,.039,.045]],18);
    m.profile(fore,'leather',[[-.248,.044,.043,0,-.02],[-.220,.048,.047,0,-.019]]);
    const hand=m.joint('Hand'+side,fore,[0,-.246,-.018]);glove(m,hand,s);
    const leg=m.joint('Leg'+side,hips,[s*.095,-.067,0]);
    m.profile(leg,'pants',[[-.398,.067,.075],[-.35,.074,.08],[-.27,.076,.081,0,.009],[-.11,.097,.101],[0,.086,.093]],20);
    m.oval(leg,'webbing',[s*.061,-.185,.006],[.041,.086,.063]);
    m.oval(leg,'lining',[0,-.345,-.043],[.065,.074,.044]);
    const shin=m.joint('Shin'+side,leg,[0,-.39,0]);
    m.profile(shin,'pants',[[-.325,.056,.059],[-.257,.064,.07,0,.012],[-.195,.069,.08,0,.024],[-.07,.068,.07],[.012,.058,.065]],18);
    const boot=m.joint('Boot'+side,shin,[0,-.30,0]);
    m.profile(boot,'leather',[[-.154,.066,.126,0,-.038],[-.132,.072,.132,0,-.042],[-.105,.071,.123,0,-.041],[-.082,.068,.1,0,-.02],[-.038,.066,.065],[.042,.068,.071],[.075,.058,.064]],20);
    m.profile(boot,'rubber',[[-.171,.066,.132,0,-.044],[-.163,.075,.143,0,-.045],[-.144,.073,.139,0,-.044]]);
    for(let i=0;i<4;i++){const y=-.086+i*.026,z=-.084+i*.006;m.tube(boot,'cable',[-.036,y,z],[.036,y+.013,z+.006],.003);m.tube(boot,'cable',[.036,y,z],[-.036,y+.013,z+.006],.003);}
  }
  m.write();
}

function creature() {
  const m=new Model('listener'), hips=m.joint('Pelvis',m.root,[0,1.05,.055]);
  m.profile(hips,'shade',[[-.22,.112,.109],[-.12,.148,.13],[.06,.112,.119],[.1,.099,.118]],24);
  const t=m.joint('Chest',hips,[0,.024,-.016]);
  m.profile(t,'cloth',[[-.15,.161,.147,0,.009,.1],[-.06,.127,.13,0,0,.1],[.09,.125,.138,0,-.017,.08],[.21,.172,.158,0,-.038,.07],[.39,.237,.175,0,-.064,.05],[.49,.216,.153,0,-.085,.05],[.56,.133,.129,0,-.105,.04],[.64,.07,.09,0,-.138]],28);
  // Overlapping scraps of the heavy sound-proofing apron.
  for(let i=0;i<18;i++){
    const a=i*tau/18, edge=i%3===0?.41:.24+((i*7)%9)*.018, d=Math.cos(a),x=Math.sin(a),w=.035;
    const pts=[[x*.132-w*d,.085,.006+d*.14+w*x],[x*.132+w*d,.085,.006+d*.14-w*x],[x*.183+w*d*.68,-edge,.016+d*.19-w*x*.68],[x*.18-w*d*.68,-edge+.036,.016+d*.189+w*x*.68]];
    m.sheet(t,i%2?'shade':'cloth',pts,[[0,0],[1,0],[1,1],[0,1]],[0,1,2,0,2,3]);
  }
  for(const s of [-1,1]){
    for(let k=0;k<5;k++){
      const y=.175+k*.053, bow=-.188-k*.015;
      m.cord(t,'shade',[[s*.012,y,bow],[s*.074,y+.034,bow+.004],[s*.135,y+.045,bow+.032],[s*(.162+k*.006),y+.026,bow+.069]],.009);
      m.cord(t,'cloth',[[s*.031,y+.009,bow-.003],[s*.074,y+.04,bow+.002],[s*.135,y+.05,bow+.029]],.004);
    }
    m.cord(t,'cable',[[s*.09,.58,-.194],[s*.172,.45,-.204],[s*.102,.22,-.184],[s*.067,.039,-.153],[s*.132,-.12,-.09]],.014);
    for(let k=0;k<4;k++){
      const x=.034+k*.014;m.cord(t,'shade',[[s*x,.161,-.176+k*.008],[s*(x-.016),.1,-.156+k*.006],[s*x,.036,-.142+k*.006],[s*(x+.031),-.093,-.147+k*.006]],.0045);
    }
  }
  const h=m.joint('Head',t,[0,.55,-.147]);
  m.profile(h,'shade',[[.006,.067,.075,0,.014],[.09,.112,.105,0,.004],[.245,.129,.13,0,.013],[.349,.117,.12,0,.025],[.417,.073,.093,0,.035],[.447,.017,.033,0,.037]],28);
  // A convex porcelain listening plate, with a single recessed acoustic slit.
  m.profile(h,'ivory',[[.018,.017,.028,0,-.081],[.05,.057,.036,0,-.085],[.107,.089,.042,0,-.094],[.195,.105,.052,0,-.093],[.267,.105,.049,0,-.082],[.326,.082,.039,0,-.067],[.355,.053,.028,0,-.053]],30);
  m.oval(h,'iron',[0,.183,-.144],[.022,.069,.006]);m.oval(h,'dark',[0,.182,-.150],[.014,.058,.003],20);
  for(let i=-4;i<5;i++)m.tube(h,'iron',[-.011,.183+i*.011,-.153],[.011,.183+i*.011,-.153],.0018);
  for(const s of [-1,1]){
    m.cord(h,'pale',[[s*.012,.275,-.129],[s*.036,.26,-.132],[s*.068,.249,-.117],[s*.093,.255,-.104]],.004);
    for(const [x,y,z] of [[.083,.191,-.123],[.052,.088,-.123],[.061,.304,-.104]])m.oval(h,'brass',[s*x,y,z],[.0045,.0045,.004]);
    m.cord(h,'cable',[[s*.091,.29,-.066],[s*.115,.212,-.009],[s*.118,.079,.001],[s*.084,.023,.036]],.012);
    m.cord(h,'pale',[[s*.026,.313,-.115],[s*.051,.293,-.119],[s*.061,.278,-.12]],.0018,6);
    m.cord(h,'pale',[[s*.089,.162,-.124],[s*.072,.14,-.132],[s*.053,.129,-.14],[s*.047,.102,-.137]],.0018,6);
    m.cord(h,'pale',[[s*.072,.14,-.132],[s*.08,.114,-.123]],.0013,6);
    const side=s<0?'L':'R',arm=m.joint('Arm'+side,t,[s*.204,.426,-.059]);
    m.profile(arm,'cloth',[[-.405,.044,.045,s*.056,-.018,.14],[-.31,.047,.049,s*.04,.008,.08],[-.175,.052,.061,s*.018,.015,.1],[-.041,.084,.084,0,.005,.17],[.054,.068,.079],[.088,.029,.045]],18);
    const fore=m.joint('Fore'+side,arm,[s*.055,-.392,-.014]);
    m.profile(fore,'pale',[[-.377,.025,.028,s*.019,-.043],[-.28,.026,.033,s*.013,-.029],[-.139,.041,.048,0,-.019],[-.075,.047,.05],[.012,.032,.038]],18);
    m.profile(fore,'shade',[[-.172,.05,.051,0,-.019,.18],[-.14,.05,.051,0,-.015,.1],[-.065,.054,.057,0,0,.12],[.024,.041,.048]],18);
    for(let k=0;k<3;k++)m.cord(fore,'cloth',[[s*(.015-k*.011),-.158,-.061],[s*(.025-k*.01),-.236,-.047],[s*(.031-k*.009),-.358,-.065]],.003);
    const hand=m.joint('Hand'+side,fore,[s*.019,-.373,-.04]);glove(m,hand,s,true);
    const leg=m.joint('Leg'+side,hips,[s*.075,-.098,0]);
    m.profile(leg,'shade',[[-.44,.047,.054,0,-.05],[-.349,.056,.062,0,-.028],[-.16,.069,.071],[.033,.062,.07]],18);
    const shin=m.joint('Shin'+side,leg,[0,-.422,-.046]);
    m.profile(shin,'cloth',[[-.443,.033,.036,0,.037],[-.31,.034,.042,0,.041],[-.19,.048,.057,0,.05],[-.043,.051,.046,0,.008],[.016,.042,.043]],18);
    m.oval(shin,'pale',[0,-.472,.006],[.047,.051,.108]);
    for(let k=0;k<3;k++){const x=(k-1)*.025;m.tube(shin,'pale',[x,-.489,-.052],[x*1.23,-.508,-.147+Math.abs(k-1)*.021],.016,.005);}
  }
  m.write();
}

function equipment() {
  const m=new Model('equipment'), part=k=>m.joint('gear_'+k,m.root);
  const light=part('light');
  const ring=(z0,z1,r0,r1,mat)=>m.tube(light,mat,[0,0,z0],[0,0,z1],r0,r1,32);
  // Knurled metal torch, recessed lens, bezel, raised switch and leather lanyard.
  ring(.103,-.077,.025,.030,'rubber');ring(.111,.098,.029,.03,'iron');
  for(let i=0;i<13;i++)ring(.091-i*.01,.087-i*.01,.027,.027,'iron');
  for(let i=0;i<12;i++){
    const a=i*tau/12;m.tube(light,'rubber',[Math.cos(a)*.03,Math.sin(a)*.03,-.079],[Math.cos(a)*.028,Math.sin(a)*.028,-.041],.0024,.0024,6);
  }
  ring(-.076,-.111,.03,.046,'iron');ring(-.109,-.15,.046,.051,'rubber');
  for(let i=0;i<3;i++)ring(-.119-i*.009,-.122-i*.009,.047+i*.0014,.047+i*.0014,'iron');
  ring(-.15,-.159,.052,.052,'nickel');ring(-.160,-.161,.044,.044,'glass');
  ring(-.161,-.162,.012,.012,'lamp');
  const brigade=m.joint('BrassFittings',light);
  for(const z of [.064,.04,-.024])m.tube(brigade,'brass',[0,0,z],[0,0,z-.006],.03,.03,28);
  m.oval(light,'rubber',[0,.029,-.056],[.012,.006,.017]);m.oval(light,'red',[0,.033,-.056],[.006,.003,.009]);
  m.cord(light,'leather',[[.012,0,.105],[.022,-.02,.137],[.013,-.057,.15],[-.005,-.051,.142],[-.006,-.008,.108]],.0028);
  const battery=part('battery');
  m.tube(battery,'amber',[0,-.044,0],[0,.036,0],.017,.017,24);m.tube(battery,'dark',[0,.013,0],[0,.042,0],.018,.018,24);
  m.tube(battery,'nickel',[0,.041,0],[0,.045,0],.017,.017);m.tube(battery,'nickel',[0,.044,0],[0,.05,0],.007,.007);
  for(let i=0;i<4;i++)m.box(battery,'ink',[0,-.011+i*.004,-.017],[.012-i*.002,.0018,.002]);
  const radio=part('radio');
  m.box(radio,'rubber',[0,-.008,0],[.068,.135,.041]);m.box(radio,'iron',[0,-.012,-.021],[.058,.12,.006]);
  m.tube(radio,'rubber',[-.021,.061,0],[-.025,.169,.004],.006,.003,10);
  m.tube(radio,'dark',[.018,.059,0],[.018,.074,0],.011,.011,16);
  m.box(radio,'screen',[0,.025,-.027],[.05,.029,.005]);m.box(radio,'glow',[-.01,.026,-.03],[.021,.004,.002]);
  for(let i=0;i<7;i++)m.box(radio,'dark',[0,-.012-i*.006,-.027],[.04-(i%2)*.003,.0025,.003]);
  m.box(radio,'red',[-.036,.011,0],[.006,.032,.017]);
  const key=part('key');
  const points=Array.from({length:17},(_,i)=>[Math.cos(tau*i/16)*.021,.04+Math.sin(tau*i/16)*.022,0]);
  m.cord(key,'brass',points,.004,8);m.box(key,'brass',[0,-.01,0],[.012,.06,.005]);
  m.box(key,'brass',[.009,-.03,0],[.018,.006,.005]);m.box(key,'brass',[.007,-.019,0],[.014,.005,.005]);
  m.box(key,'red',[-.037,.036,0],[.035,.023,.004]);m.cord(key,'iron',[[-.018,.047,0],[-.026,.051,0],[-.032,.04,0]],.002);
  function fasteners(n,w,h,z){
    for(const s of [-1,1])for(const e of [-1,1]){const x=s*w,y=e*h;
      m.tube(n,'iron',[x,y,z+.003],[x,y,z-.002],.004,.004,10);
      m.box(n,'dark',[x,y,z-.0025],[.0048,.0014,.001]);}
  }
  const tablet=part('tablet');
  m.box(tablet,'rubber',[0,0,0],[.202,.141,.023]);m.box(tablet,'iron',[0,0,-.013],[.186,.129,.004]);
  m.box(tablet,'screen',[0,0,-.016],[.166,.105,.003]);fasteners(tablet,.092,.059,-.017);
  for(let i=0;i<6;i++)m.box(tablet,'glass',[-.051+i*.02,0,-.018],[.001,.09,.001]);
  for(let i=0;i<4;i++)m.box(tablet,'glass',[0,-.03+i*.02,-.018],[.145,.001,.001]);
  m.cord(tablet,'glow',[[-.05,-.01,-.019],[-.024,-.006,-.019],[-.016,.015,-.019],[.003,-.02,-.019],[.019,.006,-.019],[.05,.008,-.019]],.0013,6);
  const sensor=part('sensor');
  m.box(sensor,'webbing',[0,-.008,0],[.072,.107,.037]);m.box(sensor,'iron',[0,-.009,-.019],[.065,.098,.005]);
  m.oval(sensor,'ivory',[0,.012,-.022],[.026,.029,.013]);
  for(let i=-2;i<=2;i++)m.cord(sensor,'glass',[[i*.006,-.005,-.031],[i*.008,.01,-.035],[i*.006,.029,-.032]],.0012);
  m.oval(sensor,'glow',[0,-.028,-.024],[.005,.005,.002]);fasteners(sensor,.024,.039,-.025);
  const cam=part('nightcam');
  m.box(cam,'rubber',[0,0,0],[.098,.071,.08]);m.box(cam,'iron',[-.003,.005,-.039],[.088,.058,.01]);
  m.tube(cam,'rubber',[.019,.003,-.043],[.019,.003,-.084],.028,.027,24);
  m.tube(cam,'nickel',[.019,.003,-.083],[.019,.003,-.088],.028,.026,24);m.tube(cam,'glass',[.019,.003,-.088],[.019,.003,-.089],.021,.021,22);
  for(let i=0;i<6;i++)m.oval(cam,'glow',[-.033+i%2*.009,.01+Math.floor(i/2)*.009,-.045],[.003,.003,.002]);
  m.box(cam,'leather',[.052,-.001,0],[.009,.04,.068]);m.box(cam,'screen',[0,.002,.041],[.07,.043,.006]);
  const doc=part('document');
  m.box(doc,'leather',[0,0,0],[.151,.194,.009]);m.box(doc,'paper',[0,0,-.006],[.143,.186,.004]);
  m.box(doc,'iron',[0,.086,-.009],[.047,.016,.006]);m.box(doc,'red',[-.034,.058,-.009],[.052,.008,.002]);
  for(let i=0;i<13;i++)m.box(doc,'ink',[-.008+(i%5)*.003,.04-i*.007,-.009],[.10-i%3*.014,.0016,.001]);
  const fuse=part('fuse');
  m.tube(fuse,'ivory',[0,-.035,0],[0,.035,0],.02,.02,22);
  for(const s of [-1,1]){m.tube(fuse,'brass',[0,s*.026,0],[0,s*.046,0],.021,.021,22);m.box(fuse,'nickel',[0,s*.053,0],[.014,.016,.004]);}
  m.box(fuse,'red',[0,0,-.019],[.014,.021,.003]);
  m.write();
}
function firstPerson(){
  const m=new Model('sleeves'),n=m.joint('Grip',m.root);
  // Hand and arm extend towards -Z. The camera sees the inner wrist and back of the glove.
  m.tube(n,'jacket',[.248,-.28,.27],[.071,-.088,.056],.091,.057,24);
  const sleeveLine=[[.241,-.23,.257],[.17,-.166,.168],[.11,-.104,.09],[.077,-.068,.057]];
  m.cord(n,'seam',sleeveLine,.0022);
  for(let i=0;i<4;i++){
    const q=i/17, p=[.095+q*.14,-.107-q*.15,.082+q*.14];
    m.tube(n,'lining',p,add(p,[-.005,.004,-.005]),.060+q*.028,.056+q*.028,18);
  }
  m.tube(n,'leather',[.084,-.099,.065],[.059,-.068,.038],.06,.048,22);
  m.tube(n,'rubber',[.057,-.067,.04],[.047,-.057,.029],.05,.046,22);
  const cuff=m.joint('ExtraCuff',n);
  m.tube(cuff,'amber',[.094,-.11,.08],[.09,-.105,.074],.061,.061,20);
  m.oval(n,'leather',[.036,-.041,.01],[.039,.052,.054],20);
  m.oval(n,'rubber',[.059,-.039,.012],[.021,.037,.041]);
  for(let i=0;i<4;i++){
    const z=-.04+i*.023,dy=i*.0015;
    m.cord(n,'leather',[[.033,-.037+dy,z],[.007,-.047+dy,z-.004],[-.021,-.035+dy,z-.003],[-.027,-.009+dy,z]],.0105);
    m.oval(n,'rubber',[-.027,-.007+dy,z],[.009,.011,.01]);
    m.oval(n,'leather',[.061,-.037+dy,z+.005],[.01,.015,.012]);
  }
  m.cord(n,'leather',[[.04,-.014,.027],[.037,.005,.014],[.025,.019,-.003],[.003,.021,-.016]],.013);
  m.oval(n,'rubber',[.002,.021,-.016],[.013,.009,.012]);
  m.write();
}
player();
creature();
equipment();
firstPerson();
