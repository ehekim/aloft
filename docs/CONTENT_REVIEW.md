# Aloft — Ders İçerikleri ve Teknik İddia İncelemesi (`docs/CONTENT_REVIEW.md`)

Bu rapor `src/lessons/data/ders-0.json` – `ders-3.json` içindeki tüm sayısal ve çip/donanım iddialarını güven düzeyine göre listeler. Her ders ~15 dakikalık 4 bloktan (`sezgi`, `etkilesim_ariza`, `kisa_ornekleme`, `kontrol`) oluşur ve ayrı lazy chunk olarak yüklenir. `v1.6.0` UX ve Tanım turunda önceki `1 dogrulanamadi` + `4 orta` iddia resmi üretici datasheet'leri ve yaygın DOIT ESP32 DevKit V1 şemasıyla karşılaştırılarak güncellenmiştir.

---

## 1. İnceleme Bekleyenler: `dogrulanamadi`

*Açık `dogrulanamadi` kaydı kalmadı (0).*

---

## 2. Temkinli / Üreticiye Göre Değişebilenler: `orta`

| Ders | İddia | Kaynak | Güven |
| --- | --- | --- | --- |
| Ders 0 | Yaygın DOIT ESP32 DevKit V1 şemasında LED akım sınırlama dirençleri genelde 1 kohm değerindedir; ancak farklı üretici ve klon revizyonlarında bu direnç değeri değişebilir. | DOIT ESP32 DevKit V1 şeması ve klon kart karşılaştırmaları | `orta` |
| Ders 0 | Yaygın DOIT ESP32 DevKit V1 (30-pin) şemasında mavi GPIO2 LED'i genelde aktif-yüksek (1 yazınca yanan) bağlıdır; ancak farklı üretici veya klon kartlarda pin numarası ya da bağlantı mantığı değişebilir. | DOIT ESP32 DevKit V1 (30-pin) referans şeması ve klon kart notları | `orta` |

---

## 3. Yüksek Güven (`yuksek`)

| Ders | İddia | Kaynak | Güven |
| --- | --- | --- | --- |
| Ders 0 | Standart USB 2.0 besleme gerilimi yaklaşık 5 V seviyesindedir. | USB 2.0 Specification (USB-IF) | `yuksek` |
| Ders 1 | ESP32-D0WDQ6 çift çekirdekli işlemcisi 240 MHz saat hızına kadar çalışabilir ve dahili 2.4 GHz Wi-Fi/BLE radyosu içerir. | Espressif ESP32 Series Datasheet | `yuksek` |
| Ders 1 | Standart ESP-WROOM-32 modülü 40 MHz kristal osilatör kullanır. | Espressif ESP32-WROOM-32 Datasheet | `yuksek` |
| Ders 1 | Espressif ESP32-WROOM-32 / 32E resmi datasheet'ine göre standart modül 4 MB dahili SPI flash ile gelir; sipariş varyantlarına (-N8, -N16 gibi) bağlı olarak 8 MB veya 16 MB sürümleri de bulunur. | Espressif ESP32-WROOM-32 / ESP32-WROOM-32E Datasheet | `yuksek` |
| Ders 2 | AMS1117 datasheet'ine göre regülatör 1 A çıkış akımı sınıfındadır ve 1 A yükte en fazla 1.3 V (düşük yüklerde tipik yaklaşık 1.1 V) dropout gerilimine sahiptir; küçük geliştirme kartlarında ısınma nedeniyle pratik sürekli akım daha düşüktür. | Advanced Monolithic Systems AMS1117 Datasheet | `yuksek` |
| Ders 2 | 115200 baud hızında 8N1 çerçevesinde bir bit yaklaşık 8.68 mikrosaniye sürer. | Standart UART zaman hesabı (1 / 115200 sn) | `yuksek` |
| Ders 2 | Bu kartta USB-UART köprü çipi olarak CP2102 temsil edilmektedir; piyasada satılan farklı ESP32 DevKit sürümlerinde aynı görev için CP2102 yanında CH340 veya CP2104 çipleri de kullanılır. | Silicon Labs CP2102 / WCH CH340 ve DOIT ESP32 DevKit kart sürümleri | `yuksek` |
| Ders 2 | Bu modeldeki AMS1117 ve CP2102 gövdeleri temsili ölçüdedir; gerçek kartta termal dağıtım bakır alanlarıyla sağlanır. | `src/scene.js` prosedürel model ve `docs/MODEL_AUDIT.md` | `yuksek` |
| Ders 3 | ESP32 DevKit üzerindeki 3.3 V mantık seviyesi 5 V girişlere doğrudan bağlanmamalıdır. | Espressif ESP32 Series Datasheet (mutlak maksimum gerilim değerleri) | `yuksek` |
| Ders 3 | Bu 3B sahnedeki pasif SMD bileşenleri (direnç, kapasitör, transistör, diyot) bire bir PCB şema yerleşimi değil, eğitim amaçlı temsili yerleşimdir. | `src/scene.js` ve `docs/MODEL_AUDIT.md` | `yuksek` |

