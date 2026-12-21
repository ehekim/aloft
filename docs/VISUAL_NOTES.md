# Aloft — Ders Görselleri Eleştiri ve İyileştirme Notları (`docs/VISUAL_NOTES.md`)

`v1.10.0` (Faz 5) kapsamında üretilen **15 kontak sayfası** (`docs/ux/lessons/contact-*.png`) ve `verify:visuals` animasyon kanıtı sonuçları incelendi.

## 1. Önce (`verify:visuals` İlk Koşu + Kontak Sayfası İncelemesi)

- `133` adımın `128`'i ilk koşuda animasyon ve kontrol testini geçti; `5` adımda iki görsel statik başlangıç durumundaydı:
  - `e5_mains_grounding` (`e5-s-3`, `e5-k-3`): normal çalışma modunda (`fault = false`) animasyon yoktu (`0.00000` piksel farkı).
  - `el3_flyback_wiring` (`el3-e-2`, `el3-b-1`, `el6-e-4`): anahtar kapalıyken (`on = true`) ana bobin akımı animasyonu yoktu (`0.00000` piksel farkı).
- Kontak sayfalarında görsel olarak tespit edilen kusurlar:
  1. **`e1_multimeter_fuse`:** `evaluateMultimeterWiring` 4 parametre beklerken 3 parametreyle çağrılmıştı (yanlış uyarı metni görünüyordu) ve multimetre ekranında `"~5.0 V (yü"` metni kutudan taşıyordu.
  2. **`e3_loaded_divider` & `el5_adc1_wiring`:** Dikey tel üzerindeki dirençler yatay çizilmişti; etiketler dikey telle çakışıyordu.
  3. **`el3_gpio_limit`:** Ortadaki yeşil `Transistör / Sürücü` kutusunun ortasından yatay tel geçip yazıyı çiziyordu.
  4. **`e3_kcl_node`:** `"Düğüm"` etiketi dikey tel üzerine biniyordu.
  5. **`e2_led_fault`:** `"LED (Vf ≈ 2.0 V)"` etiketi sağ tele hafifçe taşıyordu.
  6. **`el1_cap_decoupling`:** `"Kutuplu değil"` metni çember kenarına çok yakındı.
  7. **`el6_hbridge_switches`:** `"Kısa devre!"` düğmesinde sakin dil kuralına aykırı ünlem işareti vardı.
  8. **`d2_wireless_mod`:** Alt okuma kutusunda ilk yüklemede değer metni boş kalıyordu.

## 2. Yapılan İyileştirme Turu (1 Pass)

- `src/lessons/visuals/primitives.js`: `drawResistor` içine `vertical: true` modu eklendi (etiket sol dışa `anchor="end"` hizalandı).
- `src/lessons/visuals/temelVisuals.js`:
  - `e1_multimeter_fuse`: doğru 4 argümanlı `evaluateMultimeterWiring(mode, wiring, 5, 100)` çağrısı ve taşmayan ekran yazıları.
  - `e2_led_fault`: LED ve etiketi iç telden uzağa alındı.
  - `e3_kcl_node`: `"Düğüm"` etiketi sola kaydırıldı.
  - `e3_loaded_divider`: `R1 1k`, `R2 1k`, `Yük` dikey moda çevrildi.
  - `e5_mains_grounding`: normal çalışmada Faz/Nötr üzerinde salınan AC yük noktaları eklendi.
- `src/lessons/visuals/elektronikVisuals.js`:
  - `el1_cap_decoupling`: çember yarıçapı `40 → 48`, etiket `"Kutupsuz"`.
  - `el3_gpio_limit`: yatay çizgi kutunun arkasında iki segmente ayrıldı.
  - `el3_flyback_wiring`: anahtar kapalıyken ana devre akım animasyonu eklendi.
  - `el5_adc1_wiring`: `R_sabit` ve `Sensör` dikey moda çevrildi.
  - `el5_pir_hall_imu`: İvmeölçer modunda yay salınım genliği artırıldı, kapasitif kenar çubukları ve nabız halkası eklendi.
  - `el5_esp32_adc_notes`: `ADC1` içine sürekli örnekleme noktası, `ADC2` üstüne Wi-Fi açıkken yayılan çakışma dalga yayları eklendi.
  - `el6_hbridge_switches`: `"Kısa devre!"` → `"Kısa devre"`.
  - `d2_wireless_mod`: başlangıç metni `'Veri taşıyıcı dalgaya bindirildi'` yapıldı.

