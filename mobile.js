const byId=id=>document.getElementById(id);
const button=(name,label,icon=name)=>`<button type="button" data-touch="${name}" aria-label="${label}" title="${label}"><i data-i="${icon}"></i><span>${label}</span></button>`;

// x,y are relative to the usable stick radius. Hysteresis keeps a hand resting
// on the edge from rapidly switching between a walk and a sprint.
export function stickVector(x,y,wasRunning=false){
  const length=Math.hypot(x,y);
  if(length<=.13)return {s:0,f:0,sprint:false};
  const scale=Math.min(1,(length-.13)/.87)/length;
  return {s:x*scale,f:-y*scale,sprint:-y>(wasRunning?.98:1.27)&&-y/length>.65};
}

export function updateScreenButton(){
  const on=!!(document.fullscreenElement||document.webkitFullscreenElement);
  for(const el of document.querySelectorAll('.screenMode')){
    el.setAttribute('aria-pressed',String(on));
    el.title=on?'Tam ekrandan çık':'Tam ekran';
    el.setAttribute('aria-label',el.title);
    el.querySelector('i').dataset.i=on?'shrink':'expand';
    el.hidden=!(document.fullscreenEnabled||document.webkitFullscreenEnabled);
  }
}

export async function toggleScreen(notify){
  const root=document.documentElement;
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else if(document.webkitFullscreenElement)await document.webkitExitFullscreen();
    else if(document.fullscreenEnabled)await root.requestFullscreen({navigationUI:'hide'});
    else if(document.webkitFullscreenEnabled)await root.webkitRequestFullscreen();
    else throw Error();
  }catch{
    notify('Tarayıcı tam ekranı açamadı. Oyun görünür alana otomatik sığar.');
  }
  updateScreenButton();
}

export function fitDisplay(resize){
  const doc=document.documentElement;
  let pending=0,prev='';
  function fit(){
    pending=0;
    const vv=window.visualViewport;
    const w=document.documentElement.clientWidth;
    const h=Math.round(vv?.height&&vv.width?vv.height*w/vv.width:window.innerHeight);
    if(!w||!h||prev===w+'x'+h)return;
    prev=w+'x'+h;
    doc.style.setProperty('--screen-h',h+'px');
    resize();
  }
  function requestFit(){if(!pending)pending=requestAnimationFrame(fit);}
  window.visualViewport?.addEventListener('resize',requestFit);
  window.addEventListener('resize',requestFit);
  window.addEventListener('pageshow',requestFit);
  for(const event of ['fullscreenchange','webkitfullscreenchange']){
    document.addEventListener(event,()=>{updateScreenButton();requestFit();});
  }
  fit();updateScreenButton();
}

