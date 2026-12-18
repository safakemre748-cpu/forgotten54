import {MAPS,getMap,mapDetails} from './maps.js';
import {RECORDS} from './records.js';
import {DIFFICULTIES,CHARACTERS,mission} from './rules.js';
export const assetUrl=path=>globalThis.forgottenAssets?.[path]||'/assets/'+path;
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const DEFAULT_KEYS={forward:'KeyW',back:'KeyS',left:'KeyA',right:'KeyD',run:'ShiftLeft',crouch:'KeyC',light:'KeyF',interact:'KeyE',drop:'KeyG',reload:'KeyR',jump:'Space',board:'Tab',voice:'KeyV',chat:'KeyT',use:'KeyQ',slot1:'Digit1',slot2:'Digit2',slot3:'Digit3',slot4:'Digit4'};
export const LABELS={forward:'İleri',back:'Geri',left:'Sol',right:'Sağ',run:'Koş',crouch:'Eğil',light:'El feneri',interact:'Etkileşim',drop:'Eşyayı bırak',reload:'Pil değiştir',jump:'Zıpla',board:'Görev defteri',voice:'Bas-konuş',chat:'Takım sohbeti',use:'Eldeki eşyayı kullan',slot1:'Çanta 1',slot2:'Çanta 2',slot3:'Çanta 3',slot4:'Çanta 4'};
export const keyName=k=>String(k).replace('Key','').replace('Digit','').replace('Left','').replace('Right','').replace('Space','Boşluk');
export const statusName={alive:'Sahada',down:'Yardım bekliyor',spectator:'İzliyor',escaped:'Kurtuldu'};
export const level=x=>Math.floor(x/150)+1;
DEFAULT_KEYS.ping='KeyP';
LABELS.ping='Konumunu işaretle';
const b=(id,text,primary=false)=>`<button class="${primary?'primary':'secondary'}" data-go="${id}">${text}</button>`;
const field=(label,x)=>`<label class="field"><span>${label}</span>${x}</label>`;
const sel=(n,choices,v)=>`<select name="${n}">${Object.entries(choices).map(([k,t])=>`<option value="${k}" ${k===String(v)?'selected':''}>${t}</option>`).join('')}</select>`;
const range=(n,l,min,max,step,v)=>field(l,`<div class="row"><input type="range" name="${n}" min="${min}" max="${max}" step="${step}" value="${v}"><output>${v}</output></div>`);
const toggle=(n,l,v)=>`<label class="toggle"><input type="checkbox" name="${n}" ${v?'checked':''}> ${l}</label>`;
const wrap=(title,body,sub='SAHA ARŞİVİ',close=true)=>`<div class="dialoghead"><div><div class="eyebrow">${sub}</div><h2>${esc(title)}</h2></div>${close?'<button class="close" data-go="back" aria-label="Geri dön">×</button>':''}</div><div class="stack">${body}</div>`;
export function content(page,c){
 const {profile:p,settings:o,stats,room:r,self,state:s,rooms,invite,joinCode,chat}=c;
 const map=getMap(p.map),me=s?.players.find(u=>u.id===self);
 if(page==='record'&&Object.hasOwn(RECORDS,c.recordId)){
  const entry=RECORDS[c.recordId];
  return wrap(entry.title,`<article class="paper"><p>${entry.text}</p><hr><small>KENAR NOTU</small><p>${entry.hint}</p></article>`,entry.stamp);
 }
 if(page==='archive'){
  const list=MAPS.map(m=>stats.archive.includes(m.id)
   ?`<button class="card" data-record="${m.id}"><strong>${RECORDS[m.id].title}</strong><small>${m.name}</small></button>`
   :`<div class="card"><strong>${m.short}</strong><small>Kayıt henüz bulunamadı.</small></div>`);
  return wrap('Mühürlü kayıtlar',`<p>Her konumda mavi halkayla işaretli bir belge saklı. Bulduğun kayıtlar burada saklanır.</p>${list.join('')}`,'SAHA ARŞİVİ');
 }
 const name=field('Oyuncu adı',`<input name="name" value="${esc(p.name)}" maxlength="20" required>`);
 if(page==='solo'||page==='create'){
  const solo=page==='solo';
  return wrap(solo?'Tek oyunculu':'Oda oluştur',`<div class="mapcard" style="background-image:linear-gradient(0deg,#0c1513ee,transparent),url(${assetUrl(map.id+'.jpg')})"><strong>${map.name}</strong></div><form id="startform" class="stack">${name}${field('Konum',sel('map',Object.fromEntries(MAPS.map(m=>[m.id,m.name])),p.map))}${field('Zorluk',sel('level',DIFFICULTIES,p.level))}${solo?'':field('Oda adı','<input name="title" maxlength="34" value="Gece vardiyası">')+field('Görünürlük',sel('privacy',{private:'Özel · kodla katıl',public:'Herkese açık'},'private'))+field('Şifre (isteğe bağlı)','<input name="password" type="password" maxlength="64" autocomplete="new-password">')}<button class="primary">${solo?'Sahaya gir':'Odayı oluştur'}</button></form>`,'SAHA GÖREVİ');}
 if(page==='multi'&&c.standalone)return wrap('Çok oyunculu',`<p>Oda açmak için ZIP dosyasını çıkarıp <strong>BASLAT.cmd</strong> dosyasını çalıştır. Sunucunun açıldığı sekmede Çok oyunculu’yu seç.</p><form class="stack" id="serverform"><p>Sunucu zaten açıksa adresini ya da arkadaşının davet bağlantısını gir.</p>${field('Sunucu veya davet bağlantısı','<input name="server" required value="http://localhost:3000" spellcheck="false" autocomplete="off">')}<button class="primary">Sunucuya bağlan</button></form>`,'EKİP BAĞLANTISI');
 if(page==='multi')return wrap('Çok oyunculu',`<p>En fazla dört kişilik bir ekiple aynı konumu araştır.</p>${b('create','Oda oluştur',true)}${b('join','Odaya katıl')}${b('servers','Sunucu listesi')}`,'EKİP BAĞLANTISI');
 if(page==='join')return wrap('Odaya katıl',`<form id="joinform" class="stack">${name}${field('Altı karakterli oda kodu',`<input name="code" minlength="6" maxlength="6" required value="${esc(joinCode||invite)}" autocapitalize="characters">`)}${field('Oda şifresi','<input name="password" type="password" maxlength="64">')}<button class="primary">Katıl</button></form>`);
 if(page==='servers')return wrap('Sunucu listesi',`${rooms.length?rooms.map(a=>`<button class="card" data-room="${a.code}"><strong>${esc(a.name)}</strong><span>${getMap(a.map).short} · ${a.count}/4 · ${a.locked?'Şifreli':'Açık'}</span></button>`).join(''):'<p>Şu anda listede açık oda yok.</p>'}${b('refresh','Listeyi yenile')}${b('create','Oda oluştur',true)}`);
 if(page==='lobby'&&r)return wrap(r.name,`<div class="row"><span>Oda kodu</span><strong class="code">${r.code}</strong>${b('copy','Daveti kopyala')}</div>${c.localHosts.length?field('Aynı ağdaki davet adresi',sel('inviteHost',Object.fromEntries(c.localHosts.map(n=>[n.host,esc(n.name)+' · '+esc(n.host)])),c.inviteHost)):''}<p>${getMap(r.map).name} · ${DIFFICULTIES[r.level]}</p><div class="roster">${r.members.map(a=>`<div class="row"><strong>${esc(a.name)}</strong><span>${a.id===r.host?'Oda sahibi · ':''}${!a.connected?'Bağlantı bekleniyor':a.ready?'Hazır':'Hazırlanıyor'}</span></div>`).join('')}</div>${b('ready',r.members.find(a=>a.id===self)?.ready?'Hazır durumunu kaldır':'Hazırım',true)}${r.host===self?b('start','Görevi başlat'):''}${b('chat','Takım sohbeti')}${b('leave','Odadan ayrıl')}`,'BEKLEME ODASI',false);
 if(page==='maps')return wrap('Haritalar',`<div class="grid">${MAPS.map(m=>`<button class="card ${m.id===p.map?'selected':''}" data-map="${m.id}"><span class="mapcard" style="display:block;background-image:url('${assetUrl(m.id+'.jpg')}')"></span><strong>${m.name}</strong><span>${m.description}</span></button>`).join('')}</div>`,'KONUM DOSYALARI');
 if(page==='character')return wrap('Karakter seçimi',`<div class="grid">${CHARACTERS.map((n,i)=>`<button class="card ${p.variant===i?'selected':''}" data-variant="${i}"><img class="portrait" src="${assetUrl('models/portrait-'+i+'.png')}" alt=""><strong>${n}</strong><small>${['Saha kayıtçısı','Teknik gözlemci','Arşiv araştırmacısı','Gece nöbetçisi'][i]}</small></button>`).join('')}</div>${field('Kıyafet',sel('skin',stats.xp>=150?{0:'Saha ceketi',1:'Gece nöbeti'}:{0:'Saha ceketi · yeni kıyafet Sv. 2'},p.skin))}${field('Fener gövdesi',sel('lamp',stats.xp>=300?{0:'Çelik',1:'Eskitme pirinç'}:{0:'Çelik · pirinç gövde Sv. 3'},p.lamp))}`);
 if(page==='settings')return wrap('Ayarlar',`<div class="grid">${field('Grafik kalitesi',sel('quality',{low:'Düşük',medium:'Orta',high:'Yüksek',ultra:'Ultra'},o.quality))}${field('Gölgeler',sel('shadow',{off:'Kapalı',medium:'Orta',high:'Yüksek'},o.shadow))}${field('Kare sınırı',sel('fps',{30:'30 FPS',60:'60 FPS',120:'120 FPS'},o.fps))}${field('Korku efektleri',sel('scare',{0:'Kapalı',0.45:'Azaltılmış',1:'Tam'},o.scare))}</div>${range('sensitivity',o.touch?'Bakış hassasiyeti':'Fare hassasiyeti',.3,3,.1,o.sensitivity)}${range('fov','Görüş açısı',55,95,1,o.fov)}${range('range','Görüş mesafesi (m)',22,110,1,o.range)}${range('volume','Ses seviyesi',0,100,1,o.volume)}${toggle('touch','Dokunmatik kontroller',o.touch)}${toggle('shake','Kamera sallanması',o.shake)}${c.standalone?'':toggle('mic','Bas-konuşa izin ver',o.mic)}${b('keys','Tuş atamaları')}${b('fullscreen','Tam ekranı değiştir')}`);
 if(page==='keys'||page==='help'){
  const keys=Object.entries(LABELS).filter(([k])=>!c.standalone||!['voice','chat','ping'].includes(k)).map(([k,l])=>page==='keys'?`<button class="row" data-key="${k}"><span>${l}</span><kbd>${keyName(o.keys[k])}</kbd></button>`:`<div class="row"><kbd>${keyName(o.keys[k])}</kbd> ${l}</div>`).join('');
  return wrap(page==='keys'?'Tuş atamaları':'Nasıl oynanır?',(page==='keys'?'<p>Bir eylem seç ve yeni tuşa bas.</p>':'<p>Servis anahtarıyla jeneratörü aç. Sigortayı takıp panoya güç ver. Nöbet defterindeki ipucunu çöz ve tahliye kilidini aç. Her oyuncu çıkıştan ayrı geçer.</p><p>Hızlı adımlar, kapılar ve ışık yaratığın dikkatini çeker. Görüş alanından çıkıp personel dolabına saklan. Girdiğini gördüyse yerini bilir. Ekip oyununda yakalanan arkadaşını 45 saniye içinde kurtar. P ile konumunu 15 saniyeliğine paylaş. Pirinç halkalar toplanabilir eşyaları gösterir. Görev defterinde konum krokisi bulunur.</p><p>Tab haritasında O ile gösterilen Ofis’e git. Bilgisayarın yanında E ile kameraları aç. Odayı seç, F ile gece görüşünü aç, Q ile ayrıl. Kamera veya tabletin çanta tuşuna basınca görüntüye geçersin. İzlerken de yakalanabilirsin.</p><p>Telefonda sol joystick ile yürü, sağda kaydırarak bak. Koşmak için joystick’i üst sınırın ötesine it veya Koş düğmesine dokun. Koş’a tekrar dokununca yürümeye dönersin. Defter simgesi haritayı açar. Dört köşeli simgeyle tam ekrana geçebilirsin. Bilgisayarda fare kilidini açmak için sahneye tıkla. Esc saha menüsünü açar.</p>')+'<div class="controls">'+keys+'</div>');}
 if(page==='credits')return wrap('Yapımcılar','<p><strong>EMREZCİ</strong></p><p>Bu proje için tasarlanan karakterler, çevre modelleri ve sesler kullanıldı.</p><p>3B görüntüleme Three.js, ağ bağlantısı Node.js ve ws, sesli iletişim WebRTC ile çalışır. Lisanslar oyun dosyalarındadır.</p>');
 if(page==='profile')return wrap('Saha kaydı',`<h3>${esc(p.name)} · Seviye ${level(stats.xp)}</h3><p>${stats.xp} XP · Sonraki seviyeye ${150-stats.xp%150} XP</p><p>${stats.matches} görev · ${stats.wins} kurtuluş · ${stats.rescues} kurtarma</p><h3>Başarımlar</h3>${[[stats.matches,'İlk vardiya'],[stats.wins,'Gün ışığı'],[stats.rescues,'Yalnız bırakmadın']].map(([n,l])=>`<div class="row"><strong>${l}</strong><span>${n?'Kazanıldı':'Kilitli'}</span></div>`).join('')}${b('archive','Mühürlü kayıtlar · '+stats.archive.length+'/5')}<small>Kayıt bu tarayıcıda tutulur.</small>`);
 if(page==='pause')return wrap(r?.solo?'Oyun duraklatıldı':'Saha menüsü',`<p>${r?.solo?'Vardiyaya kaldığın yerden devam edebilirsin.':'Ekibin sahada ilerlemeye devam ediyor.'}</p>${b('resume','Oyuna dön',true)}${b('settings','Ayarlar')}${b('board','Görev defteri')}${b('leave','Ana menüye dön')}`);
 if(page==='board'&&s){
  const mark=!r.solo&&me?.status==='alive'?b('ping','Konumumu ekibe bildir'):'';
  return wrap('Görev defteri',`<h3>${mission(s)}</h3><canvas id="plan" width="460" height="270" style="width:100%;background:#101915"></canvas><small>● Sen　◇ Çıkış　J Jeneratör　P Pano　T Terminal　O Ofis · Kameralar　▥ Dolap　✚ Yardım</small>${mark}${s.flags.archive?b('readArchive','Mühürlü kaydı oku'):''}${s.clueCode?b('read','Nöbet kaydını oku'):''}${s.players.map(q=>`<div class="row"><strong>${esc(q.name)}</strong> ${q.hidden!=null?'Saklanıyor':statusName[q.status]}</div>`).join('')}`);
 }
 if(page==='chat')return wrap('Takım sohbeti',`<div id="chatHistory" class="chat">${chat.map(m=>`<p><b>${esc(m.from)}</b>　${esc(m.text)}</p>`).join('')||'Henüz mesaj yok.'}</div><form id="chatform" class="row"><input name="text" maxlength="220" autocomplete="off" aria-label="Takım mesajı" required><button class="primary">Gönder</button></form>`);
 if(page==='keypad')return wrap('Tahliye terminali','<p>Dört haneli vardiya kodunu gir.</p><form id="codeform" class="stack"><input name="code" maxlength="4" minlength="4" inputmode="numeric" pattern="[0-9]{4}" required aria-label="Tahliye kodu"><button class="primary">Kilidi çöz</button></form>');
 if(page==='document'){const code=c.code||s?.clueCode||'0000';return wrap('Nöbet defteri',`<h3 class="code">A / ${code.slice(2)}　 B / ${code.slice(0,2)}</h3><p>“Tahliyede önce B hattını, sonra A hattını tuşla. İki haneyi de koru.”</p>`,'ARŞİVDEN BİR SAYFA');}
 if(page==='result'&&s)return wrap(me?.status==='escaped'?'Gün ışığına ulaştın':s.phase==='won'?'Ekip tahliyeyi tamamladı':'Vardiya sona erdi',`<p>${Math.floor(s.time/60)} dk ${Math.floor(s.time%60)} sn · ${s.escaped}/${s.players.length} oyuncu kurtuldu.</p><h3>+${c.reward} XP</h3>${r.solo||r.host===self?b('rematch',r.solo?'Yeniden oyna':'Ekiple lobiye dön',true):'<p>Yeni bir görev için oda sahibinin lobiyi açmasını bekleyebilirsin.</p>'}${b('leave','Ana menüye dön')}`,'GÖREV RAPORU',false);
 return wrap('Saha bağlantısı','<p>Oturum bilgisi bekleniyor.</p>');
}
export function drawPlan(map,s,id){
 const canvas=document.querySelector('#plan');if(!canvas)return;
 const ctx=canvas.getContext('2d'),size=Math.min(420/map.grid[0].length,235/map.grid.length);
 ctx.clearRect(0,0,canvas.width,canvas.height);
 const left=(460-map.grid[0].length*size)/2,top=(270-map.grid.length*size)/2;
 map.grid.forEach((row,z)=>[...row].forEach((t,x)=>{if(t==='.'){ctx.fillStyle='#394b43';ctx.fillRect(left+x*size,top+z*size,size+.1,size+.1);}}));
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 12px sans-serif';
 for(const [name,[x,z]] of Object.entries(map.stations)){ctx.fillStyle='#ebc684';ctx.fillText(({panel:'P',generator:'J',exit:'◇',keypad:'T',camera:'O'})[name],left+(x/map.cell+.5)*size,top+(z/map.cell+.5)*size);}
 for(const spot of mapDetails(map).lockers){
  ctx.fillStyle='#91b0a1';ctx.fillText('▥',left+(spot.x/map.cell+.5)*size,top+(spot.z/map.cell+.5)*size);
 }
 for(const p of s.players){
  if(!p.connected||!['alive','down'].includes(p.status))continue;
  const x=left+(p.x/map.cell+.5)*size,z=top+(p.z/map.cell+.5)*size;
  if(p.status==='down'){ctx.fillStyle='#ffd174';ctx.fillText('✚',x,z);continue;}
  if(p.ping){
   ctx.strokeStyle='#9cdbe5';ctx.lineWidth=1.5;ctx.beginPath();
   ctx.arc(left+(p.ping.x/map.cell+.5)*size,top+(p.ping.z/map.cell+.5)*size,6,0,Math.PI*2);ctx.stroke();
  }
  ctx.fillStyle=p.id===id?'#eeeada':'#8abfca';ctx.beginPath();ctx.arc(x,z,3,0,Math.PI*2);ctx.fill();
 }
}