## 3. Sonra (Yeniden Doğrulama)

- `npm.cmd run check`: tüm testler geçti (`lint`, `build`, `test:core`, `test:hover`, `test:calc`, `test:lessons`, `test:visuals`, `test:devices`, `test:xr`).
- `test:visuals`: `56` görsel (`20` Temel Elektrik + `36` Elektronik/ESP32), `127` kontrol doğrulandı, `quizCalmRemoved: true`.
- `verify:visuals` (`LESSON_VISUALS_VERIFIED`):
  - `15` ders, **`133/133` adım geçti**, `0` hata.
  - `57` benzersiz görsel kontrol test edildi (`minCtrlDiff: 0.01112`).
  - Animasyon farkı (`t=0` vs `t≈650 ms`): tüm adımlar eşiğin üstünde (`minAnimDiff: 0.00075`).
  - Performans: `maxAvgFrameMs: 0.247 ms` (hedef `< 4 ms`), `stoppedOnClose: true`.
- `15` kontak sayfası (`docs/ux/lessons/contact-*.png`) yeniden üretildi; `e1`, `e2`, `e3`, `el-1`, `el-3`, `el-5`, `el-6`, `ders-2` görsel olarak incelendi.
- **Kalan küçük görsel notlar (davranış/animasyon etkisi yok):**
  - `el3_gpio_limit`: akım noktaları ortadaki `"Transistör / Sürücü"` metninin üzerinden geçiyor.
  - `d2_regulator_heat`: turuncu akış noktaları `"Lineer Regülatör"` kutusunun içindeki etiket hizasından geçiyor.
  - `verify:visuals` `t=0` ve `t≈650 ms` karşılaştırması yapar; gerçek kullanıcı cihazlarında fiziksel akıcılık ve tarayıcı SVG metin yerleşimi ayrıca gözle kontrol edilmelidir.

## 4. `v1.11.0` Faz 1 — Çift Kontrol Taraması ve Tek Durum Kaynağı

Tüm 15 ders / 133 adım tarandı. Sol paneldeki etkileşimli simülasyon widget'ı ile sağdaki görsel kontrollerinin **aynı büyüklüğü iki ayrı yerde kontrol ettiği `43` adım** tespit edildi:

- **Temel Elektrik (14 adım):** `e1-s-1` (`atomFlow`), `e1-e-1` (`siPrefix`), `e1-e-2` (`multimeterFault`), `e2-s-1` (`waterOhm`), `e2-e-1` (`resistorColor`), `e2-e-2` (`powerHeat`), `e2-e-3` (`simpleCircuit`), `e3-e-1` (`kclKvl`), `e3-e-2` (`loadedDivider`), `e3-e-3` (`batteryInternalR`), `e4-e-1` (`rcCurve`), `e4-e-2` (`inductorSpike`), `e5-e-1` (`acSine`), `e5-e-2` (`rcFilter`).
- **Elektronik M1–M6 (19 adım):** `el1-e-1` (`resistorColor`), `el1-e-2` (`passiveTolerance`), `el1-e-3` (`rcCurve`), `el2-e-1` (`diodeIv`), `el2-e-2` (`simpleCircuit`), `el2-e-3` (`resistorColor`), `el3-e-1` (`transistorSwitch`), `el3-e-2` (`inductorSpike`), `el4-e-1` (`linearVsBuck`), `el4-e-2` (`voltageRegulator`), `el4-e-3` (`rcCurve`), `el5-e-1` (`adcQuant`), `el5-e-2` (`sensorDivider`), `el5-e-3` (`ultrasonicTiming`), `el5-e-4` (`noiseAverage`), `el6-e-1` (`pwmDuty`), `el6-e-2` (`hBridge`), `el6-e-3` (`servoPulse`), `el6-e-4` (`inductorSpike`).
- **ESP32 Ders 0–3 (10 adım):** `d0-s-1` (`atomFlow`), `d0-e-1` (`waterOhm`), `d0-e-2` (`simpleCircuit`), `d1-s-1` (`computerKitchen`), `d1-e-1` (`squareWave`), `d1-e-2` (`memoryGpio`), `d2-s-1` (`voltageRegulator`), `d2-e-1` (`uartTiming`), `d2-e-2` (`wirelessWave`), `d3-e-1` (`signalPath`).

