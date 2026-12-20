# Aloft — Ders İçerikleri ve Teknik İddia İncelemesi (`docs/CONTENT_REVIEW.md`)

Bu rapor `src/lessons/data/ders-0.json` – `ders-3.json` içindeki tüm sayısal ve çip/donanım iddialarını güven düzeyine göre listeler. Her ders ~15 dakikalık 4 bloktan (`sezgi`, `etkilesim_ariza`, `kisa_ornekleme`, `kontrol`) oluşur ve ayrı lazy chunk olarak yüklenir. `orta` ve `dogrulanamadi` satırları kullanıcı tarafından incelenip mühürlenmek üzere ayrı tablolarda verilmiştir.

---

## 1. İnceleme Bekleyenler: `dogrulanamadi`

| Ders | İddia | Kaynak | Güven |
| --- | --- | --- | --- |
| Ders 0 | Bazı klon kartlarda GPIO2 LED'i ters lojik (0 yazınca yanan) veya farklı bir pinde bağlı olabilir. | Çeşitli üretici kart şemaları (tek standart yok) | `dogrulanamadi` |

---

## 2. İnceleme Bekleyenler: `orta`

| Ders | İddia | Kaynak | Güven |
| --- | --- | --- | --- |
| Ders 0 | Karttaki LED akım sınırlama dirençlerinin tam ohm değeri (ör. 330 ohm ile 1 kohm arası) üretici ve klon revizyonuna göre değişir. | DOIT ESP32 DevKit V1 klon kart şema karşılaştırmaları | `orta` |
| Ders 1 | ESP-WROOM-32 modülünde SPI flash bellek tipik olarak 4 MB kapasitededir (bazı sürümlerde 8 MB veya 16 MB olabilir). | Espressif ESP32-WROOM-32 sipariş varyantları | `orta` |
| Ders 2 | AMS1117-3.3 doğrusal regülatörü tipik olarak yaklaşık 1.1–1.3 V dropout gerilimine sahiptir ve maksimum 800 mA–1 A sınıfında değerlendirilir. | AMS1117 / LM1117 üretici veri sayfaları | `orta` |
| Ders 2 | Gerçek piyasada satılan ESP32 DevKit kartlarında USB-UART köprü çipi olarak CP2102 yanında CH340 veya CP2104 varyantları da bulunur. | Çeşitli üretici kart sürümleri | `orta` |

---

## 3. Yüksek Güven (`yuksek`)

| Ders | İddia | Kaynak | Güven |
| --- | --- | --- | --- |
| Ders 0 | Standart USB 2.0 besleme gerilimi yaklaşık 5 V seviyesindedir. | USB 2.0 Specification (USB-IF) | `yuksek` |
| Ders 1 | ESP32-D0WDQ6 çift çekirdekli işlemcisi 240 MHz saat hızına kadar çalışabilir ve dahili 2.4 GHz Wi-Fi/BLE radyosu içerir. | Espressif ESP32 Series Datasheet | `yuksek` |
| Ders 1 | Standart ESP-WROOM-32 modülü 40 MHz kristal osilatör kullanır. | Espressif ESP32-WROOM-32 Datasheet | `yuksek` |
| Ders 2 | 115200 baud hızında 8N1 çerçevesinde bir bit yaklaşık 8.68 mikrosaniye sürer. | Standart UART zaman hesabı (1 / 115200 sn) | `yuksek` |
| Ders 2 | Bu modeldeki AMS1117 ve CP2102 gövdeleri temsili ölçüdedir; gerçek kartta termal dağıtım bakır alanlarıyla sağlanır. | `src/scene.js` prosedürel model ve `docs/MODEL_AUDIT.md` | `yuksek` |
| Ders 3 | ESP32 DevKit üzerindeki 3.3 V mantık seviyesi 5 V girişlere doğrudan bağlanmamalıdır. | Espressif ESP32 Series Datasheet (mutlak maksimum gerilim değerleri) | `yuksek` |
| Ders 3 | Bu 3B sahnedeki pasif SMD bileşenleri (direnç, kapasitör, transistör, diyot) bire bir PCB şema yerleşimi değil, eğitim amaçlı temsili yerleşimdir. | `src/scene.js` ve `docs/MODEL_AUDIT.md` | `yuksek` |

---

## 4. Model Uyumu ve Örnekleme Kancası

- Soyut bloklarda (`sezgi`, `etkilesim_ariza`, `kontrol`) tam ESP32 modeli gizlenir ve kavramlar `src/lessons/stage3D.js` ile Aloft Gerçekliği içinde anlatılır.
- `kisa_ornekleme` adımlarında yalnızca belirtilen parça veya mini grup (`src/lessons/sceneBridge.js` `enterSample`) sahneye gelir; `d3-o-reassemble` adımında tam kart yumuşakça toplanır.
- `status_led` düğümü altında **`pwr_led`** ve **`gpio2_led`** ayrı düğümler olarak bulunur.
- Eksik pasif elemanlar tek bir **`passive_smd`** grubunda toplanmış ve hem `parts.json` hem de `ders-0.json` (`temsili: true`) içinde açıkça **temsili / sembolik** olarak etiketlenmiştir.
- `public/vendor/webxr-input-profiles/*.glb` dosyaları derslerde kullanılmaz.
