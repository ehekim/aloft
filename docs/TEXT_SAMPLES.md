# Seçilmiş 12 Önce / Sonra Örneği (v1.12.0)

Bu belge, metin sadeleştirme turunun tonunu ve yapısını gösteren 12 temsili örneği içerir: 3 Temel Elektrik, 4 Elektronik, 1 ESP32, 2 parça kartı, 1 terim ve 1 arayüz metni.

### 1. Temel Elektrik — E1 (`e1` / `e1-s-2`)
- **Önce (54 kelime):** Su tesisatı benzetmesi bu dört temel büyüklüğü birbirinden ayırır. Depo basıncı gerilimdir (volt, V); yükleri iten farkı gösterir. Borudan saniyede geçen su miktarı akımdır (amper, A); birim zamanda geçen elektrik yükü (coulomb, C) oranıdır. Güç (watt, W) bu ikisinin çarpımıdır ve iş yapma hızını anlatır. Enerji (joule veya Wh) gücün süre boyunca biriken toplamıdır.
- **Sonra (28 kelime):** Su deposu örneğini izle. Depo basıncı gerilimdir, yükleri ileri iter. Borudan saniyede geçen su akımdır. Bu ikisinin çarpımı gücü verir. Enerji ise gücün zamanla biriken toplamıdır. Kaydırıcıları dene.
- **Aklında kalsın:** Gerilim basınçtır, akım debi, güç ise iş hızıdır.
- **Daha derin:** *(varsayılan kapalı — eski teknik metin ve formül korundu)*

### 2. Temel Elektrik — E2 (`e2` / `e2-s-1`)
- **Önce (37 kelime):** Ohm kanunu üç temel büyüklük arasındaki doğrusal bağı kurar: gerilim büyüdükçe akım artar, direnç büyüdükçe akım azalır. Bu ilişkiyi su deposu ve daralan boru benzetmesiyle görmek kolaydır. Kaydırıcıları hareket ettirip aynı gerilimde direncin akımı nasıl sınırladığını izle.
- **Sonra (25 kelime):** Su borusunu daralttıkça geçen su azalır. Devrede aynı işi direnç yapar. Gerilimi yükseltirsen akım artar, direnci büyütürsen akım düşer. Kaydırıcıları çevir, akış noktalarının hızını izle.
- **Aklında kalsın:** Gerilim artarsa akım artar; direnç artarsa azalır.
- **Daha derin:** *(varsayılan kapalı — eski teknik metin ve formül korundu)*

### 3. Temel Elektrik — E4 (`e4` / `e4-s-1`)
- **Önce (61 kelime):** Kapasitör, aralarında ince bir yalıtkan (dielektrik) bulunan iki iletken plakadan oluşur. Plakalar arasına gerilim uygulandığında bir plaka artı, diğer plaka eksi yükle dolar ve aradaki elektrik alanda enerji (E = ½CV²) birikir. Gerilimin aniden değişmesi sonsuz akım gerektireceği için kapasitör ani gerilim değişimlerine direnir. Bu özellik onu besleme hattındaki küçük çukurları doldurmak, gürültüyü yumuşatmak ve zamanlama gecikmeleri oluşturmak için ideal kılar.
- **Sonra (27 kelime):** Kapasitörü küçük bir su deposu gibi düşün. İki plaka arasında yalıtkan vardır; dolunca yükü orada saklar. Bu yüzden gerilimin birden değişmesine direnir. Besleme hattındaki ani düşüşleri doldurur.
- **Aklında kalsın:** Kapasitör ani gerilim değişimine karşı durur.
- **Daha derin:** *(varsayılan kapalı — eski teknik metin ve formül korundu)*

