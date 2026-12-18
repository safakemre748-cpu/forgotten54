# The Forgotten 1.3

1–4 kişilik Türkçe birinci şahıs korku ve kaçış oyunu. Her maçta ekipman, nöbet kodu ve servis istasyonlarının yerleri değişir.

## Tek başına hemen oyna

ZIP’i çıkar ve **The-Forgotten-1.3.html** dosyasını güncel bir masaüstü tarayıcısında aç. Bu dosya beş konumu, sesleri, modelleri ve oyun mantığını içerir. Tek kişilik maç çevrim dışı çalışır. 3B sahne için WebGL 2 gerekir. Kaynak dosyalardan yeniden üretmek için proje dizininde `npm run build:solo` çalıştır.

## Telefonda oyna

Aynı ağa bağlı bilgisayarda **BASLAT.cmd** ile sunucuyu başlat. Telefonun tarayıcısında bilgisayarın yerel oyun adresini veya davet bağlantısını aç. Ana menünün sol üstünde **THE FORGOTTEN · 1.3** yazdığını kontrol et. Bir telefonun dosya önizlemesi HTML oyununu çalıştırmıyorsa tarayıcıdan aynı ağdaki sunucuya bağlan.

- Oyun ekranı telefonu çevirince yeniden boyutlanır. Tarayıcın destekliyorsa dört köşeli simgeyle tam ekrana geç.
- Sol joystick ile yürü, sağdaki boş alanda sürükleyerek bak. İkisini aynı anda kullanabilirsin.
- Koşmak için joystick’i ileri doğru üst sınırın ötesine it. Sürekli koşmak için **Koş** düğmesine dokun, kapatmak için yeniden dokun.
- **Etkileş** ile Ofis kameralarını aç. Ekrandaki **Kameraları izle** yazısına da dokunabilirsin. Çıkmak için **Çık** düğmesini kullan.
- Fener, eğilme, zıplama ve eşya kullanma düğmeleri sağda. Alttaki dört yuvanın solunda pil değiştirme, sağında eşya bırakma düğmesi var. Sağ üstte haritayı ve menüyü bulabilirsin.
- Dokunmatik düğmeleri **Ayarlar → Dokunmatik kontroller** bölümünden açıp kapatabilirsin.

## Çok oyunculu sunucuyu başlat

