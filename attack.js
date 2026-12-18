import * as T from 'three';
import {makeActor,updateActor} from './actors.js';

const ease=(x,a,b)=>T.MathUtils.smoothstep(x,a,b);

// A separate depth pass keeps the creature's fingers and mask in front of walls
// even if the player was against a wall when they were caught.
export class Attack {
  constructor(world,sound){
    this.world=world;this.sound=sound;this.elapsed=Infinity;
    this.scene=new T.Scene();
    this.lens=new T.PerspectiveCamera(57,1,.009,8);
    this.actor=makeActor('creature');this.actor.rotation.y=Math.PI;
    this.joints=this.actor.userData.motion.joints;
    this.pivot=new T.Vector3();
    this.key=new T.PointLight(0xffd5a4,1,3,1.8);
    this.rim=new T.PointLight(0x94c1c8,1,3,1.8);
    this.scene.add(this.actor,this.key,this.rim,new T.HemisphereLight(0x91a0ac,0x341d10,.16));
    // The acoustic slit opens under tension just as the head hits the lens.
    this.jaw=new T.Group();this.joints.Head.add(this.jaw);
    this.jaw.position.set(0,.183,-.156);
    const opening=new T.SphereGeometry(1,32,20),tooth=new T.ConeGeometry(.006,.036,8,5);
    const vertices=tooth.attributes.position;
    for(let i=0;i<vertices.count;i++){
      const bend=vertices.getY(i)/.036+.5;
      vertices.setZ(i,vertices.getZ(i)*.67-.004*bend*bend);
    }
    tooth.computeVertexNormals();
    const dark=new T.MeshStandardMaterial({color:0x0b0403,roughness:.33});
    const enamel=new T.MeshStandardMaterial({color:0xb5a589,roughness:.49});
    this.resources=[opening,tooth,dark,enamel];
    const hollow=new T.Mesh(opening,dark);hollow.scale.set(.054,.10,.012);this.jaw.add(hollow);
    const rimGeo=new T.TorusGeometry(1,.085,10,64),rimMat=new T.MeshStandardMaterial({color:0x3b271b,roughness:.74});
    this.resources.push(rimGeo,rimMat);
    const rim=new T.Mesh(rimGeo,rimMat);
    rim.scale.set(.055,.098,.108);rim.position.z=-.009;this.jaw.add(rim);
    for(const side of [-1,1])for(let k=-10;k<=10;k++){
      const spike=new T.Mesh(tooth,enamel),t=(k+.24*Math.sin(31*k+side))/11;
      const size=.43+.62*Math.abs(Math.sin(k*37+side)),tilt=t*.54+Math.sin(1.83*k)*.17;
      spike.position.set(side*(.055*Math.sqrt(1-t*t)-.013*size),t*.095,-.014);
      spike.rotation.set(.16*Math.sin(k),side*.22,side*(1.57+tilt));
      spike.scale.set(.6+.23*size,size,1);this.jaw.add(spike);
    }
    this.world.classList.remove('hit');
  }
  begin(intensity,signal=false){
    if(!intensity)return;
    this.elapsed=0;this.intensity=intensity;this.signal=signal;
    this.impact=false;this.sign=Math.random()<.5?-1:1;
    this.world.classList.add('hit');
    this.sound.play(signal?'radio':'howl',null,.36*intensity);
  }
  get active(){return this.elapsed<1.42;}
  draw(renderer,dt,shake){
    if(!this.active)return;
    const t=this.elapsed+=dt,amp=this.intensity,side=this.sign;
    if(!this.active){this.finish();return;}
    const rush=ease(t,.14,.61),contact=Math.max(0,t-.57);
    const recoil=Math.sin(contact*29)*Math.exp(-contact*6);
    const force=shake?amp:0,panic=Math.sin(contact*51)*Math.exp(-contact*3)*force;
    const snap=ease(t,.34,.57)-ease(t,.62,1);
    const end=ease(t,1.07,1.41);
    if(!this.impact&&t>=.46){
      this.impact=true;this.sound.play('scare',null,.18+.72*amp);
      if(shake&&amp>.6)this.world.animate([{transform:'scale(1.035) translate(1%,.6%)'},{transform:'scale(1.02) translate(-.5%,-.7%)'},{transform:'none'}],{duration:210});
    }
    updateActor(this.actor,{time:t,speed:1-rush,action:rush});
    const j=this.joints;
    j.Chest.rotation.x=-.24*rush;
    j.Head.rotation.set(.17*rush-.14*snap+panic*.062,-side*(.32*(1-rush)+.13*recoil),side*(.37-.57*snap+.11*panic));
    for(const [limb,d] of [['L',-1],['R',1]]){
      const reach=ease(t,.04+(d+1)*.06,.46);
      j['Arm'+limb].rotation.set(.25+reach*1.37,d*.12,d*(.36-.28*reach));
      j['Fore'+limb].rotation.set(.59-.22*reach,d*.42,d*.13);
      j['Hand'+limb].rotation.set(-.56,d*.25,d*.15);
    }
    const gap=ease(t,.39,.68)*(1-.22*end);
    this.jaw.visible=gap>.01;this.jaw.scale.set(.13+gap*.87,.6+gap*.4+.035*panic,1);
    this.actor.position.set(0,0,0);this.actor.updateMatrixWorld(true);
    this.pivot.set(0,.18,-.153).applyMatrix4(j.Head.matrixWorld);
    const distance=3.1*(1-rush)+.247+(1-amp)*.195-.064*recoil*force+.009*panic;
    this.actor.position.set(side*(.28*(1-rush)+.019*recoil),.08*(1-rush)+.014*panic,-distance).sub(this.pivot);
    const light=(1-end)*(.26+.74*rush);
    this.key.position.set(-.29*side,.14,-distance+.16);this.key.intensity=.225*light;
    this.rim.position.set(.26*side,.13,-distance-.21);this.rim.intensity=.96*light;
    this.lens.aspect=renderer.domElement.clientWidth/renderer.domElement.clientHeight;
    this.lens.fov=this.lens.aspect<1?Math.min(94,57/this.lens.aspect):57;
    this.lens.updateProjectionMatrix();
    this.world.style.setProperty('--cut',String(end*.99));
    const clear=renderer.autoClear;
    renderer.autoClear=false;renderer.clearDepth();
    try{renderer.render(this.scene,this.lens);}finally{renderer.autoClear=clear;}
  }
  finish(){this.elapsed=Infinity;this.world.classList.remove('hit');this.world.style.removeProperty('--cut');}
  dispose(){this.finish();for(const obj of this.resources)obj.dispose();}
}

