import * as T from 'three';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {floorY,mapDetails,WALL_DIRECTIONS} from './maps.js';
import {makeActor,updateActor} from './actors.js';

// Low-frequency radiance for worn metal and damp enamel, shared with the flashlight housing.
export function roomRadiance(renderer,outdoors){
 const surface=document.createElement('canvas');surface.width=256;surface.height=128;
 const g=surface.getContext('2d'),sky=g.createLinearGradient(0,0,0,128);
 sky.addColorStop(0,outdoors?'#9cbdc5':'#899790');sky.addColorStop(.44,'#4c5a5a');sky.addColorStop(.6,'#343b36');sky.addColorStop(1,'#1b1d18');
 g.fillStyle=sky;g.fillRect(0,0,256,128);g.fillStyle='#c1c4b2';g.fillRect(41,30,34,5);g.fillRect(133,32,23,3);g.fillStyle='#a87f4c';g.fillRect(185,49,8,12);
 const texture=new T.CanvasTexture(surface);texture.mapping=T.EquirectangularReflectionMapping;texture.colorSpace=T.SRGBColorSpace;
 const pmrem=new T.PMREMGenerator(renderer),env=pmrem.fromEquirectangular(texture);pmrem.dispose();texture.dispose();return env;
}

function mirrorMount(map){
 const room=map.rooms.find(r=>r.kind===({hospital:'hydro',village:'tavern',forest:'cabin',inn:'guest',lab:'isolation'})[map.id]);
 if(!room)return;
 const details=mapDetails(map),w=map.grid[0].length;
 for(let r=room.z1;r<=room.z2;r++)for(let c=room.x1;c<=room.x2;c++){
  const faces=details.features.get(r*w+c);if(!faces)continue;
  for(const [index,[dx,dz]] of WALL_DIRECTIONS.entries()){
   if(faces[index]||map.grid[r+dz]?.[c+dx]!== '#')continue;
   return {x:(c+dx*.48)*map.cell,z:(r+dz*.48)*map.cell,dx,dz};
  }
 }
}
export function makeMirror(scene,map,subject){
 const p=mirrorMount(map);if(!p)return {update(){},dispose(){}};
 const root=new T.Group();root.position.set(p.x,floorY(map,p.x,p.z)+1.62,p.z);root.rotation.y=Math.atan2(-p.dx,-p.dz);scene.add(root);
 const frame=new T.Mesh(new T.BoxGeometry(1.06,1.34,.058),new T.MeshStandardMaterial({color:0x79715e,roughness:.45,metalness:.7}));root.add(frame);
 const plane=new T.PlaneGeometry(.99,1.26),mirror=new Reflector(plane,{color:0x939a92,clipBias:.004,textureWidth:384,textureHeight:384,multisample:0});mirror.position.z=.033;root.add(mirror);
 const coat=makeActor('player',subject),figure=makeActor('creature');coat.visible=false;figure.visible=false;scene.add(coat,figure);
 let ghost=false,wearing=true,last=0;
 const renderMirror=mirror.onBeforeRender;
 mirror.onBeforeRender=function(...args){
  coat.visible=wearing;figure.visible=ghost;
  try{renderMirror.apply(this,args);}finally{coat.visible=false;figure.visible=false;}
 };
 return {
  update(view){
   const me=view.me,near=view.feed<0&&Math.hypot(me.x-p.x,me.z-p.z)<9;
   mirror.visible=near;wearing=me.status==='alive'&&me.hidden==null;if(!near)return;
   coat.position.set(me.x,floorY(map,me.x,me.z)+me.jump,me.z);coat.rotation.y=me.yaw;
   updateActor(coat,{time:view.time,speed:me.speed/4.5,crouch:me.crouch,item:me.bag[me.slot]});
   const dist=Math.hypot(me.x-p.x,me.z-p.z);
   const gaze=view.camera.getWorldDirection(new T.Vector3()).dot(new T.Vector3(p.dx,0,p.dz));
   if(dist<2.65&&gaze>.72&&view.time-last>30&&view.settings.scare>0){last=view.time;view.sound.play('howl',{x:p.x,z:p.z},.22*view.settings.scare);}
   ghost=last>0&&view.time-last<1.28*view.settings.scare;
   if(ghost){figure.position.set(me.x-p.dx*.85,coat.position.y,me.z-p.dz*.85);figure.rotation.y=me.yaw;updateActor(figure,{time:view.time,action:.45});}
  },
  dispose(){root.removeFromParent();coat.removeFromParent();figure.removeFromParent();plane.dispose();mirror.dispose();frame.geometry.dispose();frame.material.dispose();}
 };
}

// Screen-space contact shading and subtle film grain. Render once into a color/depth pair.
export class FilmPass{
 constructor(){
  this.target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)});
  this.scene=new T.Scene();this.camera=new T.Camera();
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  this.mat=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{
   sceneColor:{value:this.target.texture},sceneDepth:{value:this.target.depthTexture},pixel:{value:new T.Vector2()},clip:{value:new T.Vector2()},clock:{value:0}},
   vertexShader:'varying vec2 uvScreen;void main(){uvScreen=position.xy*.5+.5;gl_Position=vec4(position,1.);}',
   fragmentShader:`varying vec2 uvScreen;uniform sampler2D sceneColor,sceneDepth;uniform vec2 pixel,clip;uniform float clock;
   float distanceAt(vec2 uv){float z=texture2D(sceneDepth,uv).r;return clip.x*clip.y/(clip.y-z*(clip.y-clip.x));}
   void main(){vec3 col=texture2D(sceneColor,uvScreen).rgb;float z=distanceAt(uvScreen);float occ=0.;
    for(int i=0;i<8;i++){float a=float(i)*.785398;vec2 tap=vec2(cos(a),sin(a))*pixel*clamp(48./max(z,.15),2.,14.);
     float delta=z-distanceAt(uvScreen+tap);occ+=smoothstep(.03,.33,delta)*(1.-smoothstep(.35,1.1,delta));}
    col*=1.-.22*occ/8.;float grain=fract(sin(dot(gl_FragCoord.xy+floor(clock*12.),vec2(12.9898,78.233)))*43758.5453)-.5;
    col*=1.+grain*.026;gl_FragColor=vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`});
  this.mesh=new T.Mesh(geo,this.mat);this.mesh.frustumCulled=false;this.scene.add(this.mesh);
 }
 render(renderer,scene,camera,time){
  const canvas=renderer.domElement,w=canvas.width,h=canvas.height;
  if(this.target.width!==w||this.target.height!==h)this.target.setSize(w,h);
  this.mat.uniforms.pixel.value.set(1/w,1/h);this.mat.uniforms.clip.value.set(camera.near,camera.far);this.mat.uniforms.clock.value=time;
  renderer.setRenderTarget(this.target);renderer.render(scene,camera);renderer.setRenderTarget(null);renderer.render(this.scene,this.camera);
 }
 dispose(){this.target.dispose();this.mesh.geometry.dispose();this.mat.dispose();}
}