---

## 4. `v1.6.0` Değişiklik Günlüğü (5 İddia)

| Ders / Konu | Eski Metin | Yeni Metin | Kaynak | Eski → Yeni Güven |
| --- | --- | --- | --- | --- |
| Ders 0 · GPIO2 LED mantığı | Bazı klon kartlarda GPIO2 LED'i ters lojik (0 yazınca yanan) veya farklı bir pinde bağlı olabilir. | Yaygın DOIT ESP32 DevKit V1 (30-pin) şemasında mavi GPIO2 LED'i genelde aktif-yüksek (1 yazınca yanan) bağlıdır; ancak farklı üretici veya klon kartlarda pin numarası ya da bağlantı mantığı değişebilir. | DOIT ESP32 DevKit V1 (30-pin) referans şeması ve klon kart notları | `dogrulanamadi` → `orta` |
| Ders 0 · LED direnci | Karttaki LED akım sınırlama dirençlerinin tam ohm değeri (ör. 330 ohm ile 1 kohm arası) üretici ve klon revizyonuna göre değişir. | Yaygın DOIT ESP32 DevKit V1 şemasında LED akım sınırlama dirençleri genelde 1 kohm değerindedir; ancak farklı üretici ve klon revizyonlarında bu direnç değeri değişebilir. | DOIT ESP32 DevKit V1 şeması ve klon kart karşılaştırmaları | `orta` → `orta` |
| Ders 1 · WROOM-32 flash | ESP-WROOM-32 modülünde SPI flash bellek tipik olarak 4 MB kapasitededir (bazı sürümlerde 8 MB veya 16 MB olabilir). | Espressif ESP32-WROOM-32 / 32E resmi datasheet'ine göre standart modül 4 MB dahili SPI flash ile gelir; sipariş varyantlarına (-N8, -N16 gibi) bağlı olarak 8 MB veya 16 MB sürümleri de bulunur. | Espressif ESP32-WROOM-32 / ESP32-WROOM-32E Datasheet | `orta` → `yuksek` |
| Ders 2 · AMS1117 dropout/akım | AMS1117-3.3 doğrusal regülatörü tipik olarak yaklaşık 1.1–1.3 V dropout gerilimine sahiptir ve maksimum 800 mA–1 A sınıfında değerlendirilir. | AMS1117 datasheet'ine göre regülatör 1 A çıkış akımı sınıfındadır ve 1 A yükte en fazla 1.3 V (düşük yüklerde tipik yaklaşık 1.1 V) dropout gerilimine sahiptir; küçük geliştirme kartlarında ısınma nedeniyle pratik sürekli akım daha düşüktür. | Advanced Monolithic Systems AMS1117 Datasheet | `orta` → `yuksek` |
| Ders 2 · CP2102 / CH340 | Gerçek piyasada satılan ESP32 DevKit kartlarında USB-UART köprü çipi olarak CP2102 yanında CH340 veya CP2104 varyantları da bulunur. | Bu kartta USB-UART köprü çipi olarak CP2102 temsil edilmektedir; piyasada satılan farklı ESP32 DevKit sürümlerinde aynı görev için CP2102 yanında CH340 veya CP2104 çipleri de kullanılır. | Silicon Labs CP2102 / WCH CH340 ve DOIT ESP32 DevKit kart sürümleri | `orta` → `yuksek` |

---

## 5. Model Uyumu ve Örnekleme Kancası

- Soyut bloklarda (`sezgi`, `etkilesim_ariza`, `kontrol`) tam ESP32 modeli gizlenir ve kavramlar `src/lessons/stage3D.js` ile Aloft Gerçekliği içinde anlatılır.
- `kisa_ornekleme` adımlarında yalnızca belirtilen parça veya mini grup (`src/lessons/sceneBridge.js` `enterSample`) sahneye gelir; `d3-o-reassemble` adımında tam kart yumuşakça toplanır.
- `status_led` düğümü altında **`pwr_led`** ve **`gpio2_led`** ayrı düğümler olarak bulunur.
- Eksik pasif elemanlar tek bir **`passive_smd`** grubunda toplanmış ve hem `parts.json` hem de `ders-0.json` (`temsili: true`) içinde açıkça **temsili / sembolik** olarak etiketlenmiştir.
- `public/vendor/webxr-input-profiles/*.glb` dosyaları derslerde kullanılmaz.

