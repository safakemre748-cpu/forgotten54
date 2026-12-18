import './icons.js';
import {fitDisplay,mobileControls,toggleScreen} from './mobile.js';
import {getMap,roomAt} from './maps.js';
import {ITEMS,mission,clamp,distance} from './rules.js';
import {Soundscape} from './audio.js';
import {Voice} from './voice.js';
import {assetUrl,content,drawPlan,esc,keyName,level,DEFAULT_KEYS,LABELS,statusName} from './menu.js';

const $=id=>document.getElementById(id),modal=$('modal');
let touch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
const storage={
 read(key,fallback,session=false){try{return JSON.parse((session?sessionStorage:localStorage).getItem('forgotten.'+key))??fallback;}catch{return fallback;}},
 write(key,data,session=false){try{(session?sessionStorage:localStorage).setItem('forgotten.'+key,JSON.stringify(data));}catch{}}
};
const settings={touch,quality:touch?'low':'high',shadow:touch?'off':'medium',fps:touch?30:60,range:68,volume:65,sensitivity:1.35,fov:74,scare:.45,shake:true,mic:false,...storage.read('settings',{})};
touch=settings.touch;
settings.keys={...DEFAULT_KEYS,...settings.keys};
const profile={name:'Araştırmacı',variant:0,skin:0,lamp:0,map:'hospital',level:'normal',...storage.read('profile',{})};
const stats={xp:0,matches:0,wins:0,rescues:0,completed:[],archive:[],...storage.read('stats',{})};
let recordId='';
const sound=new Soundscape();let socket,room=null,self='',s=null,view=null,page='',pages=[],rooms=[],chat=[],retry=0,joinCode='',code='',reward=0;
let credential=storage.read('session',null,true),rebind='',toastTimer,loadingMatch='',failedMatch='',lastRender=0,lastHUD=0,drag=null,ending='';
const standalone=Boolean(globalThis.forgottenSolo);
let soloSession=null,localHosts=[],inviteHost='';
let muted=storage.read('muted',false),voice=null,crouch=false,selectedOption=0,wonkyLock=false;
const keys=new Set(),invite=(new URL(location.href).searchParams.get('room')||'').toUpperCase().slice(0,6);
function saveUser(){storage.write('profile',profile);storage.write('settings',settings);storage.write('muted',muted);home();}
function soundLevel(){sound.volume(muted?0:settings.volume/100);voice?.volume(muted?0:settings.volume/100);}
function unlock(){sound.unlock().catch(()=>{});soundLevel();}
function toast(message){
 $('modalNotice').textContent=modal.open?message:'';
 $('toast').textContent=message;$('toast').hidden=false;$('toast').classList.add('show');clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>{$('toast').classList.remove('show');$('toast').hidden=true;$('modalNotice').textContent='';},3300);
}
function send(data,quiet=false){
 if(standalone){
  if(data.t==='create'&&data.solo){
    soloSession=globalThis.forgottenSolo(data,onMessage);
    return true;
  }
  if(!soloSession)return false;
  soloSession.handle(data);return true;
 }
 if(socket?.readyState===WebSocket.OPEN){socket.send(JSON.stringify(data));return true;}
 if(!quiet)toast('Sunucuyla bağlantı kuruluyor. Biraz sonra tekrar dene.');return false;
}
function action(a,extra={}){send({t:'act',a,...extra});}
function home(){
 const map=getMap(profile.map);$('locname').textContent=map.name;$('backdrop').style.backgroundImage=`url("${assetUrl(map.id+'.jpg')}")`;
 $('tagline').textContent=({hospital:'Gece vardiyası hiç bitmedi.',village:'Meydandaki son lamba hâlâ yanıyor.',forest:'Patikadaki ayak izleri geri dönmüyor.',inn:'Son misafir anahtarını bırakmadı.',lab:'Yer altında bir hat hâlâ açık.'})[map.id];
 $('profileLabel').textContent=profile.name+'　·　Sv. '+level(stats.xp);
 $('audioBtn').setAttribute('aria-pressed',String(!muted));$('audioBtn').style.opacity=muted?'.5':'1';
}
function connection(on){$('network').innerHTML='<b></b> '+(on?'Sunucu çevrim içi':'Yeniden bağlanılıyor');$('network').classList.toggle('online',on);}
function data(){return {profile,settings,stats,room,self,state:s,rooms,invite,joinCode,chat,code,reward,standalone,recordId,localHosts,inviteHost};}
function paint(){
 if(!page)return;const div=$('modalinner');div.innerHTML=content(page,data());if(!modal.open)modal.showModal();
 if(page==='board'&&view)drawPlan(view.map,s,self);
 if(page==='chat'){const hist=$('chatHistory');hist.scrollTop=hist.scrollHeight;document.querySelector('#chatform input')?.focus();}
}
function idle(){keys.clear();pad.reset();drag=null;voice?.release();}
function openPage(next,track=true){
 if(page&&page!==next&&track)pages.push(page);
 const wasOpen=modal.open;page=next;rebind='';idle();
 if(!wasOpen&&view){if(document.pointerLockElement)document.exitPointerLock();if(room?.solo)send({t:'pause',on:true},true);}
 paint();
}
function closePage(resume=true){page='';pages=[];rebind='';$('modalNotice').textContent='';if(modal.open)modal.close();
 if(resume&&view&&s?.phase==='playing'&&room?.solo)send({t:'pause',on:false},true);
}
function back(){if(rebind){rebind='';paint();return;}
 if(page==='lobby'||page==='result')return;
 if(pages.length){page=pages.pop();paint();return;}
 if(room&&!view&&room.phase==='lobby'){openPage('lobby',false);return;}closePage();if(view)lockMouse();
}
function lockMouse(){if(!view||view.feed>=0||touch||modal.open||document.pointerLockElement||wonkyLock)return;
 try{const result=$('game').requestPointerLock?.();result?.catch(()=>{wonkyLock=true;toast('Bakmak için sahneye basılı tutup sürükle.');});}catch{wonkyLock=true;}}