Çözüm (`src/lessons/stepStateStore.js` + `lessonController.js`):
- `miniQuiz`, `calcPractice` ve `wiringDiagram` sol panelde kaldı.
- Diğer `43` adımda sol paneldeki kopya kontrol widget'ları kaldırılıp, görselin altındaki **tek kontrol sırasına** ve **tek `StepStore` kaynağına** bağlı salt-okunur canlı özet kartına (`.lsn-synced-summary`) dönüştürüldü.
- Sayfa/pencere başlığı ve manifest adı `"Aloft"` olarak genelleştirildi (`"ESP32 exploded view"` kaldırıldı); dersler ve cihazlar dinamik olarak `Aloft · <isim>` yazar.

## 5. `v1.11.0` — 3B Ders Görselleri Eleştiri ve İyileştirme Turu

İlk tam 3B `verify:visuals` koşusunda **133/133 adım geçti** (`webglContextsCreated: 1`, `geoDelta: 2`, `texDelta: -1`, `maxCpuUpdateMs: 0.248 ms`, `stoppedOnClose: true`, `minNonBg: 0.5703`, `minAnimDiff: 0.00759`, `minCtrlDiff: 0.00437`).

Kontak sayfaları ve 7 adet 3 kareli animasyon şeridi (`strip-*.png`) incelendiğinde şu görsel iyileştirmeler tespit edilip **tek turda** düzeltildi:
1. **`e4_capacitor_field` (`strip-capacitor.png`):** Köşe 2B HUD grafiğinde `res.points[i].v` yerine `res.points[i].voltageV` okunacak şekilde düzeltildi; RC şarj/deşarj eğrisi ve hareketli nokta görünür hale getirildi.
2. **`el3_mosfet_channel` (`strip-mosfet.png`):** İletim kanalı katmanı ön yüzeye (`depth: 1.44`, `z: 0.02`) genişletildi, elektron akışı ön kesit yüzüne (`z: 0.72`) alındı.
3. **`el6_dc_motor_inside` (`strip-dc-motor.png`):** Stator mıknatısları biraz açıldı (`±0.68`) ve kamera açısı kesit ağzını görecek şekilde `[3.2, 2.3, 3.6]` yapıldı.
4. **`e1_multimeter_fuse` (`contact-e1.png`):** Multimetre gövdesindeki `bevel` payı nedeniyle gömülen LCD ekranı `z: 0.248` konumuna çekildi.
5. **`el5_adc1_wiring` (`contact-el-5.png`):** Dikey `R_sabit` direnci NTC sensör başlığından ayrılacak şekilde `y: 2.02` konumuna alındı.
6. **`el6_pwm_motor` (`contact-el-6.png`):** `Ortalama gerilim` sütunu köşe HUD kartından uzaklaştırıldı.
7. **`engine3d.js`:** Ufuksuz zemin materyalinde `fog: false` yapıldı ve temas gölgesi opaklığı `0.52` seviyesine yumuşatıldı.
8. **Eski `el3_gpio_limit` ve `d2_regulator_heat` notları kapandı:** Yeni 3B sahnelerde teller/parçacıklar etiketlerden ve gövde metinlerinden ayrıldı.

Son doğrulama sonuçları (`npm.cmd run check` ve `npm.cmd run verify:visuals` — `LESSON_VISUALS_VERIFIED`):
- `15` ders, **`133/133` adım geçti**, `0` hata, `57` benzersiz kontrol test edildi, `7` animasyon şeridi üretildi.
- `webglContextsCreated: 1`, `geoDelta: 2` (`9 → 11`), `texDelta: -1` (`2 → 1`), `stoppedOnClose: true`.
- `maxCpuUpdateMs: 0.162 ms` (hedef `< 1.5 ms`), `minNonBg: 0.6182`, `minAnimDiff: 0.0068`, `minCtrlDiff: 0.00372`.
- GPU render süresi SwiftShader ortamında donanım GPU'yu temsil etmediği için **"doğrulanamadı"**.
