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
