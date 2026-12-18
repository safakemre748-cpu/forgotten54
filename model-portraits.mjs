// Regenerates the four menu portraits from the exact playable GLBs without a display or GPU.
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {deflateSync, inflateSync} from 'node:zlib';
import * as THREE from 'three';

globalThis.self = globalThis;
globalThis.ProgressEvent ??= class { constructor(type, init) { Object.assign(this, {type}, init); } };
const nativeFetch = globalThis.fetch;
globalThis.fetch = async request => {
  const url = new URL(request.url || request);
  return url.protocol === 'file:' ? new Response(await fs.readFile(fileURLToPath(url))) : nativeFetch(request);
};
globalThis.createImageBitmap = async blob => {
  const data = Buffer.from(await blob.arrayBuffer()), width=data.readUInt32BE(16), height=data.readUInt32BE(20);
  // model-build.mjs writes RGB PNG with filter 0.
  const blocks = [];
  for(let i=8; i<data.length;) {
    const length=data.readUInt32BE(i);
    if(data.toString('ascii',i+4,i+8)==='IDAT') blocks.push(data.subarray(i+8,i+8+length));
    i+=length+12;
  }
  return {width,height,pixels:inflateSync(Buffer.concat(blocks)),close(){}};
};
const {makeActor,preloadActors,updateActor}=await import('../public/actors.js');
await preloadActors();