### 4. Elektronik — Sensörler (M5) (`el-5` / `el5-s-1`)
- **Önce (48 kelime):** Fiziksel dünyadaki sıcaklık, ışık veya basınç sürekli değişen analog büyüklüklerdir. Analog çıkışlı bir sensör doğrudan değişen bir gerilim üretir ve mikrodenetleyicinin ADC birimiyle okunur. Dijital sensörler ise bu dönüşümü kendi içlerinde yapıp sonucu 1-Wire, I2C veya SPI gibi sayısal protokollerle iletir; bu sayede kablo gürültüsüne daha dayanıklı olurlar.
- **Sonra (25 kelime):** Sıcaklık ve ışık gibi etkiler süreklidir. Analog sensör bunu değişen gerilime çevirir. Dijital sensör ise sayıyı kendi içinde üretip paket olarak yollar. Kaydırıcıyla zinciri izle.
- **Aklında kalsın:** Analog gerilim yollar, dijital hazır sayı yollar.
- **Daha derin:** *(varsayılan kapalı — eski teknik metin ve formül korundu)*

### 5. Elektronik — Transistör (M3) (`el-3` / `el3-s-1`)
- **Önce (89 kelime):** Espressif ESP32 Series Datasheet verilerine göre tekil bir GPIO çıkışı test koşullarında yüksek seviyede en fazla 40 mA (bazı güç alanlarında 20 mA) verebilir ve alçak seviyede 28 mA çekebilir. Ancak güvenilir uzun ömürlü tasarımda sürekli akım tipik olarak 12 mA altında tutulur; ayrıca tüm pinlerin eşzamanlı toplam akımı da çip termal sınırı içindedir. Bir röle bobini veya DC motor ise yüzlerce miliamper çeker; ayrıca kesilme anında yüksek ters gerilim üreterek çipi kalıcı olarak bozar. Bu yüzden mikrodenetleyici pini güç vermek için değil, yalnızca kontrol sinyali göndermek için kullanılır.
- **Sonra (24 kelime):** Mikrodenetleyici pini ince bir musluk gibidir. Bir motoru veya röleyi doğrudan beslemeye gücü yetmez. Çok akım çekersen çip ısınır ve bozulur. Araya sürücü koy.
- **Aklında kalsın:** Pin yalnızca komut verir; yükü sürücü taşır.
- **Daha derin:** *(varsayılan kapalı — eski teknik metin ve formül korundu)*

### 6. Elektronik — Motor Sürücüler (M6) (`el-6` / `el6-s-1`)
- **Önce (59 kelime):** Dönen bir DC motor aynı zamanda küçük bir jeneratör gibi davranır ve uygulanan gerilime ters yönde bir gerilim üretir; buna geri EMF (back EMF) denir. Normal dönüşte geri EMF net akımı sınırlar. Ancak kalkış veya mil kilitlenme (stall) anında motor dönmediği için geri EMF sıfırdır ve yalnızca sargı direnci kalır; bu yüzden kalkış akımı sürekli çalışma akımının katları olabilir.
- **Sonra (25 kelime):** Motor dönerken küçük bir üreteç gibi davranır ve akımı dengeler. İlk kalkışta veya sıkıştığında hiç dönmez. Bu yüzden yüksek akım çeker. Gerilimi çevir, rotoru izle.
- **Aklında kalsın:** Kilitli motor yüksek akım çeker ve ısınır.
- **Daha derin:** *(varsayılan kapalı — eski teknik metin ve formül korundu)*

### 7. Elektronik — Güç Kaynakları (M4) (`el-4` / `el4-s-1`)
- **Önce (59 kelime):** Doğrusal bir voltaj regülatörü giriş ile çıkış arasındaki gerilim farkını ayarlanabilir bir direnç gibi üstünde tutarak çıkışı sabitler. Giriş akımı ile çıkış akımı neredeyse eşit olduğundan aradaki fark doğrudan ısıya dönüşür: P = (V_in − V_out) · I. Verim ise yaklaşık V_out / V_in oranıdır; örneğin 12 V girişi 3.3 V çıkışa indirirken enerjinin büyük kısmı ısı olarak harcanır.
- **Sonra (24 kelime):** Regülatör bir vana gibi çalışır: girişe ne verirsen ver, çıkışı sabit tutar. Aradaki fazlalık yok olmaz, ısı olur. Kaydırıcıyı çevir, regülatörün nasıl ısındığını izle.
- **Aklında kalsın:** Fazla gerilim doğrusal regülatörde ısı olur.
- **Daha derin:** *(varsayılan kapalı — eski teknik metin ve formül korundu)*