export function mobileControls({enabled,control,canPlay,releaseVoice,standUp}){
  const touch=byId('touch'),pad=byId('touchActions'),stick=byId('stick');
  pad.innerHTML=`<div class="padTop">
    ${button('chat','Sohbet')}${button('voice','Konuş')}
    <button type="button" data-go="fullscreen" class="screenMode" aria-label="Tam ekran"><i data-i="expand"></i></button>
    ${button('board','Defter','map')}${button('pause','Menü')}
    </div>
    <div class="padLeft">${button('run','Koş')}</div>
    <div class="padRight">${button('light','Fener')}${button('interact','Etkileş')}${button('jump','Zıpla')}${button('use','Kullan')}${button('crouch','Eğil')}</div>
    <div class="padTools">${button('reload','Pil')}${button('drop','Bırak')}</div>`;
  const buttons=Object.fromEntries([...pad.querySelectorAll('[data-touch]')].map(el=>[el.dataset.touch,el]));
  let pointer=null,voice=null,bounds=null,locked=false,forward=false;
  const axes={s:0,f:0,run:false};
  function runState(){
    axes.run=locked||forward;
    buttons.run.setAttribute('aria-pressed',String(locked));
    buttons.run.classList.toggle('sprinting',axes.run);
    stick.classList.toggle('sprinting',axes.run);
  }
  function move(e){
    const r=bounds.width*.37;
    const input=stickVector((e.clientX-bounds.left-bounds.width/2)/r,(e.clientY-bounds.top-bounds.height/2)/r,forward);
    axes.f=input.f;axes.s=input.s;
    if(forward!==input.sprint){
      forward=input.sprint;
      runState();
    }
    const travel=bounds.width*.29;
    stick.firstElementChild.style.transform=`translate(calc(-50% + ${axes.s*travel}px),calc(-50% - ${axes.f*travel}px))`;
  }
  function center(e){
    if(e&&pointer!==e.pointerId)return;
    const prev=pointer;pointer=null;
    if(prev!=null&&stick.hasPointerCapture(prev))stick.releasePointerCapture(prev);
    axes.s=0;axes.f=0;forward=false;runState();
    stick.classList.remove('moving');stick.firstElementChild.style.transform='';
  }
  function stopVoice(e){
    if(voice==null||(e&&e.pointerId!==voice))return;
    voice=null;releaseVoice();buttons.voice.classList.remove('talking');
  }
  function reset(){locked=false;center();stopVoice();}
  function setEnabled(value){
    reset();touch.hidden=!value;
    document.documentElement.classList.toggle('touch-mode',value);
  }
  stick.addEventListener('pointerdown',e=>{
    if(!canPlay()||pointer!==null)return;
    e.preventDefault();pointer=e.pointerId;bounds=stick.getBoundingClientRect();
    stick.setPointerCapture(pointer);stick.classList.add('moving');move(e);
  });
  stick.addEventListener('pointermove',e=>{if(e.pointerId===pointer)move(e);});
  for(const name of ['pointerup','pointercancel','lostpointercapture']){
    stick.addEventListener(name,center);
    pad.addEventListener(name,stopVoice);
  }
  function press(name){
    if(name==='run'){
      locked=!locked;if(locked)standUp();
      runState();return;
    }
    if(name==='crouch'){locked=false;runState();}
    control(name);
  }
  // A touch that opens the camera wall must not also activate the tile that
  // appeared under the same finger. Allow the next genuine tap immediately.
  let consumed=null;
  document.addEventListener('pointerdown',()=>{consumed=null;},true);
  document.addEventListener('click',e=>{
    if(!consumed||e.detail===0)return;
    const last=consumed;consumed=null;
    if(e.pointerId===last.id||Math.hypot(e.clientX-last.x,e.clientY-last.y)<22){
      e.preventDefault();e.stopImmediatePropagation();
    }
  },true);
  pad.addEventListener('pointerdown',e=>{
    const btn=e.target.closest('[data-touch]');
    if(!btn||!canPlay())return;
    consumed={id:e.pointerId,x:e.clientX,y:e.clientY};
    e.preventDefault();const name=btn.dataset.touch;
    if(name==='voice'){
      if(voice!==null)return;
      voice=e.pointerId;btn.classList.add('talking');
    }
    btn.setPointerCapture(e.pointerId);press(name);
  });
  // Keyboard activation of an on-screen button has no pointerdown.
  pad.addEventListener('click',e=>{
    const name=e.target.closest('[data-touch]')?.dataset.touch;
    if(e.detail===0&&name&&name!=='voice'&&canPlay())press(name);
  });
  pad.addEventListener('contextmenu',e=>e.preventDefault());
  setEnabled(enabled);
  return {axes,reset,setEnabled,
    team(on){buttons.chat.hidden=buttons.voice.hidden=!on;},
    sync(player,crouch,night,near){
      buttons.crouch.setAttribute('aria-pressed',String(crouch));
      buttons.light.setAttribute('aria-pressed',String(player.lit&&!night));
      buttons.use.setAttribute('aria-pressed',String(night));
      buttons.interact.classList.toggle('near',near);
      buttons.run.classList.toggle('tired',!!player.tired);
      stick.classList.toggle('running',!!player.run);
    }
  };
}