---

## 6. `v1.8.0` Elektronik Yolu İddia İncelemesi (M1–M6)

| Modül | İddia | Kaynak | Güven |
| --- | --- | --- | --- |
| M1 · Pasif elemanlar | Karbon film dirençler genelde ±%5, metal film dirençler yaygın olarak ±%1 tolerans sınıfında üretilir. | Genel pasif komponent üretici katalogları (Vishay / Yageo) | `orta` |
| M1 · Pasif elemanlar | Ekrandaki `passive_smd` grubu temsili ve semboliktir; gerçek karttaki pasif sayısı ve yerleşimi bire bir değildir. | `docs/MODEL_AUDIT.md` | `yuksek` |
| M2 · Diyot ve LED | Tipik LED ileri gerilimleri renge göre değişir (kırmızı ~1.8–2.2 V, yeşil ~2.0–3.2 V, mavi/beyaz ~2.8–3.4 V); kesin değer ilgili datasheet'ten alınır. | Genel LED üretici datasheet aralıkları | `orta` |
| M2 · Diyot ve LED | Yaygın DOIT ESP32 DevKit V1 şemasında LED seri dirençleri genelde 1 kΩ civarındadır; klon revizyonlarında değişebilir. | DOIT ESP32 DevKit V1 şeması | `orta` |
| M3 · Transistör | ESP32 GPIO maksimum sürücü akımı DC karakteristiklerinde `I_OH` en fazla 40 mA (`VDD_SDIO` için 20 mA) ve `I_OL` 28 mA olarak verilir; sürekli tasarımda 12 mA altı güvenli pratik önerilir. | Espressif ESP32 Series Datasheet (DC Characteristics) | `yuksek` |
| M3 · Transistör | NPN BJT doyma için `V_BE` ≈ 0.7 V ve zorlanmış beta genellikle 10–20 alınır. | Genel transistör anahtarlama uygulama notları | `orta` |
| M4 · Güç kaynakları | Standart USB 2.0 nominal beslemesi 5 V, anlaşmalı en yüksek akım 500 mA seviyesindedir. | USB 2.0 Specification (USB-IF) | `yuksek` |
| M4 · Güç kaynakları | Pratik buck dönüştürücüler tasarıma bağlı olarak genelde %80–95 verim aralığında çalışır. | Genel anahtarlamalı regülatör üretici uygulama notları (TI) | `orta` |
| M4 · Güç kaynakları | Tek hücreli Li-ion pillerde nominal ~3.6–3.7 V ve tam doluda ~4.2 V yaygındır; koruma devresi ve özel şarj entegresi güvenlik için şarttır. | Genel Li-ion hücre güvenliği standartları | `yuksek` |
| M5 · Sensörler | ESP32 12-bit SAR ADC, ~1.1 V ham iç referansa sahiptir; 0/2.5/6/11 dB zayıflatma sunar, uçlarda doğrusal değildir ve ADC2 Wi-Fi ile çakışır (Wi-Fi açıkken ADC1 `GPIO32–39` kullanılmalıdır). | Espressif ESP-IDF ADC Documentation & ESP32 Series Datasheet | `yuksek` |
| M5 · Sensörler | LM35 sensörü +10 mV/°C doğrusal çıkış ve 4–30 V besleme aralığına sahiptir; oda sıcaklığında tipik ±0.25 °C doğruluk verir. | Texas Instruments LM35 Datasheet | `yuksek` |
| M5 · Sensörler | DS18B20 1-Wire dijital sensör 9–12 bit programlanabilir çözünürlük (12-bit: 0.0625 °C, maks. 750 ms) ve -10..+85 °C aralığında ±0.5 °C doğruluk sağlar. | Analog Devices / Maxim DS18B20 Datasheet | `yuksek` |
| M5 · Sensörler | HC-SR04 ultrasonik modül tipik 40 kHz, 2–400 cm menzil, >=10 µs TRIG darbesi ve >=60 ms ölçüm aralığı ile çalışır; klon modüllerde menzil ve hassasiyet değişebilir. | HC-SR04 modül teknik dokümanları | `orta` |
| M6 · Aktüatörler | Standart hobi RC servo motorlar tipik 50 Hz (20 ms periyot) ve yaklaşık 1.0–2.0 ms darbe genişliği (1.5 ms merkez) ile kontrol edilir; bazı modeller 0.5–2.5 ms kabul eder. | Genel RC servo kontrol standardı ve üretici spesifikasyonları | `orta` |
| M6 · Aktüatörler | DC motor kalkış/kilitlenme (stall) anında geri EMF sıfıra yaklaştığı için akım sürekli çalışma akımının birkaç katına çıkabilir. | Temel DC elektrik makineleri prensipleri | `yuksek` |