### 8. ESP32 — Ders 2 (`ders-2` / `d2-s-1`)
- **Önce (50 kelime):** Dışarıdan gelen besleme çoğu zaman hassas çiplerin dayanabileceğinden yüksektir. Doğrusal bir voltaj regülatörü çıkıştaki gerilimi sabit tutan akıllı bir vana gibi çalışır. Giriş ile çıkış arasındaki fark yok olmaz; devreden geçen akımla çarpılarak ısı olarak gövdede açığa çıkar. Giriş gerilimini yükselterek verimin nasıl düştüğünü ve ısı çubuğunun nasıl büyüdüğünü gözlemle.
- **Sonra (23 kelime):** Regülatör bir vana gibi çalışır: girişe ne verirsen ver, çıkışı sabit tutar. Fazlalık yok olmaz, ısı olur. Kaydırıcıyı çevir, regülatörün nasıl ısındığını izle.
- **Aklında kalsın:** Fazla gerilim gövdede ısıya dönüşür.
- **Daha derin:** *(varsayılan kapalı — eski teknik metin ve formül korundu)*

### 9. Parça Kartı — Voltaj Regülatörü (`esp32` / `voltage_regulator`)
- **Önce (19 kelime):** Doğrusal voltaj regülatörü (bu kartta AMS1117); USB'den gelen 5 V gerilimi işlemcinin güvenle çalışacağı sabit 3.3 V düzeyine düşürür.
- **Sonra — Katman 1 (11 kelime):** Gelen 5 V gerilimi çipin sevdiği sabit 3,3 V düzeyine düşürür.
- **Sonra — Katman 2 (14 kelime):** Bir basınç vanası gibi fazla gerilimi kesip ısıya çevirir. Böylece hassas parçalar güvenle çalışır.
- **Sonra — Düşün (8 kelime):** Giriş gerilimini çok yükseltirsen bu parça neden ısınır?
- **Daha derin (Katman 3):** *(varsayılan kapalı — teknik ayrıntı korundu)*

### 10. Parça Kartı — Ultrasonik Sensör (`robot` / `rob_ultrasonic`)
- **Önce (17 kelime):** Ses dalgası (genelde 40 kHz) gönderip yankının dönüş süresinden önündeki engelin uzaklığını ölçen sensör (HC-SR04 benzeri, temsili).
- **Sonra — Katman 1 (8 kelime):** Ses yankısının dönüş süresinden mesafe ölçen ön sensördür.
- **Sonra — Katman 2 (14 kelime):** Kulağın duymadığı kısa bir ses yollar ve yankıyı bekler. Süre uzadıkça engel daha uzaktır.
- **Sonra — Düşün (9 kelime):** Çok yumuşak bir yastık sesi yansıtmazsa ölçüm ne olur?
- **Daha derin (Katman 3):** *(varsayılan kapalı — teknik ayrıntı korundu)*

### 11. Terim Sözlüğü — MOSFET (`terimler.json` / `mosfet`)
- **Önce (14 kelime):** Kapı (gate) gerilimiyle akımı kontrol eden, neredeyse hiç sürekli kapı akımı çekmeyen anahtarlama elemanı.
- **Sonra (7 kelime):** Küçük bir gerilimle büyük akımı süren anahtardır.
- **Örnek:** Neredeyse hiç kontrol akımı çekmeden yük açar.
- **Daha derin:** *(varsayılan kapalı)*

### 12. Arayüz Metni (`index.html` / `audioController.js`)
- **Önce:** `Ses başlatılamadı; görsel mod devam ediyor.` / `Parçaya gel, ya da Patlat'a bas`
- **Sonra:** `Ses açılamadı; sessiz devam ediyor.` / `Bir parçaya gel ya da Patlat'a bas`