const w=960,h=1120, targetWidth=w/2,targetHeight=h/2;
const crcTable=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function chunk(type,data) {
  const out=Buffer.alloc(12+data.length);out.writeUInt32BE(data.length);out.write(type,4);data.copy(out,8);
  let c=0xffffffff;for(const b of out.subarray(4,-4)) c=crcTable[(c^b)&255]^(c>>>8);out.writeUInt32BE((~c)>>>0,out.length-4);return out;
}
function textureChannel(image,u,v,k) {
  if(!image?.pixels) return 1;
  const x=Math.floor((u-Math.floor(u))*image.width), y=Math.floor((v-Math.floor(v))*image.height);
  return image.pixels[y*(1+image.width*3)+1+x*3+k]/255;
}
function clamp(v){return Math.max(0,Math.min(1,v));}
const linear=v=>v<.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);
const vec=(x,y,z)=>new THREE.Vector3(x,y,z).normalize();
const dot=(a,x,y,z)=>a.x*x+a.y*y+a.z*z;
const key=vec(-.66,.93,-.8), fill=vec(.64,.14,-.76),rim=vec(.87,.62,.44);
const grades=[[.55,.74,.68],[.86,.71,.48],[.62,.76,.57],[.69,.62,.78]];
function render(variant) {
  const actor=makeActor('player',variant);
  actor.rotation.y=[.19,-.18,.25,-.24][variant];
  updateActor(actor,{time:1.25+variant*.23});
  const rig=actor.userData.motion.joints;
  rig.Head.rotation.y=-actor.rotation.y*.35;
  rig.Chest.rotation.z=(variant%2?1:-1)*.019;
  actor.updateMatrixWorld(true);
  const camera=new THREE.OrthographicCamera(-.259,.259,.302,-.302,.01,4);
  camera.position.set(.08,1.56,-1.5);
  camera.lookAt(0,1.509,0);camera.updateMatrixWorld(true);
  const view=vec(camera.position.x,camera.position.y-1.51,camera.position.z);
  const half=key.clone().add(view).normalize(), halfRim=rim.clone().add(view).normalize();
  const width=w, height=h, depth=new Float32Array(w*h).fill(Infinity),rgb=new Float32Array(w*h*3);
  actor.traverseVisible(mesh=>{
    if(!mesh.isMesh) return;
    const g=mesh.geometry,idx=g.index.array,mat=mesh.material,positions=g.attributes.position, norms=g.attributes.normal, uv=g.attributes.uv;
    const verts=[],normalMatrix=new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    for(let i=0;i<positions.count;i++){
      const world=new THREE.Vector3().fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld);
      const projected=world.clone().project(camera),normal=new THREE.Vector3().fromBufferAttribute(norms,i).applyMatrix3(normalMatrix).normalize();
      verts.push({x:(.5+.5*projected.x)*width,y:(.5-.5*projected.y)*height,z:-world.clone().applyMatrix4(camera.matrixWorldInverse).z,nx:normal.x,ny:normal.y,nz:normal.z,u:uv.getX(i),v:uv.getY(i)});
    }
    const swatch=mat.color,albedo=mat.map?.image,nrm=mat.normalMap?.image,met=mat.metalness;
    for(let p=0;p<idx.length;p+=3){
      const a=verts[idx[p]],b=verts[idx[p+1]],c=verts[idx[p+2]];
      const det=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);
      if(det>=-.001) continue;
      const minX=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x))),maxX=Math.min(width,Math.ceil(Math.max(a.x,b.x,c.x)));
      const minY=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y))),maxY=Math.min(height,Math.ceil(Math.max(a.y,b.y,c.y)));
      for(let y=minY;y<maxY;y++)for(let x=minX;x<maxX;x++){
        const l=((b.y-c.y)*(x+.5-c.x)+(c.x-b.x)*(y+.5-c.y))/det,m=((c.y-a.y)*(x+.5-c.x)+(a.x-c.x)*(y+.5-c.y))/det,k=1-l-m;
        if(l<0||m<0||k<0)continue;
        const pos=y*w+x,z=l*a.z+m*b.z+k*c.z;if(z>=depth[pos])continue;depth[pos]=z;
        let nx=l*a.nx+m*b.nx+k*c.nx,ny=l*a.ny+m*b.ny+k*c.ny,nz=l*a.nz+m*b.nz+k*c.nz;
        const u=l*a.u+m*b.u+k*c.u,v=l*a.v+m*b.v+k*c.v;
        if(nrm){
          const sx=(textureChannel(nrm,u,v,0)-.5)*.34,sy=(textureChannel(nrm,u,v,1)-.5)*.34;
          nx+=sx*(1-Math.abs(nx));ny+=sy*(1-Math.abs(ny));
        }
        const inv=1/(Math.hypot(nx,ny,nz)||1);nx*=inv;ny*=inv;nz*=inv;
        const kd=Math.max(0,dot(key,nx,ny,nz)),fd=Math.max(0,dot(fill,nx,ny,nz)),rd=Math.max(0,dot(rim,nx,ny,nz));
        const fresnel=Math.pow(1-Math.max(0,dot(view,nx,ny,nz)),3);
        const grain=albedo?linear(textureChannel(albedo,u,v,0)):1;
        const tight=8+Math.pow(1-mat.roughness,3)*150;
        const spec=Math.pow(Math.max(0,dot(half,nx,ny,nz)),tight)*(.02+.27*met)*(.8+.2*grain);
        const edge=(.018+.23*met)*Math.pow(Math.max(0,dot(halfRim,nx,ny,nz)),tight*.49);
        const shiny=mat.name==='glass'||mat.name==='lamp';
        const reflection=shiny?Math.exp(-((nx*.82+ny*.34-.19)**2)/.008)*(.08+.14*Math.max(0,ny))*(1+fresnel):0;
        const i=pos*3, bounce=.13+.09*clamp(ny+.3);
        rgb[i]=swatch.r*grain*(bounce+.50*fd+3.1*kd+1.02*rd)+spec*1.05+edge*.74+reflection*.9+mat.emissive.r;
        rgb[i+1]=swatch.g*grain*(bounce+.66*fd+2.52*kd+1.3*rd)+spec*.84+edge+reflection+mat.emissive.g;
        rgb[i+2]=swatch.b*grain*(bounce+.85*fd+1.94*kd+1.49*rd)+spec*.60+edge*1.12+reflection*1.1+mat.emissive.b;
      }
    }
  });
  const pixels=Buffer.alloc((targetWidth*3+1)*targetHeight);
  const tint=grades[variant];
  let seed=39119;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let oy=0;oy<targetHeight;oy++)for(let ox=0;ox<targetWidth;ox++){
    const xf=ox/targetWidth,yf=oy/targetHeight;
    const vignette=1-.42*clamp((xf-.52)**2*2.1+(yf-.36)**2*.85);
    const halo=Math.exp(-((xf-.38)**2/.14+(yf-.27)**2/.27));
    const fog=.0022+.012*halo+.0025*Math.cos((xf+yf*.4)*13)*halo;
    const bkg=tint.map(c=>fog*c+.0006),sample=[0,0,0];
    for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){
      const x=ox*2+dx,y=oy*2+dy,pos=y*w+x,z=depth[pos];let ao=1;
      if(Number.isFinite(z)){
        for(const [ix,iy] of [[-5,-5],[6,-3],[-12,9],[13,-9],[0,-23],[-24,-3],[18,14],[0,11]]){
          const xx=x+ix,yy=y+iy;if(xx<0||xx>=w||yy<0||yy>=h)continue;
          const rise=z-depth[yy*w+xx];if(rise>.004&&rise<.095)ao-=.038*(1-rise/.095);
        }
      }
      for(let c=0;c<3;c++)sample[c]+=(Number.isFinite(z)?rgb[pos*3+c]*ao:bkg[c])*.25;
    }
    const grain=(random()-.5)*2.8,off=oy*(targetWidth*3+1)+1+ox*3;
    for(let c=0;c<3;c++){
      const v=sample[c]*vignette, mapped=v*(1+v*.13)/(v+.72);
      pixels[off+c]=Math.min(255,Math.max(0,Math.round(255*clamp(mapped<.0031308?12.92*mapped:1.055*Math.pow(mapped,1/2.4)-.055)+grain)));
    }
  }
  const hdr=Buffer.alloc(13);hdr.writeUInt32BE(targetWidth);hdr.writeUInt32BE(targetHeight,4);hdr[8]=8;hdr[9]=2;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hdr),chunk('IDAT',deflateSync(pixels,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
for(let i=0;i<4;i++) {
  const file=new URL('../public/assets/models/portrait-'+i+'.png',import.meta.url);
  await fs.writeFile(file,render(i));console.log(fileURLToPath(file));
}