### `v1.8.0` Özet (`orta` ve `dogrulanamadi`)
- **`dogrulanamadi`:** **0** açık kayıt.
- **`orta` (Elektronik M1–M6 içinde 7 kayıt; toplamda Ders 0 ile birlikte 9):**
  1. Karbon/metal film direnç tipik toleransları (M1)
  2. Renklere göre tipik LED `V_f` aralıkları (M2)
  3. DOIT ESP32 DevKit V1 LED seri direnci (~1 kΩ, klonlarda değişir) (M2 / Ders 0)
  4. NPN BJT doyma için zorlanmış beta (10–20) (M3)
  5. Pratik buck dönüştürücü verim aralığı (%80–95) (M4)
  6. HC-SR04 modül menzil/hassasiyet (klon varyasyonları) (M5)
  7. Standart hobi RC servo darbe genişliği (1.0–2.0 ms, bazı modeller 0.5–2.5 ms) (M6)

---

## 7. `v1.9.0` Cihaz Sistemi ve "Nasıl Çalışır?" İddia İncelemesi

Yeni eklenen `rc-car`, `rc-remote`, `car-remote` ve `robot` modelleri belirli bir ticari ürünü değil, eğitim amaçlı **tipik, basit, temsili** prosedürel yapıları temsil eder. Metinlerde uydurma RF menzili, pil kapasitesi veya akım değeri verilmez; değişken özellikler **"genelde / temsili"** diliyle aktarılır.

| Cihaz / Modül | İddia | Kaynak | Güven |
| --- | --- | --- | --- |
| RC Araba (`rc-car`) | Tank tipi iki motorlu düzenekte yön değişimi sol ve sağ motor hız/yön farkıyla sağlanır; dişli kutusu devri düşürüp torku artırır. | Temel diferansiyel sürüş ve redüktör mekaniği | `yuksek` |
| RC Araba (`rc-car`) | H-köprü sürücü, düşük akımlı işlemci pinlerini yüksek akımlı motorlardan ayırır ve kutup yönünü çevirir. | Temel H-köprü motor sürücü prensibi | `yuksek` |
| RC Araba (`rc-car`) | Gövde, pil sayısı/kimyası, alıcı ve anten boyutları temsili prosedürel ölçülerdedir. | `src/devices/rc-car/buildModel.js` | `yuksek` |
| RC Kumanda (`rc-remote`) | Analog joystick iki eksende potansiyometre gerilimi üretir; merkezleme yayı kolu nötr konuma döndürür. | Standart çift eksenli analog joystick yapısı | `yuksek` |
| Araba + Kumanda (`car-remote`) | Veri akışı joystick → ADC → verici → radyo dalgası → alıcı → işlemci → H-köprü → motor sırasını izler; bağlantı kaybında failsafe güvenli duruş uygular. | Genel kablosuz RC kontrol mimarisi | `yuksek` |
| Engelden Kaçan Robot (`robot`) | Ultrasonik sensör (HC-SR04 benzeri) genelde ~40 kHz darbe ve >=10 µs TRIG süresiyle çalışır; mesafe yaklaşık `d = t · 343 / 2` ile hesaplanır (oda sıcaklığı civarı). | HC-SR04 modül teknik dokümanları ve ses hızı (~343 m/s) | `orta` |
| Engelden Kaçan Robot (`robot`) | Robot üstündeki mini ESP32 kartı temsili ölçektedir; tıklandığında tam `esp32` görünümüne iner. | `src/devices/robot/parts.json` (`crossDeviceId`) | `yuksek` |
| Nasıl Çalışır (`how-it-works`) | Radyo paket kaybı senaryosu ve diferansiyel sürüş karıştırıcısı kavramsal sezgi modelidir (`scenarioMath.js`); gerçek RF menzil/gecikme verisi değildir. | `src/devices/howItWorks/scenarioMath.js` | `yuksek` |

### `v1.9.0` Özet
- **`dogrulanamadi`:** **0** açık kayıt.
- **`orta` (yeni eklenen):** Ultrasonik modül (HC-SR04 benzeri) klon/sıcaklık varyasyonları (1 kayıt).
- Tüm `v1.9.0` cihazlarında `temsili: true` bayrağı ve `"genelde / temsili"` üslubu korunmuştur.
