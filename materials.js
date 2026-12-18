import * as THREE from 'three';

export function random(seed) {
  let a=seed>>>0;
  return ()=>{a+=0x6D2B79F5;let t=Math.imul(a^(a>>>15),a|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
}
const palettes={
  hospital:['#b0aca0','#68817b','#908f83','#393d3c','#bbc3af'], village:['#8d8173','#625e53','#918a79','#4b493e','#99967c'],
  forest:['#857561','#535346','#7e7662','#4a463d','#9b9581'], inn:['#a89b80','#705341','#8b7762','#4b413b','#bcb398'],
  lab:['#abb7ae','#53696b','#86908b','#363f44','#aebcb3']
};
function canvas(w,h=w){const a=document.createElement('canvas');a.width=w;a.height=h;return a;}
function texture(c,repeat=true) {
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
  if(repeat)t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.anisotropy=4;return t;
}
function fleck(g,r,w,h,count,palette){
  for(let i=0;i<count;i++){g.fillStyle=palette[(r()*palette.length)|0];const x=r()*w,y=r()*h;
    g.fillRect(x,y,r()*2+.4,r()*2+.4);}
}
function cloud(g,r,w,h,count,strength){
  for(let i=0;i<count;i++){
    const x=r()*w,y=r()*h,rad=4+r()*36;
    const grad=g.createRadialGradient(x,y,0,x,y,rad);
    grad.addColorStop(0,'rgba(33,27,18,'+(r()*strength)+')');grad.addColorStop(1,'rgba(25,23,19,0)');
    g.fillStyle=grad;g.fillRect(x-rad,y-rad,rad*2,rad*2);
  }
}
function wear(g,r,w,h){
  cloud(g,r,w,h,125,.19);fleck(g,r,w,h,6500,['#d0cbb41a','#13171631','#83857128','#d1d2ba24']);
  for(let i=0;i<30;i++){
    let x=r()*w,y=r()*h;g.strokeStyle='rgba(36,33,26,'+(r()*.34+.05)+')';
    g.lineWidth=.55;g.beginPath();g.moveTo(x,y);
    for(let j=0;j<4;j++){x+=(r()-.42)*8;y+=r()*6;g.lineTo(x,y);}g.stroke();
  }
}
function panelWall(g,r,w,h,id) {
  const [top,low]=palettes[id],mid=Math.round(h*.59);
  g.fillStyle=top;g.fillRect(0,0,w,h);g.fillStyle=low;g.fillRect(0,mid,w,h-mid);
  if(id==='hospital'){
    // Overpainted ceramic wainscot with dirty grout, chips and calcium drips.
    for(let y=mid;y<h;y+=28){
      for(let x=-32;x<w;x+=32){
        g.fillStyle='rgba(230,228,197,'+(r()*.12)+')';g.fillRect(x+1,y+1,30,26);
        g.strokeStyle='#474f4985';g.strokeRect(x,y,32,28);
        g.fillStyle='#c6cdc36b';g.fillRect(x+1,y+1,29,.8);
      }
    }
    g.fillStyle='#314e4b';g.fillRect(0,mid-4,w,4);g.fillStyle='#8f9a87';g.fillRect(0,mid-6,w,2);
    for(let i=0;i<55;i++){const x=r()*w,y=r()*mid;g.fillStyle='#cbc3a952';g.beginPath();g.moveTo(x,y);g.lineTo(x+2+r()*8,y-1);g.lineTo(x+1,y+r()*10);g.fill();}
  } else if(id==='inn'){
    for(let x=0;x<w;x+=32){
      g.fillStyle='#5a3b2b';g.fillRect(x,mid,3,h-mid);
      g.strokeStyle='#8d74577a';g.strokeRect(x+5,mid+8,22,h-mid-17);
      for(let i=0;i<5;i++){g.strokeStyle='#62523b45';g.beginPath();g.ellipse(x+17,22+i*25,5,9,0,0,Math.PI*2);g.stroke();}
    }
    g.fillStyle='#3b312a';g.fillRect(0,mid-4,w,5);g.fillStyle='#a48b69';g.fillRect(0,mid-2,w,2);
  }else if(id==='lab'){
    g.fillStyle='#82918d';g.fillRect(0,0,w,h);
    for(let x=0;x<w;x+=64){g.fillStyle='#3e4c4a';g.fillRect(x,0,2,h);
      for(const y of [8,94,246]){g.fillStyle='#394544';g.fillRect(x+5,y,3,3);g.fillRect(x+57,y,3,3);}}
    g.fillStyle='#77908b';g.fillRect(0,mid,w,22);g.fillStyle='#33484b';g.fillRect(0,mid+16,w,3);
  }else{
    for(let y=0;y<h;y+=26)for(let x=-36;x<w;x+=55){
      const xx=x+((y/26)%2)*25;
      g.fillStyle=['#948878','#878072','#9c9180','#7d796d','#a09686'][(r()*5)|0];g.fillRect(xx+1,y+1,53,24);
      g.strokeStyle='#514f48a8';g.strokeRect(xx,y,55,26);
    }
  }
  for(let i=0;i<26;i++){const x=r()*w,y=r()*h,d=6+r()*48;
    const gr=g.createLinearGradient(0,y,0,y+d);gr.addColorStop(0,'#37372c59');gr.addColorStop(1,'#473e2700');
    g.fillStyle=gr;g.fillRect(x,y,.6+r()*2,d);}
}
function grain(g,r,w,h,base){
  g.fillStyle=base;g.fillRect(0,0,w,h);
  for(let y=0;y<h;y+=32){
    const shift=((y/32)%2)*70;
    for(let x=-128;x<w;x+=128){
      const xx=x+shift;
      g.fillStyle='rgba(231,193,134,'+r()*.15+')';g.fillRect(xx+1,y+1,126,30);
      g.strokeStyle='#332a20a8';g.strokeRect(xx,y,128,32);
      for(let i=0;i<13;i++){const yy=y+2+r()*27;
        g.strokeStyle='rgba(42,32,23,'+(r()*.35)+')';g.lineWidth=.6+r()*.6;
        g.beginPath();g.moveTo(xx+3,yy);g.bezierCurveTo(xx+35,yy+r()*5,xx+78,yy-r()*6,xx+123,yy);g.stroke();}
    }
  }
}
function makeSurface(id,type) {
  const c=canvas(256),g=c.getContext('2d'),r=random(96+id.charCodeAt(0)*41+type.charCodeAt(0)*13);
  const [,,floor]=palettes[id];
  if(type==='wall')panelWall(g,r,256,256,id);
  else if(type==='wood'||(type==='floor'&&id==='inn'))grain(g,r,256,256,type==='wood'?'#89715a':'#89715b');
  else if(type==='ground'){
    g.fillStyle=id==='forest'?'#706953':'#8b8778';g.fillRect(0,0,256,256);
    if(id==='forest'){
      cloud(g,r,256,256,220,.3);
      for(let i=0;i<1800;i++){const x=r()*256,y=r()*256;g.fillStyle=['#403f31','#82744f','#91815d','#5b6248','#746d51'][(r()*5)|0];
        g.beginPath();g.ellipse(x,y,1+r()*3,.7+r(),r()*3,0,Math.PI*2);g.fill();}
    }else{
      for(let y=-16;y<256;y+=22)for(let x=-34;x<256;x+=39){
        g.fillStyle=['#8f8878','#847d6d','#a09481','#958c78','#827d70'][(r()*5)|0];
        g.beginPath();g.roundRect(x+(Math.round(y/22)%2)*16+1,y+1,36,19,4);g.fill();}
    }
  } else if(type==='floor'){
    g.fillStyle=floor;g.fillRect(0,0,256,256);
    const step=id==='lab'?64:32;for(let y=0;y<256;y+=step)for(let x=0;x<256;x+=step){
      g.fillStyle='rgba(239,235,211,'+r()*.12+')';g.fillRect(x+1,y+1,step-2,step-2);
      g.strokeStyle=id==='lab'?'#3e4c50':'#6b7064';g.strokeRect(x,y,step,step);
      if(id==='lab'){g.fillStyle='#495658';g.fillRect(x+4,y+4,2,2);g.fillRect(x+step-6,y+step-6,2,2);}
    }
    fleck(g,r,256,256,4200,['#b8b7a04a','#424c4263','#d1cbb354']);
  } else {g.fillStyle='#9b9a8c';g.fillRect(0,0,256,256);for(let y=0;y<256;y+=64)for(let x=0;x<256;x+=128){
    g.strokeStyle='#585c525e';g.strokeRect(x,y,128,64);}}
  wear(g,r,256,256);return texture(c);
}
export function makeMaterials(id) {
  const resources=[],byName={};
  const standard=(color,roughness=.82,metalness=0,other={})=>new THREE.MeshStandardMaterial({color,roughness,metalness,...other});
  for(const t of ['wall','floor','ceiling','wood','ground']){
    const map=makeSurface(id,t);resources.push(map);
    byName[t]=standard('#ffffff', t==='floor'?.59:.88,t==='floor'&&id==='lab'?.32:.03,
      {map,bumpMap:map,bumpScale:t==='floor'?.023:.034,side:THREE.DoubleSide});
  }
  const list={
    trim:['#505a54',.63,.38], charcoal:['#272c2b',.6,.24], dark:['#151b1a',.8,0],steel:['#818b87',.32,.78],
    iron:['#4a524e',.73,.65], enamel:['#adb8ab',.5,.36], paint:['#738c84',.71,.18],rust:['#80573e',.93,.27],
    brass:['#9d8050',.45,.65], cloth:['#a1a79b',.98,0],sheet:['#c2c4ad',.96,0], leather:['#64584a',.8,.03],
    bark:['#514d3e',.98,0], needles:['#38483d',.99,0],rock:['#77796a',.97,.02], moss:['#637053',1,0],
    yellow:['#ba9949',.68,.13],red:['#934b3e',.72,.2],wire:['#292c27',.86,.07],blue:['#5f787d',.62,.22],
    porcelain:['#c4c6b3',.32,.1], glass:['#48606a',.24,.34],paper:['#c6bba0',.96,0],ink:['#42483f',.82,0]
  };
  for(const [k,v] of Object.entries(list))byName[k]=standard(...v);
  byName.glow=new THREE.MeshBasicMaterial({color:0xc7dfc2});
  byName.amber=new THREE.MeshBasicMaterial({color:0xe7ab66});
  byName.redlight=new THREE.MeshBasicMaterial({color:0xc95838});
  byName.moon=new THREE.MeshBasicMaterial({color:0xc2d5d1,fog:false});
  return {mat:byName,resources};
}

export function plaque(text,sub='',type='label'){
  const w=512,h=144,c=canvas(w,h),g=c.getContext('2d');
  const isExit=type==='exit',isWarning=type==='warning',isMonitor=type==='screen';
  const bg=isExit?'#275a44':isWarning?'#81754e':isMonitor?'#172b29':'#384743';
  g.fillStyle=bg;g.fillRect(0,0,w,h);
  g.strokeStyle=isMonitor?'#385c51':'#a7b3a088';g.lineWidth=2;g.strokeRect(6,6,w-12,h-12);
  if(isMonitor){for(let i=0;i<70;i++){g.fillStyle='#688e6812';g.fillRect(0,i*2,w,1);}}
  const center=w/2;g.textAlign='center';g.textBaseline='middle';
  g.fillStyle=isMonitor?'#a3d0ab':'#e2dfc9';let size=sub?54:67;
  g.font='bold '+size+'px Arial';while(g.measureText(text).width>w-48){size--;g.font='bold '+size+'px Arial';}
  g.fillText(text,center,sub?h*.39:h*.53);
  if(sub){g.font='26px monospace';g.fillStyle=isMonitor?'#84a993':'#bfcaad';g.fillText(sub,center,h*.76,w-38);}
  if(!isMonitor)for(const x of [16,w-16])for(const y of [16,h-16]){g.fillStyle='#26322c';g.beginPath();g.arc(x,y,2.5,0,Math.PI*2);g.fill();}
  return texture(c,false);
}
