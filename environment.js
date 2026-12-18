import * as THREE from 'three';
import {floorY,roomAt,mapDetails,WALL_DIRECTIONS as directions} from './maps.js';
import {makeMaterials,plaque,random} from './assets/environment/materials.js';
import {securityCameras} from './security.js';
import {furnish,plantTree,station,officeDesk} from './assets/environment/fixtures.js';

const TAU=Math.PI*2;
const lampColors={hospital:0xc8dfcb,inn:0xf3c189,lab:0xb5dbdf,village:0xe5bb86,forest:0xc3d1ac};
const fallbackQuality={low:0,medium:1,high:2,ultra:3,düşük:0,orta:1,yüksek:2};
const qualityIndex=q=>typeof q==='number'?q:(fallbackQuality[String(q).toLowerCase()]??1);

export function buildEnvironment(scene,map,settings={}) {
  const root=new THREE.Group();root.name=map.short;scene.add(root);
  const oldFog=scene.fog,oldBackground=scene.background;
  const col=0x010204;
  scene.background=new THREE.Color(col);scene.fog=new THREE.FogExp2(col,map.outdoors?.032:.026);
  const {mat,resources}=makeMaterials(map.id);
  const unitBox=new THREE.BoxGeometry(),unitCyl=new THREE.CylinderGeometry(1,1,1,12),
    sphere=new THREE.SphereGeometry(1,12,8),cone=new THREE.ConeGeometry(1,1,8);
  const geometries=new Set([unitBox,unitCyl,sphere,cone]),variants=new Map(),batches=new Map(),surfaces=new Map();
  const fixtures=[],doorMeshes=[],signMats=new Map(),mobile=typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches;
  const temp=new THREE.Object3D(),point=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
  const csize=map.cell,half=csize/2,h=map.id==='lab'?3.36:map.id==='inn'?3.00:3.28;
  const details=mapDetails(map);
  const usedSigns=[],resourcesExtra=[],rng=random(map.id.charCodeAt(0)*3181);
  function batch(geometry,material,matrix){
    const e=matrix.elements;const key=geometry.uuid+material.uuid+':'+Math.floor(e[12]/17)+','+Math.floor(e[14]/17);
    let bucket=batches.get(key);
    if(!bucket){bucket={geometry,material,matrices:[]};batches.set(key,bucket);}
    bucket.matrices.push(matrix.clone());
  }
  function cylinder(rt,rb){
    if(rt===rb)return unitCyl;if(rt===0)return cone;
    const ratio=Math.round(rt/rb*20)/20;
    if(!variants.has(ratio)){const geo=new THREE.CylinderGeometry(ratio,1,1,10);variants.set(ratio,geo);geometries.add(geo);}
    return variants.get(ratio);
  }
  function anchor(x,y,z,yaw=0){
    const frame=new THREE.Matrix4().makeRotationY(yaw);frame.setPosition(x,y,z);
    const matrix=new THREE.Matrix4();
    function piece(geo,key,xx,yy,zz,w,hh,d,rx=0,ry=0,rz=0){
      temp.position.set(xx,yy,zz);temp.scale.set(w,hh,d);temp.rotation.set(rx,ry,rz);
      temp.updateMatrix();matrix.multiplyMatrices(frame,temp.matrix);batch(geo,mat[key],matrix);
    }
    return {
      b:(m,xx,yy,zz,w,hh,d,rx,ry,rz)=>piece(unitBox,m,xx,yy,zz,w,hh,d,rx,ry,rz),
      c:(m,xx,yy,zz,rt,rb,hh,rx=0,ry=0,rz=0)=>piece(cylinder(rt,rb),m,xx,yy,zz,rb,hh,rb,rx,ry,rz),
      e:(m,xx,yy,zz,w,hh,d,rx,ry,rz)=>piece(sphere,m,xx,yy,zz,w,hh,d,rx,ry,rz),
      rod:(m,x1,y1,z1,x2,y2,z2,rad)=>{
        point.set(x2-x1,y2-y1,z2-z1);const length=point.length();
        temp.position.set((x1+x2)/2,(y1+y2)/2,(z1+z2)/2);
        temp.scale.set(rad,length,rad);temp.quaternion.setFromUnitVectors(up,point.normalize());
        temp.updateMatrix();matrix.multiplyMatrices(frame,temp.matrix);batch(unitCyl,mat[m],matrix);
      },
      sign:(title,sub,xx,yy,zz,w,hh,type)=>{
        const key=title+'|'+sub+'|'+type;
        if(!signMats.has(key)){
          const tex=plaque(title,sub,type);resources.push(tex);
          const sm=new THREE.MeshStandardMaterial({map:tex,roughness:.72,metalness:.14,emissiveMap:tex,
            emissive: (type==='screen'||type==='exit')?0xffffff:0xccccbd,emissiveIntensity:type==='screen'?.18:0});
          signMats.set(key,sm);
        }
        const geo=new THREE.PlaneGeometry(w,hh);geometries.add(geo);
        const mesh=new THREE.Mesh(geo,signMats.get(key));
        mesh.position.set(xx,yy,zz).applyMatrix4(frame);mesh.rotation.y=yaw;root.add(mesh);usedSigns.push(mesh);
      }
    };
  }
  function face(m,coords,uv){
    const key=m+':'+Math.floor(coords[0][0]/17)+','+Math.floor(coords[0][2]/17);
    if(!surfaces.has(key))surfaces.set(key,{p:[],uv:[],m});
    const data=surfaces.get(key);
    for(const i of [0,1,2,0,2,3]){data.p.push(...coords[i]);data.uv.push(...uv[i]);}
  }
  function ground(x,z,matKey,ceiling=false){
    const coords=[[x-half,z-half],[x-half,z+half],[x+half,z+half],[x+half,z-half]];
    if(ceiling)coords.reverse();
    face(matKey,coords.map(([px,pz])=>[px,floorY(map,px,pz)+(ceiling?h:0),pz]),
      coords.map(([px,pz])=>[px/(matKey==='wood'?2.4:3.25),pz/(matKey==='wood'?2.4:3.25)]));
  }
  function wall(x,z,dx,dz){
    const wx=x+dx*half,wz=z+dz*half,t1=[wx-dz*half,wz+dx*half],t2=[wx+dz*half,wz-dx*half],
      y1=floorY(map,...t1),y2=floorY(map,...t2);
    // Winding points into the playable side.
    face('wall',[[t1[0],y1,t1[1]],[t1[0],y1+h,t1[1]],[t2[0],y2+h,t2[1]],[t2[0],y2,t2[1]]],
      [[0,0],[0,1],[1,1],[1,0]]);
    return anchor(wx,floorY(map,wx,wz),wz,Math.atan2(-dx,-dz));
  }
  const open=(c,r)=>map.grid[r]?.[c]==='.';
  const hasDoor=(x,z)=>map.doors.some(d=>d.x===x&&d.z===z);
  const atStation=(x,z)=>Object.values(map.stations).some(([xx,zz])=>x===xx&&z===zz);
  const beamGeo=new THREE.ConeGeometry(1,1,12,1,true);geometries.add(beamGeo);
  const beams=new THREE.MeshBasicMaterial({color:0xc1c9a9,transparent:true,opacity:.025,depthWrite:false,
    blending:THREE.AdditiveBlending,side:THREE.FrontSide});resourcesExtra.push(beams);
  function lamp(x,y,z,inside,emergency=false){
    const a=anchor(x,y,z),tone=emergency?0xe9a16d:lampColors[map.id];
    if(inside){
      if(map.id==='inn'||map.id==='village'||map.id==='forest'){
        a.c('iron',0,h-.12,0,.039,.039,.24);a.c('iron',0,h-.28,0,.105,.28,.16);
        a.e(emergency?'amber':'glow',0,h-.40,0,.11,.105,.11);
      }else{
        a.b('iron',0,h-.043,0,1.02,.085,.29);
        for(const zz of [-.067,.067])a.c(emergency?'amber':'glow',0,h-.112,zz,.031,.031,.90,0,0,Math.PI/2);
      }
      fixtures.push({x,y:y+h-.38,z,tone,emergency,inside});
    }else{
      a.c('iron',-.80,1.48,-.72,.044,.078,2.95);a.b('iron',-.59,2.91,-.72,.56,.052,.052);
      a.c('iron',-.34,2.81,-.72,.07,.17,.16);a.e('amber',-.34,2.68,-.72,.075,.11,.075);
      fixtures.push({x:x-.34,y:y+2.50,z:z-.72,tone,emergency:true,inside});
    }
  }
  function windowFixture(a){
    a.b('charcoal',0,1.97,.049,1.52,1.00,.095);a.b('glass',0,1.97,.105,1.39,.88,.04);
    for(const xx of [-.67,0,.67])a.b('enamel',xx,1.97,.137,.035,.92,.047);
    a.b('enamel',0,1.95,.138,1.41,.035,.05);a.b('enamel',0,1.45,.16,1.59,.073,.24);
    for(const xx of [-.52,-.26,.26,.52])a.b('iron',xx,1.97,.161,.019,.91,.02);
    for(let i=0;i<4;i++)a.b('steel',-.50+i*.32,2.08-i*.039,.131,.007,.21+i*.043,.007,0,0,.05);
  }
  function hallway(a,c,r,s){
    a.b('trim',0,.88,.08,csize,.062,.09);
    if((c+r+s)%3===0){a.b('steel',-.72,.83,.05,.035,.14,.07);a.b('steel',.72,.83,.05,.035,.14,.07);}
    if((c*11+r*17+s*3)%13===0){
      a.c('red',-.43,.72,.17,.091,.095,.43);a.e('red',-.43,.94,.17,.087,.06,.087);
      a.b('charcoal',-.43,1.01,.17,.14,.045,.05);a.b('paper',-.43,.74,.27,.09,.15,.015);
    }
    if(map.id==='lab'||(map.id==='hospital'&&r<10)){
      for(const xx of [.20,.34])a.c('iron',0,h-xx,.14,.035,.035,csize,0,0,Math.PI/2);
    }
  }
  const stationList=Object.entries(map.stations);
  for(let r=0;r<map.grid.length;r++)for(let c=0;c<map.grid[r].length;c++){
    if(!open(c,r))continue;
    const x=c*csize,z=r*csize,y=floorY(map,x,z),room=roomAt(map,x,z),indoor=!map.outdoors||room?.roof;
    const doorCell=hasDoor(x,z),isStation=atStation(x,z);
    ground(x,z,indoor?'floor':'ground');if(indoor)ground(x,z,'ceiling',true);
    const cellFeatures=details.features.get(r*map.grid[0].length+c);
    for(const [s,[dx,dz]] of directions.entries()){
      if(open(c+dx,r+dz))continue;
      const wx=x+dx*half,wz=z+dz*half;
      if(indoor){
        const a=wall(x,z,dx,dz);
        a.b('trim',0,.083,.044,csize,.166,.065);a.b('trim',0,h-.058,.039,csize,.079,.053);
        if(!room){hallway(a,c,r,s);continue;}
        if(isStation||doorCell)continue;
        const feature=cellFeatures?.[s];
        if(feature?.type==='window')windowFixture(a);
        else if(feature?.type==='furniture')furnish(a,room.office?'office':room.kind,feature.variant);
      }else{
        const a=anchor(wx,y,wz,Math.atan2(-dx,-dz)),seed=random(c*137+r*57+s*829);
        if(map.id==='forest'){
          a.e('rock',-.31,.22,-.32,.60+seed()*.4,.25+seed()*.24,.46,0,seed()*3);
          a.e('moss',.55,.12,-.19,.52,.19,.35,0,seed()*3);
          for(let j=0;j<4;j++)a.c('moss',(j-1.5)*.48,.16,-.09-.11*seed(),0,.08,.33+seed()*.29,0,seed()*2);
        }else{
          a.b('rock',0,.22,-.055,csize,.44,.33);
          a.b('wood',0,.78,-.08,csize,.089,.065);
          for(const xx of [-1.13,.05,1.14])a.b('wood',xx,.66,-.09,.12,1.30,.105,0,0,(seed()-.5)*.10);
        }
        const feature=cellFeatures?.[s];
        if(feature?.type==='furniture')furnish(a,room.office?'office':room.kind,feature.variant);
      }
    }
    if(!doorCell){
      if(room&&c===Math.floor((room.x1+room.x2)/2)&&r===Math.floor((room.z1+room.z2)/2))lamp(x,y,z,indoor,(c+r)%5===0);
      else if(!room&&(map.outdoors?(c*7+r*3)%13===0:(c+r)%3===0))lamp(x,y,z,indoor,(c+r)%4===0);
      if(!map.outdoors&&!isStation&&(c*31+r*17)%11===0){
        const a=anchor(x,y,z);for(let i=0;i<3;i++)a.b(i%2?'cloth':'paper',(rng()-.5)*1.48,.015,(rng()-.5)*1.72,.16+rng()*.14,.008,.13+rng()*.1,0,rng()*TAU);
      }
    }
  }
  // Mid-flight nosings follow the height function used by character and monster movement.
  if(map.ramp){
    const x=8*csize;
    for(let z=map.ramp.to+.18;z<map.ramp.from;z+=.34){
      const a=anchor(x,floorY(map,x,z),z);a.b('trim',0,.009,0,csize-.06,.020,.035);
    }
  }

  const lockerIndicators=[];
  for(const spot of details.lockers){
    const y=floorY(map,spot.wx,spot.wz),yaw=Math.atan2(-spot.dx,-spot.dz);
    const a=anchor(spot.wx,y,spot.wz,yaw);
    a.b('iron',0,1.04,.32,.92,2.03,.64);
    a.b('paint',0,1.05,.652,.84,1.92,.042);
    for(const side of [-1,1]){
      a.b('steel',side*.43,1.04,.67,.028,1.98,.044);
      a.b('charcoal',side*.34,.055,.39,.09,.11,.44);
    }
    for(let i=0;i<6;i++){
      a.b('dark',0,1.57+i*.045,.679,.54,.023,.019);
      a.b('steel',0,1.586+i*.045,.693,.55,.012,.026,-.25);
    }
    for(const h of [.24,1.01,1.84])a.b('steel',-.398,h,.683,.047,.111,.03);
    a.b('brass',.275,1.04,.708,.044,.24,.041);
    a.b('charcoal',.275,.84,.69,.064,.082,.027);
    a.sign('PERSONEL','SAKLANMA DOLABI',0,1.36,.69,.59,.16);
    const indicator=new THREE.Mesh(unitBox,mat.glow);
    indicator.position.set(spot.wx-.703*spot.dx,y+1.15,spot.wz-.703*spot.dz);
    indicator.rotation.y=yaw;indicator.scale.set(.091,.032,.021);
    lockerIndicators.push(indicator);root.add(indicator);
  }
  const {x:ox,z:oz}=details.desk,oy=floorY(map,ox,oz);
  officeDesk(anchor(ox,oy,oz));
  const deskLamp=new THREE.PointLight(0xffb35e,0,5,1.7);
  deskLamp.position.set(ox-.31,oy+1.13,oz-.29);root.add(deskLamp);
  // The physical lens sits just behind the feed's near plane.
  for(const cam of securityCameras(map)){
    const a=anchor(cam.x,cam.y,cam.z,Math.atan2(cam.ax-cam.x,cam.az-cam.z));
    const high=cam.y-floorY(map,cam.x,cam.z)>3.6;
    a.b('steel',0,high?-2:.22,-.32,.045,high?4.23:.46,.045);
    a.b('enamel',0,.063,-.265,.226,.176,.34,.25);
    a.c('iron',0,.023,-.09,.083,.08,.10,Math.PI/2+.25);
    a.c('dark',0,.007,-.035,.061,.059,.021,Math.PI/2+.25);
    a.b('redlight',.09,.015,-.081,.016,.014,.017);
  }
  for(const [kind,[x,z]] of stationList){
    const {dx,dz,near,wx,wz}=details.stationMounts[kind],y=floorY(map,wx,wz);
    const a=anchor(wx,y,wz,Math.atan2(-dx,-dz));
    if(!near&&(kind==='keypad'||kind==='panel'||kind==='exit')){
      a.b('iron',0,1.14,-.02,kind==='exit'?1.9:1.05,2.30,.143);
    }
    station(a,kind);
    fixtures.push({x:wx-dx*.8,y:y+2.11,z:wz-dz*.8,tone:kind==='exit'?0xaed3b6:0xd4b591,emergency:true,inside:true,service:true});
  }
  for(const [i,d] of map.doors.entries()){
    const y=floorY(map,d.x,d.z),yaw=d.axis==='x'?0:Math.PI/2;
    const a=anchor(d.x,y,d.z,yaw),width=Math.min(1.46,csize-.45),ht=2.23;
    for(const sign of [-1,1]){
      const strip=(csize-width)/2;
      a.b('wall',sign*(width/2+strip/2),h/2,0,strip,h,.22);
      a.b('trim',sign*(width/2+.011),ht/2,0,.085,ht,.28);
    }
    a.b('wall',0,(h+ht)/2,0,width,h-ht,.22);
    a.b('trim',0,ht,0,width+.12,.078,.27);
    const pivot=new THREE.Group();pivot.position.set(d.x,y,d.z);
    pivot.rotation.y=yaw;
    const hinge=new THREE.Group();hinge.position.x=-width/2+.042;pivot.add(hinge);
    const mesh=(g,m,xx,yy,zz,w,hh,dep)=>{
      const part=new THREE.Mesh(g,mat[m]);part.position.set(xx,yy,zz);part.scale.set(w,hh,dep);
      part.castShadow=true;part.receiveShadow=true;hinge.add(part);
    };
    const w=width-.095;
    mesh(unitBox,d.secret?'wood':(map.id==='inn'||map.id==='village'||map.id==='forest'?'wood':'paint'),w/2,ht*.496,0,w,ht-.04,.075);
    if(d.secret){
      for(let row=0;row<4;row++){
        mesh(unitBox,'wood',w/2,.26+row*.47,.099,w,.043,.17);
        for(let j=0;j<7;j++)mesh(unitBox,['leather','ink','rust'][(j+row)%3],.15+j*.158,.45+row*.47,.095,.105,.32,.11);
      }
    }else{
      mesh(unitBox,'iron',w/2,1.69,0,.50,.49,.095);mesh(unitBox,'glass',w/2,1.69,0,.41,.38,.101);
      mesh(unitBox,'steel',w*.84,1.02,0,.17,.04,.21);
      mesh(unitBox,'iron',w/2,.20,0,w-.08,.25,.082);
      for(const sg of [-1,1]){
        const s=anchor(d.x,y,d.z,yaw+(sg<0?Math.PI:0));
        s.sign(d.label.toLocaleUpperCase('tr-TR'),' ',0,ht+.27,.16,1.42,.275);
      }
    }
    root.add(pivot);doorMeshes.push({hinge,angle:0,index:i});
  }

  if(map.outdoors){
    // Land beyond the navigation boundary is visible through trees and open fences.
    const w=map.grid[0].length,dep=map.grid.length;
    face('ground',[[-32,-.26,-32],[-32,-.26,csize*dep+32],[csize*w+32,-.26,csize*dep+32],[csize*w+32,-.26,-32]],
      [[0,0],[0,33],[35,33],[35,0]]);
    for(let r=-3;r<dep+3;r++)for(let c=-3;c<w+3;c++){
      if(open(c,r))continue;
      const seed=random((r+11)*811+(c+12)*157);
      if(seed()>(map.id==='forest'?.50:.26))continue;
      const x=c*csize+(seed()-.5)*.85,z=r*csize+(seed()-.5)*.85;
      if(map.id==='village'&&seed()<.33){
        const a=anchor(x,0,z,seed()*.6);
        a.b('wall',0,1.48,0,2.3,2.96,2.25);
        a.b('wood',-.58,3.34,0,1.54,.16,2.55,0,0,.58);
        a.b('wood',.58,3.34,0,1.54,.16,2.55,0,0,-.58);
        a.b('dark',0,1.58,1.13,.70,.65,.044);
      }else plantTree(anchor(x,0,z),seed);
    }
    const moon=new THREE.Mesh(sphere,mat.moon);moon.scale.setScalar(2.1);
    moon.position.set(csize*w*.36,26,-42);root.add(moon);
  }
  for(const {geometry,material,matrices} of batches.values()){
    const inst=new THREE.InstancedMesh(geometry,material,matrices.length);
    matrices.forEach((m,i)=>inst.setMatrixAt(i,m));inst.computeBoundingSphere();
    inst.castShadow=material!==mat.glow&&material!==mat.amber;inst.receiveShadow=true;root.add(inst);
  }
  for(const {p,uv,m} of surfaces.values()){
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();g.computeBoundingSphere();geometries.add(g);
    const mesh=new THREE.Mesh(g,mat[m]);mesh.receiveShadow=true;mesh.castShadow=m==='wall';root.add(mesh);
  }
  const hemi=new THREE.HemisphereLight(map.outdoors?0xc0d6dd:0xd0e2d9,map.outdoors?0x545447:0x63645b,0.001);
  const moonlight=new THREE.DirectionalLight(map.outdoors?0xafcbd6:0xb6d1cb,0);
  moonlight.position.set(-13,24,-8);root.add(hemi,moonlight);
  const pool=Array.from({length:mobile?3:5},()=>{const light=new THREE.PointLight(0xffffff,0,10,2);root.add(light);return light;});
  const dustPos=new Float32Array((mobile?44:112)*3);for(let i=0;i<dustPos.length;i+=3){
    dustPos[i]=(rng()-.5)*13;dustPos[i+1]=rng()*3.7-.25;dustPos[i+2]=(rng()-.5)*13;}
  const dustG=new THREE.BufferGeometry();dustG.setAttribute('position',new THREE.BufferAttribute(dustPos,3));geometries.add(dustG);
  const dustM=new THREE.PointsMaterial({color:0xbac3b4,transparent:true,opacity:.4,size:.018,depthWrite:false});
  resourcesExtra.push(dustM);const dust=new THREE.Points(dustG,dustM);root.add(dust);
  // A few local shafts keep volumetrics inexpensive enough for phone GPUs.
  const shafts=fixtures.filter((f,i)=>f.inside&&!f.service&&i%3===0).slice(0,mobile?5:12).map(f=>{
    const shaft=new THREE.Mesh(beamGeo,beams);shaft.position.set(f.x,f.y-1.1,f.z);
    shaft.scale.set(.83,2.22,.83);root.add(shaft);return shaft;
  });
  let lastTime=0,lastSort=-2,nearby=[],disposed=false,lastMode;
  function update({time=0,monitor=false,infrared=false,doors=[],power=false,player={x:map.spawn[0],z:map.spawn[1]},players=[],quality=settings.quality}={}){
    if(disposed)return;
    const dt=Math.max(0,Math.min(.12,time-lastTime));lastTime=time;
    const q=qualityIndex(quality),px=player.x??map.spawn[0],pz=player.z??map.spawn[1];
    for(const [id,indicator] of lockerIndicators.entries()){
      indicator.material=players.some(p=>p.hidden===id)?mat.redlight:mat.glow;
    }
    for(const part of doorMeshes){
      const target=doors[part.index]?-Math.PI*.49:0;
      part.angle=THREE.MathUtils.damp(part.angle,target,9,dt);part.hinge.rotation.y=part.angle;
    }
    if(monitor||time-lastSort>.32||time<lastSort||!nearby.length){
      lastSort=time;nearby=fixtures.map(f=>({f,d:(px-f.x)**2+(pz-f.z)**2})).sort((a,b)=>a.d-b.d).slice(0,pool.length);
    }
    const count=Math.min(pool.length,[2,3,4,5][Math.max(0,Math.min(3,q))]||3);
    for(let i=0;i<pool.length;i++){
      const f=nearby[i]?.f,l=pool[i];
      if(!monitor||!f||i>=count){l.intensity=0;continue;}
      l.position.set(f.x,f.y,f.z);l.color.setHex(f.service?0xe9cd97:0xffcf94);
      const flicker=!power&&!f.service&&Math.sin(time*3.17+f.x)*Math.sin(time*11.7+f.z)>.88?.58:1;
      l.intensity=(f.service?5.1:power?17:f.emergency?11:7.8)*flicker;l.distance=map.outdoors?12:9;
    }
    const mode=infrared?'ir':monitor?'camera':'dark';
    if(lastMode!==mode){
      lastMode=mode;deskLamp.intensity=monitor?.95:0;
      hemi.intensity=infrared?.76:monitor?.12:.001;
      moonlight.intensity=infrared?.23:monitor?.064:0;
      mat.glow.color.setHex(monitor?0x9baca6:0x030504);
      mat.redlight.color.setHex(monitor?0xbb5435:0x1c0502);
      mat.amber.color.setHex(monitor?0xe7ab66:0x080503);
      mat.moon.color.setHex(monitor?0x748785:0x010204);
    }
    const py=floorY(map,px,pz);
    dust.position.set(px+Math.sin(time*.13)*.34,py+Math.sin(time*.15)*.14,pz+Math.cos(time*.11)*.26);dust.visible=monitor&&q>0;
    for(const s of shafts)s.visible=monitor&&q>0&&((px-s.position.x)**2+(pz-s.position.z)**2)<190;
    for(const s of usedSigns)s.visible=((px-s.position.x)**2+(pz-s.position.z)**2)<(q===0?230:580);
  }
  update();
  return {update,dispose(){
    if(disposed)return;disposed=true;scene.remove(root);scene.fog=oldFog;scene.background=oldBackground;
    root.traverse(obj=>{if(obj.isInstancedMesh)obj.dispose();});
    for(const geo of geometries)geo.dispose();
    for(const m of [...Object.values(mat),...signMats.values(),...resources,...resourcesExtra])m.dispose();
    root.clear();
  }};
}