modal.addEventListener('cancel',e=>{e.preventDefault();back();});
function resetGame(){
 loadingMatch='';failedMatch='';ending='';view?.dispose();view=null;s=null;code='';crouch=false;selectedOption=0;idle();
 voice?.close();voice=null;
 if(document.pointerLockElement)document.exitPointerLock();closePage(false);$('home').hidden=false;$('world').hidden=true;$('loading').hidden=true;$('chatlog').textContent='';
 sound.tick({dt:0,playing:false});home();
}
function cleanup(){
 soloSession?.dispose();soloSession=null;
 resetGame();room=null;self='';credential=null;chat=[];storage.write('session',null,true);
}
function inviteLink(){
 const url=new URL(location.href);
 if(inviteHost)url.hostname=inviteHost;
 url.search='?room='+room.code;url.hash='';return url.href;
}
async function prepareInvite(){
 if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))return;
 try{
  const response=await fetch('/api/local-invite');
  if(!response.ok)return;
  localHosts=await response.json();
  const main=localHosts.find(n=>/wi-?fi|wlan|ethernet|kablosuz/i.test(n.name)&&!/virtual|vEthernet|vpn/i.test(n.name));
  inviteHost=(main||localHosts[0])?.host||'';
 }catch{localHosts=[];}
}
function ensureVoice(){
 if(!voice){voice=new Voice((to,data)=>send({t:'voice',to,data},true),toast);soundLevel();}
 if(s)voice.setRoster(self,s.players);return voice;
}
function speak(){if(!settings.mic){toast('Bas-konuş için Ayarlar bölümünde mikrofonu etkinleştir.');return;}if(!room||room.solo)return toast('Sesli sohbet ekip odasında kullanılabilir.');ensureVoice().press();}
function connect(){
 if(standalone){
  $('network').innerHTML='<b></b> Tek oyunculu · Çevrim dışı';
  $('network').classList.add('online');
  return;
 }
 socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws');
 socket.onopen=()=>{
  retry=0;connection(true);
  if(credential)send({t:'resume',...credential});
  else if(invite&&!room&&!page){joinCode=invite;openPage('join');}
  else if(!room&&!page&&new URL(location.href).searchParams.has('multi')){
    history.replaceState(null,'',location.pathname);openPage('multi');
  }
 };
 socket.onclose=e=>{connection(false);idle();if(e.code===4001){cleanup();toast('Oturum başka bir sekmeye geçti.');setTimeout(connect,800);return;}
 if(room)toast('Bağlantı kesildi. Aynı odaya yeniden bağlanılıyor.');setTimeout(connect,Math.min(10000,500*2**Math.min(retry++,5)));};
 socket.onerror=()=>{};socket.onmessage=e=>{let d;try{d=JSON.parse(e.data);}catch{return;}onMessage(d);};
}
function onMessage(d){
 if(d.t==='error'){toast(d.text);return;}
 if(d.t==='expired'){cleanup();toast('Oda süresi doldu. Yeni bir oda açabilirsin.');return;}
 if(d.t==='joined'){self=d.id;credential={id:d.id,code:d.code,token:d.token};storage.write('session',credential,true);return;}
 if(d.t==='left'){cleanup();return;}
 if(d.t==='reset'){resetGame();return;}
 if(d.t==='list'){rooms=d.rooms;if(page==='servers')paint();return;}
 if(d.t==='room'){
  room=d;
  if(d.phase==='lobby'&&view)resetGame();
  if(d.phase==='lobby'&&!d.solo&&page!=='chat'){pages=[];openPage('lobby',false);}
  return;
 }
 if(d.t==='voice'){if(settings.mic&&voice)voice.signal(d.from,d.data).catch(()=>{});return;}
 if(d.t==='chat'){
  chat.push(d);if(chat.length>60)chat.shift();
  if(page==='chat'){const el=$('chatHistory');if(!el.querySelector('p'))el.textContent='';const line=document.createElement('p');line.textContent=d.from+' · '+d.text;el.append(line);el.scrollTop=el.scrollHeight;}
  else{const line=document.createElement('div');line.textContent=d.from+' · '+d.text;$('chatlog').append(line);setTimeout(()=>line.remove(),6000);if(!view)toast(line.textContent);}
  return;
 }
 if(d.t==='event'){event(d);return;}
 if(d.t==='state'){
  if(s&&s.match!==d.s.match)resetGame();
  s=d.s;
  if(s.flags.archive&&!stats.archive.includes(s.map)){stats.archive.push(s.map);storage.write('stats',stats);}
  if(view){view.set(s);voice?.setRoster(self,s.players);}
  else if(loadingMatch!==s.match&&failedMatch!==s.match)launch(s);
  if(s.phase!=='playing'&&ending!==s.match&&view)endGame();
 }
}
async function launch(initial){
 const match=initial.match;loadingMatch=match;closePage(false);$('home').hidden=true;$('world').hidden=true;
 const loading=$('loading');loading.hidden=false;loading.style.backgroundImage=`linear-gradient(0deg,#09100ff0,#10141255),url(${assetUrl(initial.map+'.jpg')})`;
 $('loadTitle').textContent=getMap(initial.map).name;$('loadInfo').textContent=initial.players.map(q=>q.name).join(' · ');
 $('loadTip').textContent=touch?'Haritadaki O işaretine git. Ofis’teki bilgisayara yaklaş ve Etkileş’e dokun. Kameralar elektriksiz çalışır.':'Tab · Haritadaki O işaretine git. Ofis bilgisayarında E ile kameraları aç. Elektrik gerekmez.';$('loadBar').value=1;
 if(room?.solo)send({t:'pause',on:true},true);
 try{
  const {GameView}=await import('./view.js');$('loadBar').value=2;await GameView.load();
  if(loadingMatch!==match)return;$('loadBar').value=3;await new Promise(requestAnimationFrame);if(loadingMatch!==match)return;
  view=new GameView($('game'),s,self,settings,sound);$('loadBar').value=4;loading.hidden=true;$('world').hidden=false;view.resize();loadingMatch='';
  pad.team(!room?.solo);
  if(room?.solo)send({t:'pause',on:false},true);
  if(s.phase!=='playing')endGame();else toast(touch?'Soldan yürü, sağda kaydırarak bak. Koşmak için kolu ileri it.':'Sahneye tıkla · WASD ile yürü · Tab ile krokiyi aç.');
 }catch(e){console.error(e);failedMatch=match;send({t:'leave'},true);cleanup();toast('3B sahne açılamadı. WebGL 2 destekli bir tarayıcıda donanım hızlandırmayı etkinleştir.');}
}
function endGame(){
 ending=s.match;const p=s.players.find(q=>q.id===self);
 reward=25+Math.min(p.finds,12)*4+p.rescues*25+(p.status==='escaped'?110:0)+(s.flags.archive?20:0);
 if(!stats.completed.includes(s.match)){
  stats.xp+=reward;stats.matches++;stats.rescues+=p.rescues;if(p.status==='escaped')stats.wins++;
  stats.completed=[...stats.completed.slice(-99),s.match];storage.write('stats',stats);
 }
 sound.play(s.phase==='won'?'success':'fail');const id=s.match;
 setTimeout(()=>{if(s?.match===id){pages=[];openPage('result',false);}},settings.scare&&p.status!=='escaped'?1800:550);
}
function event(d){
 if(d.kind==='note'||d.kind==='notice'){toast(d.text);return;}
 if(d.kind==='end')return;
 if(d.kind==='archive'){
  recordId=d.map;
  if(!stats.archive.includes(d.map)){stats.archive.push(d.map);storage.write('stats',stats);}
  if(d.by===self&&view)openPage('record');
  else toast('Ekibin mühürlü bir kayıt buldu. Görev defterine eklendi.');
  return;
 }
 if(d.kind==='document'){code=d.code;if(view&&(s?.players.length===1||d.manual))openPage('document');else toast('Nöbet kaydı bulundu. Görev defterinden oku.');return;}
 if(d.kind==='keypad'){openPage('keypad');return;}
 if(d.kind==='camera'){if(view&&view.feed<0&&view.me.status==='alive'){
   idle();view.cameraFeed();if(document.pointerLockElement)document.exitPointerLock();
   sound.play('ui');
  }return;}
 if(d.kind==='night'){if(view&&view.feed<0){view.night=!view.night;sound.play('ui');}return;}
 if(['door','pickup','power','radio'].includes(d.kind))sound.play(d.kind,{x:d.x,z:d.z});
 if(d.kind==='caught'){
  const p=s?.players.find(q=>q.id===d.id);
  if(p?.id===self&&modal.open)closePage(false);
  toast(p?.id===self?(s.players.length>1?'Yakalandın. Ekibin seni kurtarabilir.':'Yakalandın.'):(p?.name||'Ekip üyesi')+' yardım bekliyor.');
 }
 view?.event(d.kind,d);
}
function interact(){
 if(!view)return;
 if(view.feed>=0){view.cameraFeed();return;}
 if(view.me.status!=='alive'){view.spectate++;return;}
 const opts=view.interactions();const c=opts[selectedOption%Math.max(1,opts.length)];
 if(c){action('interact',{kind:c.kind,id:c.id});selectedOption=0;if(c.kind==='locker')crouch=false;}
 else if(view.me.hidden==null)action('use');
}
function cameraControl(cmd){
 if(!view||view.feed<0)return;
 view.desk.input(cmd);sound.play('ui');
 if(view.feed<0){idle();lockMouse();}
}
function used(){if(view?.feed>=0)cameraControl('exit');else if(view?.night)view.night=false;else action('use');}
function dispatch(id){
 switch(id){
 case 'back':back();return;
 case 'resume':closePage();lockMouse();return;
 case 'leave':if(!send({t:'leave'},true))cleanup();return;
 case 'ready':send({t:'ready',ready:!room?.members.find(p=>p.id===self)?.ready});return;
 case 'start':send({t:'start'});return;
 case 'copy':{
  const link=inviteLink();
  const fallback=()=>{
   const box=document.createElement('input');box.readOnly=true;box.value=link;box.setAttribute('aria-label','Davet bağlantısı');
   $('modalinner').append(box);box.focus();box.select();
  };
  if(navigator.clipboard?.writeText)navigator.clipboard.writeText(link).then(()=>toast(inviteHost?'Aynı ağ için davet bağlantısı kopyalandı.':'Davet bağlantısı kopyalandı.')).catch(fallback);
  else fallback();
  return;
 }
 case 'rematch':{
  if(standalone){cleanup();send({...profile,t:'create',solo:true});}
  else send({t:'rematch'});
  return;
 }
 case 'read':openPage('document');return;
 case 'readArchive':recordId=s.map;openPage('record');return;
 case 'interact':interact();return;
 case 'next':selectedOption++;return;
 case 'ping':action('ping');back();return;
 case 'refresh':send({t:'list'});return;
 case 'servers':openPage('servers');send({t:'list'});return;
 case 'audio':muted=!muted;soundLevel();saveUser();return;
 case 'fullscreen':toggleScreen(toast);return;
 default:openPage(id);return;
 }
}
document.addEventListener('click',e=>{
 const el=e.target.closest('button');if(!el)return;unlock();
 if(el.dataset.cam!==undefined)return cameraControl(el.dataset.cam);
 if(el.dataset.go){sound.play('ui');dispatch(el.dataset.go);}
 if(el.dataset.room){joinCode=el.dataset.room;openPage('join');}
 if(el.dataset.record&&stats.archive.includes(el.dataset.record)){recordId=el.dataset.record;openPage('record');}
 if(el.dataset.map){profile.map=el.dataset.map;saveUser();paint();toast(getMap(profile.map).name+' seçildi.');}
 if(el.dataset.variant!==undefined){profile.variant=Number(el.dataset.variant);saveUser();paint();}
 if(el.dataset.key){rebind=el.dataset.key;el.querySelector('kbd').textContent='Tuşa bas';}
 if(el.dataset.slot!==undefined)action('slot',{n:Number(el.dataset.slot)});
});
document.addEventListener('submit',e=>{
 const form=e.target;e.preventDefault();unlock();const d=Object.fromEntries(new FormData(form));
 if(form.id==='serverform'){
  const value=d.server.trim();
  try{
   const url=new URL(/^https?:\/\//i.test(value)?value:'http://'+value);
   if(!['http:','https:'].includes(url.protocol)||url.username||url.password||!url.hostname)throw Error();
   if(!url.searchParams.has('room'))url.searchParams.set('multi','1');
   location.assign(url.href);
  }catch{toast('Sunucu adresini veya davet bağlantısını kontrol et.');}
  return;
 }
 if(form.id==='startform'||form.id==='joinform'){profile.name=String(d.name).trim()||'Araştırmacı';if(d.map)profile.map=d.map;if(d.level)profile.level=d.level;saveUser();}
 if(form.id==='startform')send({...profile,...d,t:'create',solo:page==='solo',private:d.privacy!=='public'});
 if(form.id==='joinform')send({...profile,...d,t:'join',code:d.code.trim().toUpperCase()});
 if(form.id==='chatform'&&d.text.trim()){send({t:'chat',text:d.text});form.reset();form.elements.text.focus();}
 if(form.id==='codeform'){back();action('interact',{kind:'station',id:'keypad',code:d.code});}
});
document.addEventListener('input',e=>{if(e.target.type==='range')e.target.nextElementSibling.textContent=e.target.value;});
document.addEventListener('change',e=>{
 const el=e.target,n=el.name;
 if(n==='inviteHost'&&localHosts.some(entry=>entry.host===el.value)){inviteHost=el.value;return;}
 if(page==='character'&&['skin','lamp'].includes(n)){profile[n]=Number(el.value);saveUser();}
 if((page==='solo'||page==='create')&&n==='map'){const map=getMap(el.value),card=document.querySelector('.mapcard');card.style.backgroundImage=`linear-gradient(0deg,#0c1513ee,transparent),url(${assetUrl(map.id+'.jpg')})`;card.querySelector('strong').textContent=map.name;}
 if(page!=='settings'||!(n in settings))return;
 settings[n]=el.type==='checkbox'?el.checked:['quality','shadow'].includes(n)?el.value:Number(el.value);
 if(n==='touch'){touch=settings.touch;idle();pad.setEnabled(touch);}
 if(n==='mic'&&!settings.mic){voice?.close();voice=null;}soundLevel();view?.config(settings);saveUser();
});
function control(name){
 if(name==='ping'){if(room&&!room.solo)action('ping');return;}
 if((name==='chat'||name==='voice')&&room?.solo)return;
 if(name.startsWith('slot'))return action('slot',{n:Number(name.slice(-1))-1});
 if(['light','jump','drop','reload'].includes(name))return action(name);
 switch(name){case 'interact':interact();break;case 'use':used();break;case 'crouch':crouch=!crouch;break;case 'board':openPage('board');break;case 'chat':openPage('chat');break;case 'voice':speak();break;case 'pause':openPage('pause');break;case 'next':selectedOption++;break;}
}
document.addEventListener('keydown',e=>{
 if(rebind){e.preventDefault();if(e.code==='Escape'){rebind='';paint();return;}if(Object.entries(settings.keys).some(([k,v])=>v===e.code&&k!==rebind)){toast('Bu tuş başka bir eyleme atanmış.');return;}settings.keys[rebind]=e.code;saveUser();rebind='';paint();return;}
 if(modal.open){if(page==='board'&&e.code===settings.keys.board){e.preventDefault();back();}return;}
 if(!view)return;const id=Object.keys(settings.keys).find(k=>settings.keys[k]===e.code);
 if(view.feed>=0){
  const cmd=e.code==='Escape'||id==='use'?'exit':e.code==='ArrowLeft'?'prev':
    e.code==='ArrowRight'||id==='interact'?'next':id==='light'?'ir':id==='board'?'grid':
    /^Digit[0-9]$/.test(e.code)?String((Number(e.code.at(-1))||10)-1):null;
  if(cmd!==null){e.preventDefault();if(!e.repeat)cameraControl(cmd);}
  return;
 }
 if(id||e.code==='Escape'){e.preventDefault();keys.add(e.code);if(!e.repeat)control(e.code==='Escape'?'pause':id);}
});
document.addEventListener('keyup',e=>{keys.delete(e.code);if(e.code===settings.keys.voice)voice?.release();});
window.addEventListener('blur',idle);document.addEventListener('visibilitychange',()=>{if(document.hidden&&view&&!modal.open&&s?.phase==='playing')openPage('pause');});

document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&view&&view.feed<0&&!modal.open&&s?.phase==='playing'&&!touch)openPage('pause');});
$('game').addEventListener('pointerdown',e=>{if(!view||view.feed>=0||modal.open||drag)return;unlock();if(e.pointerType==='mouse'&&!wonkyLock){lockMouse();}drag={id:e.pointerId,x:e.clientX,y:e.clientY,scale:e.pointerType==='touch'?clamp(1180/Math.min(view.width,view.height),1.7,3.9):1};$('game').setPointerCapture?.(e.pointerId);});
document.addEventListener('pointermove',e=>{if(!view||view.feed>=0||modal.open)return;
 if(document.pointerLockElement){view.look(e.movementX,e.movementY);return;}
 if(drag?.id===e.pointerId){view.look((e.clientX-drag.x)*drag.scale,(e.clientY-drag.y)*drag.scale);drag.x=e.clientX;drag.y=e.clientY;}
});
for(const name of ['pointerup','pointercancel','lostpointercapture']){
 $('game').addEventListener(name,e=>{if(drag?.id===e.pointerId)drag=null;});
}
$('game').addEventListener('wheel',e=>{if(!view)return;e.preventDefault();selectedOption+=1;},{passive:false});
const pad=mobileControls({
 enabled:touch,control,standUp:()=>{crouch=false;},releaseVoice:()=>voice?.release(),
 canPlay:()=>!!view&&view.feed<0&&!modal.open&&s?.phase==='playing'
});
fitDisplay(()=>{
 if(view){idle();view.resize();}
});
setInterval(()=>{
 const joy=pad.axes;
 if(!view||s?.phase!=='playing')return;
 const down=k=>keys.has(settings.keys[k])?1:0,allow=!modal.open&&view.feed<0&&view.me.hidden==null;
 send({t:'input',f:allow?clamp(down('forward')-down('back')+joy.f,-1,1):0,s:allow?clamp(down('right')-down('left')+joy.s,-1,1):0,
  yaw:view.yaw,pitch:view.pitch,run:allow&&!!(down('run')||joy.run),crouch},true);
},50);
function html(id,value){const el=$(id);if(el._lastMarkup!==value){el.innerHTML=value;el._lastMarkup=value;}}
function teamHud(p){
 const statuses=[],waypoints=[];
 for(const q of s.players){
  if(!q.connected){statuses.push(`<div>${esc(q.name)} · Bağlantı bekleniyor</div>`);continue;}
  const down=q.status==='down';
  const status=down?`Yardım · ${Math.max(0,Math.ceil(q.downUntil-s.time))} sn`:q.hidden!=null?'Saklanıyor':statusName[q.status];
  statuses.push(`<div class="${down?'rescue':q.ping?'signal':''}">${esc(q.name)} · ${status}</div>`);
  if(q.id===p.id)continue;
  if(down)waypoints.push({x:q.x,z:q.z,label:q.name+' · Yardım',priority:0});
  else if(q.ping)waypoints.push({...q.ping,label:q.name+' · İşaret',priority:1});
 }
 html('teambar',s.players.length>1?statuses.join(''):'');
 const target=waypoints.sort((a,b)=>a.priority-b.priority||distance(a,p)-distance(b,p))[0];
 if(!target||p.status!=='alive'||view.feed>=0){html('compass','');return;}
 const bearing=Math.atan2(target.x-p.x,p.z-target.z)+view.yaw;
 html('compass',`<span class="bearing" style="transform:rotate(${bearing.toFixed(2)}rad)"></span>${esc(target.label)} · ${Math.round(distance(target,p))} m`);
}
function hud(){
 const p=view.me,region=roomAt(view.map,p.x,p.z),opts=view.interactions(),choice=opts[selectedOption%Math.max(1,opts.length)];
 if(touch)pad.sync(p,crouch,view.night,!!choice);
 html('mission',`<small>${esc(region?.label||view.map.short)}${room&&!room.solo?` · Oda: ${esc(room.code)}`:""}</small><strong>${mission(s)}</strong>`);
 teamHud(p);
 if(page==='board')drawPlan(view.map,s,self);
 const cycle=opts.length>1?(touch?'<button class="cycle" data-go="next">Değiştir</button>':'<small>· Tekerlekle seç</small>'):'';
 const hint=choice&&(touch?`<button class="tapPrompt" data-go="interact">${esc(choice.label)}</button>`:`<kbd>${keyName(settings.keys.interact)}</kbd> ${esc(choice.label)}`);
 html('prompt',choice?hint+' '+cycle:'');
 html('meters',`<div class="meter">Pil <strong>%${Math.ceil(p.charge)}</strong><progress max="100" value="${Math.ceil(p.charge)}"></progress></div><div class="meter">Dayanıklılık <strong>%${Math.ceil(p.stamina)}</strong><progress max="100" value="${Math.ceil(p.stamina)}"></progress></div>`);
 html('slots',p.bag.map((item,i)=>touch?`<button class="slot ${p.slot===i?'active':''}" data-slot="${i}" aria-label="${i+1} · ${ITEMS[item]||'Boş yuva'}"><small>${i+1}</small>${item?`<i data-i="${item}"></i>`:'–'}</button>`:`<button class="slot ${p.slot===i?'active':''}" data-slot="${i}"><small>${i+1}</small> ${item?ITEMS[item]:'—'}</button>`).join(''));
 const observer=$('observer');
 if(touch&&!view.night&&p.status==='alive'&&p.hidden==null&&p.bag[p.slot]&&p.slot!==0)observer.textContent=ITEMS[p.bag[p.slot]];
 else if(view.night)observer.textContent='Gece görüşü · '+(touch?'Kullan':keyName(settings.keys.use))+' ile kapat';
 else if(p.status!=='alive')observer.textContent=statusName[p.status]+' · '+(view.subject?.name||'')+' · Etkileş ile oyuncu değiştir';
 else if(p.hidden!=null)observer.textContent=p.spotted?'Yaratık saklandığın yeri biliyor.':'Saklanıyorsun';
 else if(p.safe>s.time)observer.textContent='Koruma · '+Math.ceil(p.safe-s.time)+' sn';
 else observer.textContent='';
}
function frame(now){requestAnimationFrame(frame);if(!view||document.hidden)return;const elapsed=now-lastRender;if(elapsed+1<1000/settings.fps)return;
 lastRender=now;view.render(Math.min(.1,elapsed/1000),!modal.open);if(now-lastHUD>125){hud();lastHUD=now;}}
home();$('toast').hidden=true;soundLevel();if(!standalone)prepareInvite();connect();requestAnimationFrame(frame);

