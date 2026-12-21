# Aloft — Cihaz Modelleri Görsel Denetim Notları (`docs/DEVICES_NOTES.md`)

`v1.9.0` (Faz 6a) kapsamında `rc-car`, `rc-remote`, `car-remote` ve `robot` prosedürel modelleri headless Chrome (`SwiftShader WebGL`, `1280×720`) ile çoklu açı ve durumlardan (`collapsed`, `exploded-l1`, `exploded-l2`) görüntülendi (`docs/ux/devices-before-*.png`).

## 1. Önce (`devices-before-*.png`) Gözlemleri

1. **RC Araba (`rc-car`)**
   - Genel silüet, kırık beyaz gövde, mavi şerit ve kauçuk tekerlekler stüdyo estetiğiyle uyumlu ve okunaklı.
   - `exploded-l1` görünümünde üst gövde kabuğu (`distance: 1.65`) kontrol PCB'sine yakın kalıyor; dikey ayrım artırılmalı.
   - Anten arka tavan köşesine yakın çıkıyor; biraz daha geriye/sola kaydırılıp taban bileziği eklenirse daha doğal oturur.
   - Ön tamponda far LED'lerinin etrafında küçük yuva/çerçeve eksikliği nedeniyle farlar küçük noktalar gibi duruyor.

2. **RC Kumanda (`rc-remote`)**
   - Joystick milleri üst kasa kapağından fazla yüksek taşıyor; montaj yüksekliği düşürülüp kapak üzerine yuvarlak bezel halkası eklenmeli.
   - Sağ alt tutamaç köşesinde alt kasayla çakışan yüzeylerde hafif z-fighting izi görüldü; tutamaçların konumu hafifçe dışa/aşağı kaydırılmalı.
   - `exploded-l1` görünümünde üst kapak (`distance: 1.35`) buton ve joystick modüllerini kısmen örtüyor; dikey mesafe artırılmalı.

3. **Engelden Kaçan Robot (`robot`)**
   - Açık çift katlı şasi, pirinç ara dikmeler, ultrasonik sensör, kırmızı H-köprü sürücü ve mini ESP32 kartı ilk bakışta net okunuyor.
   - Üstten patlatılmış görünümde `rob_brain` ve `rob_driver` dikeyde biraz daha ferah açılabilir.

4. **Araba + Kumanda (`car-remote`)**
   - İki cihazın yan yana oranı iyi; patlatıldığında aralarındaki mesafe (`1.15`) radyo yolu yayı için biraz daha geniş (`1.55`) olabilir.

## 2. Yapılan Görsel İyileştirme Turu (1 Pass)

- **`src/devices/rc-car/buildModel.js` & `explode.json`:** `rc_body_shell` patlama mesafesi `1.65 → 2.15`, `rc_control_board` `0.92 → 0.80` olarak ayarlandı; ön far LED'lerine hafif yuva bilezikleri (`CylinderGeometry`, düşük poligon) ve antene taban bileziği eklendi; anten konumu `[-0.68, 0.24, -0.58]` yapıldı.
- **`src/devices/rc-remote/buildModel.js` & `explode.json`:** Joystick modülleri `y: 0.18 → 0.04` indirildi, üst kasa kapağına iki ince joystick yuvası (bezel halkası) eklendi, tutamaçlar z-fighting'i gidermek için `±1.44, -0.26, 0.66` konumuna kaydırıldı; `rem_top_shell` patlama mesafesi `1.35 → 1.85` artırıldı.
- **`src/devices/robot/explode.json`:** `rob_brain` (`1.45 → 1.72`) ve `rob_driver` (`1.12 → 1.32`) dikey ayrımı açıldı; `rob_top_deck` (`0.85 → 0.92`) rahatlatıldı.
- **`src/devices/car-remote/explode.json`:** `pair_remote` ve `pair_car` patlama mesafesi `1.15 → 1.55` yapıldı.

## 3. Sonra (`devices-after-*.png`) Özeti

- **`rc-car` (`18.412` üçgen, `69` mesh):** Üst gövde kabuğu kontrol PCB'sinden net şekilde ayrıldı, ön far yuva bilezikleri ve anten taban bileziği eklendi.
- **`rc-remote` (`12.516` üçgen, `37` mesh):** Joystick milleri üst kapağa gömülü bezel halkalarının içine doğru yükseklikte oturdu, tutamaç köşesindeki z-fighting kayboldu, patlatmada tüm iç parçalar (`VERICI` PCB, gimbals, butonlar, anahtar) ferah biçimde okunuyor.
- **`robot` (`15.268` üçgen, `48` mesh):** Üst platform, mini ESP32 kartı ve kırmızı H-köprü sürücü dikeyde daha belirgin ayrıldı.
- **`car-remote` (`30.928` üçgen, `106` mesh):** Kumanda ve araba arasında radyo yolu yayı için geniş ve dengeli boşluk oluştu.
- Tüm cihazlar bütçe sınırları içinde (`<= 20.000` üçgen / `<= 120` mesh tekli, `<= 35.000` çiftli) kaldı.