ZIP’in tamamını bir klasöre çıkar. Node.js 22 veya daha yeni bir sürüm kuruluysa Windows’ta **BASLAT.cmd** dosyasına çift tıkla. Oyun tarayıcıda açılır. Sunucu penceresi açık kaldığı sürece oyun çalışır. Eski sürüm aynı bağlantı noktasında çalışıyorsa başlatıcı yeni sürümü farklı bir adreste açar. Açılan yeni sekmedeki adresi kullan. Node.js kurucusu [resmî indirme sayfasında](https://nodejs.org/en/download).

macOS, Linux veya bir terminal için proje klasöründe `node server/index.js` çalıştır. Ardından [oyunu aç](http://localhost:3000). Three.js, ws, modeller, görseller ve sesler pakete dahildir. Oyunu çalıştırmak için npm kurulumu gerekmez. Kaynak bağımlılıklarını yeniden kurmak istersen `npm ci` kullan. Ön yüzün HTML giriş dosyası `public/index.html` sunucu üzerinden açılır.

Tek HTML dosyasındaki **Çok oyunculu** düğmesine tıklayarak çalışan bir sunucunun adresini veya bir arkadaşının davet bağlantısını da girebilirsin.

## Arkadaşlarını davet et

Aynı Wi-Fi ağında **Çok oyunculu → Oda oluştur** seç. Yerel sunucuda birden fazla ağ görünüyorsa kullandığın Wi-Fi veya Ethernet adresini seç. **Daveti kopyala** düğmesi oda kodunu bağlantıya ekler. Arkadaşların bu bağlantıyı telefon veya bilgisayarda açıp varsa şifreyi girebilir. Adresi elle oluşturmak için `ipconfig` ile bilgisayarın IPv4 adresini bul, başına `http://` ve sonuna `:3000` ekle. Güvenlik duvarı sorarsa Node.js için kullandığın özel ağa izin ver. Herkes **Hazırım** dedikten sonra oda sahibi maçı başlatır. Tur sonunda oda sahibi ekibi aynı lobiye döndürebilir.

**Farklı internet bağlantıları için** projeyi tek örnekli, uzun süre çalışan bir Node web servisine yayınla. Örneğin kaynak klasörünü kendi Git depona ekle, Render’da **New → Web Service** ile bu depoyu seç. Node ortamı, derleme komutu `npm ci`, başlatma komutu `npm start`, sağlık kontrolü `/health`. Barındırma hizmetinin verdiği PORT otomatik kullanılır. Yayın tamamlandığında sağlayıcının verdiği gerçek **HTTPS bağlantısını** açıp odadan **Daveti kopyala** seç. Arkadaşların bu bağlantıyı açar. Aynı servis HTML, modeller ve /ws WebSocket trafiğini sunar. [Node hizmeti kurulumu](https://render.com/docs/deploy-node-express-app) · [WebSocket desteği](https://render.com/docs/websocket)

Odalar sunucu belleğindedir. Geçici kesintide aynı tarayıcı sekmesi iki dakika içinde geri dönebilir. Sunucunun yeniden başlaması odaları kapatır. XP, açılan kıyafetler ve başarımlar oyuncunun tarayıcısında saklanır.

## Ofis ve kameralar

**Tab** ile krokiyi aç. Her haritada **O** işareti Ofis’i gösterir. Hastanede başladığın noktadan bir kapı ileride, sol tarafta. Masadaki iki monitöre yaklaş ve **E** tuşuna bas. Kameralar, jeneratör ve elektrik panosu kapalıyken de hemen açılır. Şifre terminali için güç gerekir.

- Odalardan birine tıklayıp büyüt. **E** veya sağ ok sonraki kameraya, sol ok önceki kameraya geçer. **Tab** tüm görüntüleri açar. Görüntüler sırayla yenilenir.
- **F** izlediğin kameranın gece görüşünü açıp kapatır. **Q** veya **Esc** ile bilgisayardan ayrıl. Kamera başında oyun sürer. Arkadaşlarını ve yaratığı görüntülerde görebilirsin.
- Ofis’te yerdeki gece görüş kamerasını **E** ile al. Çantadaki numarasına basarak aç, **Q** ile kapat. Güvenlik tableti de kendi çanta tuşuyla kameralara bağlanır.
- **Ayarlar → Korku efektleri** bölümünde saldırı görüntülerini azaltabilir, kapatabilir veya **Tam** seviyesini seçebilirsin. Kamera sallanmasını ayrıca kapatabilirsin.

## Kontroller

**Saklanma** için üzeri PERSONEL yazan dolabın önünde E’ye bas. Fener söner. Yaratık dolaba girdiğini gördüyse peşini bırakmaz. Çıkmak için tekrar E’ye bas.

**Takım** oyununda P ile 15 saniyeliğine bulunduğun yeri işaretleyebilirsin. Telefonda Defter’den aynı komutu seç. Yakalanan arkadaşların için yön, mesafe ve kalan süre ekranda görünür. Yanına gidip E ile kurtar.

**Mühürlü kayıtlar** mavi halkayla işaretlidir. Her konumun bir kaydı vardır. Bulduğun kayıtları ana menüde oyuncu adına tıklayarak tekrar okuyabilirsin. Her maçta kayıt bulan ekip üyeleri 20 ek XP kazanır.

WASD hareket, fare bakış, Shift koşma, C eğilme, Space zıplama, F fener, E etkileşim, G bırakma, R pil değiştirme, 1–4 çanta yuvası, Q eldeki eşyayı kullanma, Tab görev defteri ve kroki, T yazılı sohbet, V bas-konuş, Esc saha menüsü. Birden çok etkileşim hedefi olduğunda fare tekerleği seçim yapar. Dokunmatik cihazlarda ekran kumandaları kullanılır. Yakalanan ekip üyesine 45 saniye içinde yaklaşıp etkileşime girerek onu ayağa kaldırabilirsin.

Bas-konuş başlangıçta kapalıdır. Her iki oyuncu da Ayarlar’dan mikrofonu açıp V’ye basarak tarayıcı iznini verir. Mikrofon erişimi HTTPS veya localhost gerektirir. Ses mesafeyle azalır ve 20 metrede kesilir. Kısıtlayıcı ağlar için yöneticinin TURN sunucusu sağlaması gerekir. `ICE_SERVERS_JSON` ortam değişkeni geçerli WebRTC RTCIceServer nesnelerinden oluşan bir JSON dizisi kabul eder. Buraya yalnızca tarayıcı istemcilerine verilmesi uygun olan TURN bilgilerini koy. Varsayılan yapılandırma Google’ın genel STUN hizmetini kullanır.

## Haritalar ve testler

Karadere Psikiyatri Hastanesi, Sarnıç Köyü, Kuzgun Ormanı, Sahil Pansiyonu ve Eşik Araştırma İstasyonu ayrı yerleşimlere sahiptir. Oyun içinde **Nasıl oynanır?** bölümündeki görev tarifi ve **Tab** krokisiyle başlayabilirsin.

Proje klasöründe `npm test` ile görev ve ağ testlerini çalıştır. Ses dosyalarını denetlemek için `node tools/audio-check.mjs` kullan. Bu komuta bir Chromium çalıştırılabilir dosya yolu verilirse iki yapay mikrofonla gerçek WebRTC ses aktarımı da sınanır. Model ve ses üretim kaynakları tools dizininde, varlık ve bağımlılık lisansları ilgili klasörlerdedir.

