# Aloft — Ders Görselleri Teşhis Raporu (`docs/VISUAL_AUDIT.md`)

Bu rapor `pre-visuals` (`v1.9.0`, `88f16de`) durumu üzerinde tüm **15 ders / 133 adım** taranarak üretilmiştir.

## 1. Mavi Küre + İki Silik Halka Kaynağı

- **Üreten dosya ve fonksiyon:** `src/lessons/stage3D.js` → `_buildQuizCalm()` (satır 800–826). İçerik: merkezde `0.16` yarıçaplı `slateSoft` küre + `0.85` ve `1.22` yarıçaplı iki yatay `TorusGeometry` halka.
- **Varsayılan/fallback noktaları:**
  - `src/lessons/stage3D.js`: `setScene(kind = 'quizCalm')` (satır 107–108) ve `switch (kind) default:` dalı (satır 177–179).
  - `src/lessons/lessonController.js`: `_showCalmStage()` (satır 255, `hub` ve `track` ekranları), `_applyStepScene()` (satır 694, `step.stage3d || { kind: 'quizCalm' }`), `_toggleSampleView()` (satır 710, örneklemeden soyut görünüme dönüş).
- **Etkilenen konu adımı sayısı:** **51 adım** doğrudan `quizCalm` kullanıyor; ayrıca **22** `kisa_ornekleme` adımının soyut görünümüne dönüşte de `quizCalm` açılıyor.
- **`quizCalm` adımları:** `e1-e-1`, `e1-e-3`, `e1-k-1`, `e1-k-2`, `e1-k-3`, `e2-e-1`, `e2-e-2`, `e2-k-1`, `e2-k-2`, `e2-k-3`, `e3-s-3`, `e3-k-1`, `e3-k-2`, `e3-k-3`, `e4-s-3`, `e4-k-1`, `e4-k-2`, `e4-k-3`, `e5-s-3`, `e5-k-1`, `e5-k-2`, `e5-k-3`, `el1-s-1`, `el1-e-1`, `el1-k-1`, `el1-k-2`, `el2-s-3`, `el2-e-1`, `el2-e-3`, `el2-k-1`, `el2-k-2`, `el3-s-2`, `el3-s-3`, `el3-b-1`, `el3-k-1`, `el3-k-2`, `el4-s-4`, `el4-k-1`, `el4-k-2`, `el5-s-3`, `el5-s-4`, `el5-e-1`, `el5-b-1`, `el5-k-1`, `el6-b-1`, `el6-k-1`, `el6-k-2`, `d0-k-1`, `d1-k-1`, `d2-k-1`, `d3-k-1`

## 2. Sayısal Özet (133 Adım)

| Durum | Adım Sayısı | Açıklama |
| --- | ---: | --- |
| **yer tutucu** | 51 | Sağ stüdyo alanında `quizCalm` (mavi küre + iki halka) gösteriliyor |
| **yetersiz** | 53 | Sağ alanda genel/tekrarlı 3B şekil (`dividerNodes`, `acWave`, `rcCharge`, `inductorCoil` vb.) konunun iç yapısını veya çalışma mekanizmasını göstermiyor |
| **yeterli** | 29 | Canlı 3B örnekleme (22) veya konuya özel mevcut 3B sahne+widget (5) eşleşmesi |
| **yok** | 0 | Görsel atanmamış adım |

Not: Sol panelde çalışan mevcut etkileşimli widget'lar (`resistorColor`, `diodeIv`, `sensorDivider`, `ultrasonicTiming`, `adcQuant`, `noiseAverage`, `hBridge`, `pwmDuty`, `servoPulse`, `wiringDiagram`, `calcPractice` vb.) korunacaktır. Sağ görsel alanındaki yer tutucu ve yetersiz tüm adımlar konuya özel saf SVG/Canvas animasyonlarla değiştirilecek; her konu adımına `gorsel` ve `gorsel_sartname` eklenecektir.

## 3. Tüm Ders Adımları Tablosu (133 Adım)

| Ders | Adım | Blok | Metnin özeti (başlık) | Mevcut görsel | Durum | Gereken görsel |
| --- | --- | --- | --- | --- | --- | --- |
| E1 | `e1-s-1` | `sezgi` | Elektrik yükü, iletken ve yalıtkan | stage3d: `atomFlow` / widget: `atomFlow` | **yetersiz** | `e1_atom_conductor` |
| E1 | `e1-s-2` | `sezgi` | Akım, gerilim, güç ve enerji | stage3d: `waterOhm` / widget: `NONE` | **yetersiz** | `e1_vi_power` |
| E1 | `e1-s-3` | `sezgi` | Doğru akım (DC) ve alternatif akım (AC) | stage3d: `acWave` / widget: `NONE` | **yetersiz** | `e1_dc_ac` |
| E1 | `e1-e-1` | `etkilesim_ariza` | SI önekleri ve ölçek dönüşümleri | stage3d: `quizCalm` / widget: `siPrefix` | **yer tutucu** | `e1_si_scale` |
| E1 | `e1-e-2` | `etkilesim_ariza` | Multimetreyi doğru bağlamak ve hata senaryosu | stage3d: `simpleCircuit` / widget: `multimeterFault` | **yetersiz** | `e1_multimeter_fuse` |
| E1 | `e1-e-3` | `etkilesim_ariza` | Kısa devre, sigorta ve vücuttan geçen akım | stage3d: `quizCalm` / widget: `NONE` | **yer tutucu** | `e1_multimeter_fuse` |
| E1 | `e1-k-1` | `kontrol` | Kontrol: Hızlı bağlantı sorusu | stage3d: `quizCalm` / widget: `miniQuiz` | **yer tutucu** | `e1_multimeter_fuse` |
| E1 | `e1-k-2` | `kontrol` | Hesapla: Büyüklükler ve SI alıştırması | stage3d: `quizCalm` / widget: `calcPractice` | **yer tutucu** | `e1_si_scale` |
| E1 | `e1-k-3` | `kontrol` | Özet: Güvenli ölçüm alışkanlığı | stage3d: `quizCalm` / widget: `NONE` | **yer tutucu** | `e1_vi_power` |
| E2 | `e2-s-1` | `sezgi` | Ohm kanunu: gerilim, akım ve direnç | stage3d: `waterOhm` / widget: `waterOhm` | **yetersiz** | `e1_vi_power` |
| E2 | `e2-s-2` | `sezgi` | Özdirenç ve telin geometrisi | stage3d: `atomFlow` / widget: `NONE` | **yetersiz** | `e2_resistor_cross_section` |
| E2 | `e2-e-1` | `etkilesim_ariza` | Renk kodu okuma ve seri/paralel birleştirme | stage3d: `quizCalm` / widget: `resistorColor` | **yer tutucu** | `e2_resistor_color_series` |
| E2 | `e2-e-2` | `etkilesim_ariza` | Dirençte güç kaybı, ısınma ve kılıf seçimi | stage3d: `quizCalm` / widget: `powerHeat` | **yer tutucu** | `e2_power_heat` |
| E2 | `e2-e-3` | `etkilesim_ariza` | Arıza senaryosu: dirençsiz LED | stage3d: `simpleCircuit` / widget: `simpleCircuit` | **yetersiz** | `e2_led_fault` |
| E2 | `e2-o-1` | `kisa_ornekleme` | Örnekleme: Karttaki temsili SMD direnç bölgesi | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| E2 | `e2-k-1` | `kontrol` | Kontrol: Paralel direnç sezgisi | stage3d: `quizCalm` / widget: `miniQuiz` | **yer tutucu** | `e2_resistor_color_series` |
| E2 | `e2-k-2` | `kontrol` | Hesapla: Direnç, geometri ve güç | stage3d: `quizCalm` / widget: `calcPractice` | **yer tutucu** | `e2_power_heat` |
| E2 | `e2-k-3` | `kontrol` | Özet: Doğru direnç seçimi | stage3d: `quizCalm` / widget: `NONE` | **yer tutucu** | `e2_resistor_cross_section` |
| E3 | `e3-s-1` | `sezgi` | KCL: düğümlerde akım korunumu | stage3d: `dividerNodes` / widget: `NONE` | **yetersiz** | `e3_kcl_node` |
| E3 | `e3-s-2` | `sezgi` | KVL: kapalı çevrede gerilim dengesi | stage3d: `dividerNodes` / widget: `NONE` | **yetersiz** | `e3_kvl_loop` |
| E3 | `e3-s-3` | `sezgi` | Akım bölücü ve düğüm gerilimi özeti | stage3d: `quizCalm` / widget: `NONE` | **yer tutucu** | `e3_kcl_node` |
| E3 | `e3-e-1` | `etkilesim_ariza` | Etkileşimli KCL ve KVL denge laboratuvarı | stage3d: `dividerNodes` / widget: `kclKvl` | **yetersiz** | `e3_kcl_node` |
| E3 | `e3-e-2` | `etkilesim_ariza` | Gerilim bölücü ve yük etkisi hatası | stage3d: `dividerNodes` / widget: `loadedDivider` | **yetersiz** | `e3_loaded_divider` |
| E3 | `e3-e-3` | `etkilesim_ariza` | Pilin iç direnci: yükte gerilim neden çöker? | stage3d: `waterOhm` / widget: `batteryInternalR` | **yetersiz** | `e3_battery_internal_r` |
| E3 | `e3-k-1` | `kontrol` | Kontrol: Bölücüde ağır yük etkisi | stage3d: `quizCalm` / widget: `miniQuiz` | **yer tutucu** | `e3_loaded_divider` |
| E3 | `e3-k-2` | `kontrol` | Hesapla: Düğüm, çevre ve iç direnç | stage3d: `quizCalm` / widget: `calcPractice` | **yer tutucu** | `e3_battery_internal_r` |
| E3 | `e3-k-3` | `kontrol` | Özet: Kaynaktan yüke gerçekçi bakış | stage3d: `quizCalm` / widget: `NONE` | **yer tutucu** | `e3_kvl_loop` |
| E4 | `e4-s-1` | `sezgi` | Kapasitör: elektrik alanında enerji depolama | stage3d: `rcCharge` / widget: `NONE` | **yetersiz** | `e4_capacitor_field` |
| E4 | `e4-s-2` | `sezgi` | Bobin ve manyetizma temeli | stage3d: `inductorCoil` / widget: `NONE` | **yetersiz** | `e4_inductor_flux` |
| E4 | `e4-s-3` | `sezgi` | Kapasitör ve bobini tek cümlede ayırmak | stage3d: `quizCalm` / widget: `NONE` | **yer tutucu** | `e4_cap_vs_ind_compare` |
| E4 | `e4-e-1` | `etkilesim_ariza` | RC şarj/deşarj eğrisi ve ters polarite hatası | stage3d: `rcCharge` / widget: `rcCurve` | **yetersiz** | `e4_capacitor_field` |
| E4 | `e4-e-2` | `etkilesim_ariza` | Bobin akımı aniden kesilince gerilim sıçraması | stage3d: `inductorCoil` / widget: `inductorSpike` | **yetersiz** | `e4_inductor_flux` |
| E4 | `e4-o-1` | `kisa_ornekleme` | Örnekleme: Temsili pasif ve dekuplaj kapasitör bölgesi | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| E4 | `e4-k-1` | `kontrol` | Kontrol: Flyback diyotunun görevi | stage3d: `quizCalm` / widget: `miniQuiz` | **yer tutucu** | `e4_inductor_flux` |
| E4 | `e4-k-2` | `kontrol` | Hesapla: RC/RL zaman sabiti ve enerji | stage3d: `quizCalm` / widget: `calcPractice` | **yer tutucu** | `e4_cap_vs_ind_compare` |
| E4 | `e4-k-3` | `kontrol` | Özet: Depolama ve geçiş rejimi | stage3d: `quizCalm` / widget: `NONE` | **yer tutucu** | `e4_capacitor_field` |
| E5 | `e5-s-1` | `sezgi` | Sinüs dalgası, periyot ve frekans | stage3d: `acWave` / widget: `NONE` | **yetersiz** | `e5_sine_phasor` |
| E5 | `e5-s-2` | `sezgi` | Reaktans ve empedans sezgisi | stage3d: `rcCharge` / widget: `NONE` | **yetersiz** | `e5_reactance_impedance` |
| E5 | `e5-s-3` | `sezgi` | Şebeke gerilimi, topraklama ve güvenlik sınırı | stage3d: `quizCalm` / widget: `NONE` | **yer tutucu** | `e5_mains_grounding` |
| E5 | `e5-e-1` | `etkilesim_ariza` | Tepe değeri, RMS ve faz farkı | stage3d: `acWave` / widget: `acSine` | **yetersiz** | `e5_sine_phasor` |
| E5 | `e5-e-2` | `etkilesim_ariza` | RC alçak geçiren süzgeç ve frekans yanıtı | stage3d: `rcCharge` / widget: `rcFilter` | **yetersiz** | `e5_rc_lowpass` |
| E5 | `e5-e-3` | `etkilesim_ariza` | Hata senaryosu: yüksek tepe gerilimini unutmak | stage3d: `acWave` / widget: `NONE` | **yetersiz** | `e5_sine_phasor` |
| E5 | `e5-k-1` | `kontrol` | Kontrol: Yüksek frekansta kapasitör | stage3d: `quizCalm` / widget: `miniQuiz` | **yer tutucu** | `e5_reactance_impedance` |
| E5 | `e5-k-2` | `kontrol` | Hesapla: Periyot, RMS, reaktans ve süzgeç | stage3d: `quizCalm` / widget: `calcPractice` | **yer tutucu** | `e5_rc_lowpass` |
| E5 | `e5-k-3` | `kontrol` | Özet: Temel Elektrik tamamlandı | stage3d: `quizCalm` / widget: `NONE` | **yer tutucu** | `e5_mains_grounding` |
| M1 | `el1-s-1` | `sezgi` | Gerçek dünyada pasif eleman seçmek | stage3d: `quizCalm` / widget: `NONE` | **yer tutucu** | `el1_passive_cutaways` |
| M1 | `el1-s-2` | `sezgi` | Kapasitör türleri: seramik, elektrolitik ve dekuplaj | stage3d: `rcCharge` / widget: `NONE` | **yetersiz** | `el1_cap_decoupling` |
| M1 | `el1-s-3` | `sezgi` | Bobin, ferrit boncuk, potansiyometre ve sigorta | stage3d: `inductorCoil` / widget: `NONE` | **yetersiz** | `el1_ferrite_pot_fuse` |
| M1 | `el1-e-1` | `etkilesim_ariza` | Direnç renk kodu ve eşdeğer hesabı | stage3d: `quizCalm` / widget: `resistorColor` | **yer tutucu** | `e2_resistor_color_series` |
| M1 | `el1-e-2` | `etkilesim_ariza` | Tolerans bandı ve potansiyometre davranışı | stage3d: `dividerNodes` / widget: `passiveTolerance` | **yetersiz** | `el1_resistor_tolerance_band` |
| M1 | `el1-e-3` | `etkilesim_ariza` | Hata senaryosu: elektrolitik kapasitör ters polarite | stage3d: `rcCharge` / widget: `rcCurve` | **yetersiz** | `el1_cap_decoupling` |
| M1 | `el1-o-1` | `kisa_ornekleme` | Kartta bul: temsili pasif SMD grubu | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| M1 | `el1-k-1` | `kontrol` | Kontrol: Yüksek hassasiyetli bölücüde seçim | stage3d: `quizCalm` / widget: `miniQuiz` | **yer tutucu** | `el1_resistor_tolerance_band` |
| M1 | `el1-k-2` | `kontrol` | Hesapla: Tolerans, güç ve zaman sabiti | stage3d: `quizCalm` / widget: `calcPractice` | **yer tutucu** | `el1_passive_cutaways` |
| M2 | `el2-s-1` | `sezgi` | Diyot: elektriğin tek yönlü vanası | stage3d: `simpleCircuit` / widget: `NONE` | **yetersiz** | `el2_pn_junction` |
| M2 | `el2-s-2` | `sezgi` | LED nedir ve renk neden ileri gerilimi değiştirir? | stage3d: `simpleCircuit` / widget: `NONE` | **yetersiz** | `el2_led_photons` |
| M2 | `el2-s-3` | `sezgi` | Zener diyot ve koruma diyodu | stage3d: `quizCalm` / widget: `NONE` | **yer tutucu** | `el2_diode_iv_zener` |
| M2 | `el2-e-1` | `etkilesim_ariza` | I-V eğrisi ve LED akım sınırlama direnci | stage3d: `quizCalm` / widget: `diodeIv` | **yer tutucu** | `el2_diode_iv_zener` |
| M2 | `el2-e-2` | `etkilesim_ariza` | Hata senaryosu: dirençsiz LED bağlantısı | stage3d: `simpleCircuit` / widget: `simpleCircuit` | **yetersiz** | `e2_led_fault` |
| M2 | `el2-e-3` | `etkilesim_ariza` | Seri direnç toleransı ve ısınma payı | stage3d: `quizCalm` / widget: `resistorColor` | **yer tutucu** | `e2_power_heat` |
| M2 | `el2-o-1` | `kisa_ornekleme` | Kartta bul: durum LED'leri | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| M2 | `el2-k-1` | `kontrol` | Kontrol: Neden ters bağlı LED yanmaz? | stage3d: `quizCalm` / widget: `miniQuiz` | **yer tutucu** | `el2_pn_junction` |
| M2 | `el2-k-2` | `kontrol` | Hesapla: LED direnci, LED gücü, Zener ve güç kaybı | stage3d: `quizCalm` / widget: `calcPractice` | **yer tutucu** | `el2_led_photons` |
| M3 | `el3-s-1` | `sezgi` | Neden GPIO doğrudan motor veya röle sürmez? | stage3d: `dividerNodes` / widget: `NONE` | **yetersiz** | `el3_gpio_limit` |
| M3 | `el3-s-2` | `sezgi` | BJT transistör anahtar olarak nasıl çalışır? | stage3d: `quizCalm` / widget: `NONE` | **yer tutucu** | `el3_bjt_switch` |
| M3 | `el3-s-3` | `sezgi` | MOSFET ve logic-level eşik gerilimi | stage3d: `quizCalm` / widget: `NONE` | **yer tutucu** | `el3_mosfet_channel` |
| M3 | `el3-e-1` | `etkilesim_ariza` | Etkileşim: Doğrudan GPIO hatası, BJT ve MOSFET | stage3d: `dividerNodes` / widget: `transistorSwitch` | **yetersiz** | `el3_bjt_switch` |
| M3 | `el3-e-2` | `etkilesim_ariza` | Hata senaryosu: flyback diyodu unutulan bobin yükü | stage3d: `inductorCoil` / widget: `inductorSpike` | **yetersiz** | `el3_flyback_wiring` |
| M3 | `el3-b-1` | `baglanti_semasi` | ESP32'ye nasıl bağlanır: transistörle yük sürme | stage3d: `quizCalm` / widget: `wiringDiagram` | **yer tutucu** | `el3_flyback_wiring` |
| M3 | `el3-k-1` | `kontrol` | Kontrol: Logic-level seçimi | stage3d: `quizCalm` / widget: `miniQuiz` | **yer tutucu** | `el3_mosfet_channel` |
| M3 | `el3-k-2` | `kontrol` | Hesapla: Taban direnci, MOSFET kaybı ve yük akımı | stage3d: `quizCalm` / widget: `calcPractice` | **yer tutucu** | `el3_bjt_switch` |
| M4 | `el4-s-1` | `sezgi` | Doğrusal regülatör ve ısı kaybı | stage3d: `dividerNodes` / widget: `NONE` | **yetersiz** | `el4_linear_heat` |
| M4 | `el4-s-2` | `sezgi` | Anahtarlamalı (buck) dönüştürücü sezgisi | stage3d: `inductorCoil` / widget: `NONE` | **yetersiz** | `el4_buck_switching` |
| M4 | `el4-s-3` | `sezgi` | USB gücü, besleme gürültüsü ve dekuplaj | stage3d: `rcCharge` / widget: `NONE` | **yetersiz** | `el4_usb_battery_safety` |
| M4 | `el4-s-4` | `sezgi` | Pil ve batarya temeli: Li-ion güvenlik sınırları | stage3d: `quizCalm` / widget: `NONE` | **yer tutucu** | `el4_usb_battery_safety` |
| M4 | `el4-e-1` | `etkilesim_ariza` | Karşılaştırma: lineer regülatör vs buck verimi | stage3d: `dividerNodes` / widget: `linearVsBuck` | **yetersiz** | `el4_linear_vs_buck` |
| M4 | `el4-e-2` | `etkilesim_ariza` | Etkileşim: Doğrusal regülatör ısı hesabı | stage3d: `dividerNodes` / widget: `voltageRegulator` | **yetersiz** | `el4_linear_heat` |
| M4 | `el4-e-3` | `etkilesim_ariza` | Besleme gürültüsü ve dekuplaj zaman sabiti | stage3d: `rcCharge` / widget: `rcCurve` | **yetersiz** | `el1_cap_decoupling` |
| M4 | `el4-o-1` | `kisa_ornekleme` | Kartta bul: voltaj regülatörü ve USB portu | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| M4 | `el4-k-1` | `kontrol` | Kontrol: Yüksek giriş geriliminde seçim | stage3d: `quizCalm` / widget: `miniQuiz` | **yer tutucu** | `el4_linear_vs_buck` |
| M4 | `el4-k-2` | `kontrol` | Hesapla: Lineer ısı, verim ve buck giriş akımı | stage3d: `quizCalm` / widget: `calcPractice` | **yer tutucu** | `el4_buck_switching` |
| M5 | `el5-s-1` | `sezgi` | Analog ve dijital sensör farkı | stage3d: `acWave` / widget: `NONE` | **yetersiz** | `el5_sensor_chain` |
| M5 | `el5-s-2` | `sezgi` | Sıcaklık ve ışık: NTC, LM35, DS18B20 ve LDR | stage3d: `dividerNodes` / widget: `NONE` | **yetersiz** | `el5_ntc_ldr_lm35_ds18b20` |
| M5 | `el5-s-3` | `sezgi` | Mesafe, hareket, manyetik ve çevre algılayıcıları | stage3d: `quizCalm` / widget: `NONE` | **yer tutucu** | `el5_pir_hall_imu` |
| M5 | `el5-s-4` | `sezgi` | ESP32 ADC notları: doğrusallık ve ADC2/Wi-Fi çakışması | stage3d: `quizCalm` / widget: `NONE` | **yer tutucu** | `el5_esp32_adc_notes` |
| M5 | `el5-e-1` | `etkilesim_ariza` | ADC kuantalama ve V/LSB çözünürlüğü | stage3d: `quizCalm` / widget: `adcQuant` | **yer tutucu** | `el5_adc_quantization` |
| M5 | `el5-e-2` | `etkilesim_ariza` | NTC ve LDR gerilim bölücü eğrisi | stage3d: `dividerNodes` / widget: `sensorDivider` | **yetersiz** | `el5_ntc_ldr_lm35_ds18b20` |
| M5 | `el5-e-3` | `etkilesim_ariza` | Ultrasonik TRIG/ECHO zamanlama ve mesafe | stage3d: `acWave` / widget: `ultrasonicTiming` | **yetersiz** | `el5_ultrasonic_sim` |
| M5 | `el5-e-4` | `etkilesim_ariza` | Gürültü, RC süzgeç ve hareketli ortalama | stage3d: `rcCharge` / widget: `noiseAverage` | **yetersiz** | `el5_noise_moving_avg` |
| M5 | `el5-b-1` | `baglanti_semasi` | ESP32'ye nasıl bağlanır: ADC1 sensör girişi | stage3d: `quizCalm` / widget: `wiringDiagram` | **yer tutucu** | `el5_adc1_wiring` |
| M5 | `el5-k-1` | `kontrol` | Hesapla: ADC LSB, LM35, ultrasonik ve bölücü | stage3d: `quizCalm` / widget: `calcPractice` | **yer tutucu** | `el5_calibration_offset` |
| M6 | `el6-s-1` | `sezgi` | DC motor: geri EMF ve yüksek kalkış akımı | stage3d: `inductorCoil` / widget: `NONE` | **yetersiz** | `el6_dc_motor_inside` |
| M6 | `el6-s-2` | `sezgi` | Ayrı motor beslemesi, ortak toprak ve koruma | stage3d: `dividerNodes` / widget: `NONE` | **yetersiz** | `el6_common_ground_power` |
| M6 | `el6-s-3` | `sezgi` | Servo ve step motorların temel farkı | stage3d: `squareWave` / widget: `NONE` | **yetersiz** | `el6_servo_step` |
| M6 | `el6-e-1` | `etkilesim_ariza` | PWM ile hız kontrolü ve ortalama gerilim | stage3d: `squareWave` / widget: `pwmDuty` | **yetersiz** | `el6_pwm_motor` |
| M6 | `el6-e-2` | `etkilesim_ariza` | H-köprüsü yön kontrolü ve kısa devre hatası | stage3d: `dividerNodes` / widget: `hBridge` | **yetersiz** | `el6_hbridge_switches` |
| M6 | `el6-e-3` | `etkilesim_ariza` | Standart 50 Hz servo darbe genişliği | stage3d: `squareWave` / widget: `servoPulse` | **yetersiz** | `el6_servo_step` |
| M6 | `el6-e-4` | `etkilesim_ariza` | Bobin koruması: flyback diyodu simülasyonu | stage3d: `inductorCoil` / widget: `inductorSpike` | **yetersiz** | `el6_motor_flyback` |
| M6 | `el6-b-1` | `baglanti_semasi` | ESP32'ye nasıl bağlanır: sürücü ve ayrı besleme | stage3d: `quizCalm` / widget: `wiringDiagram` | **yer tutucu** | `el6_common_ground_power` |
| M6 | `el6-k-1` | `kontrol` | Kontrol: Neden ortak toprak zorunlu? | stage3d: `quizCalm` / widget: `miniQuiz` | **yer tutucu** | `el6_common_ground_power` |
| M6 | `el6-k-2` | `kontrol` | Hesapla: PWM ortalama, servo duty ve kalkış gücü | stage3d: `quizCalm` / widget: `calcPractice` | **yer tutucu** | `el6_pwm_motor` |
| D0 | `d0-s-1` | `sezgi` | Elektrik aslında ne hareketidir | stage3d: `atomFlow` / widget: `atomFlow` | **yetersiz** | `e1_atom_conductor` |
| D0 | `d0-e-1` | `etkilesim_ariza` | Su borusu benzetmesi ve Ohm kanunu | stage3d: `waterOhm` / widget: `waterOhm` | **yetersiz** | `e1_vi_power` |
| D0 | `d0-e-2` | `etkilesim_ariza` | Kapalı devre ve dirençsiz LED arızası | stage3d: `simpleCircuit` / widget: `simpleCircuit` | **yetersiz** | `e2_led_fault` |
| D0 | `d0-o-usb` | `kisa_ornekleme` | Örnekleme: Enerji giriş soketi | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| D0 | `d0-o-pwr` | `kisa_ornekleme` | Örnekleme: Kırmızı güç göstergesi | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| D0 | `d0-o-gpio2` | `kisa_ornekleme` | Örnekleme: Kullanıcı GPIO2 LED'i | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| D0 | `d0-o-passive` | `kisa_ornekleme` | Örnekleme: Temsili pasif elemanlar | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| D0 | `d0-o-pin` | `kisa_ornekleme` | Örnekleme: Pin başlık satırları | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| D0 | `d0-k-1` | `kontrol` | Kontrol: Akımı ne sınırlar | stage3d: `quizCalm` / widget: `miniQuiz` | **yer tutucu** | `e2_led_fault` |
| D1 | `d1-s-1` | `sezgi` | Bir bilgisayarı restoran mutfağı gibi düşün | stage3d: `computerKitchen` / widget: `computerKitchen` | **yeterli** | `d1_cpu_cycle` |
| D1 | `d1-e-1` | `etkilesim_ariza` | Saat sinyali ve tempo kayması | stage3d: `squareWave` / widget: `squareWave` | **yetersiz** | `d1_clock_wave` |
| D1 | `d1-e-2` | `etkilesim_ariza` | 0 ve 1 nasıl ışığa dönüşür | stage3d: `memoryGpio` / widget: `memoryGpio` | **yeterli** | `d1_memory_gpio` |
| D1 | `d1-o-module` | `kisa_ornekleme` | Örnekleme: ESP-WROOM-32 ana modülü | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| D1 | `d1-o-shield` | `kisa_ornekleme` | Örnekleme: EMI koruma kapağı | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| D1 | `d1-o-soc` | `kisa_ornekleme` | Örnekleme: ESP32 işlemci çipi | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| D1 | `d1-o-flash` | `kisa_ornekleme` | Örnekleme: SPI Flash kalıcı bellek | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| D1 | `d1-o-crystal` | `kisa_ornekleme` | Örnekleme: 40 MHz kristal osilatör | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| D1 | `d1-k-1` | `kontrol` | Kontrol: Elektrik kesilince ne kalır | stage3d: `quizCalm` / widget: `miniQuiz` | **yer tutucu** | `d1_cpu_cycle` |
| D2 | `d2-s-1` | `sezgi` | Gerilimi düşürmek neden ısı üretir | stage3d: `voltageRegulator` / widget: `voltageRegulator` | **yeterli** | `el4_linear_heat` |
| D2 | `d2-e-1` | `etkilesim_ariza` | Seri iletişim ve hız uyuşmazlığı | stage3d: `uartTiming` / widget: `uartTiming` | **yeterli** | `d2_uart_frame` |
| D2 | `d2-e-2` | `etkilesim_ariza` | Taşıyıcı dalga ve modülasyon | stage3d: `wirelessWave` / widget: `wirelessWave` | **yeterli** | `d2_wireless_mod` |
| D2 | `d2-o-reg` | `kisa_ornekleme` | Örnekleme: 3.3V regülatör ve güç yolu | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| D2 | `d2-o-uart` | `kisa_ornekleme` | Örnekleme: USB-UART köprü çipi | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| D2 | `d2-o-buttons` | `kisa_ornekleme` | Örnekleme: EN ve BOOT butonları | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| D2 | `d2-o-antenna` | `kisa_ornekleme` | Örnekleme: 2.4 GHz PCB anten | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| D2 | `d2-k-1` | `kontrol` | Kontrol: Isınma neden büyür | stage3d: `quizCalm` / widget: `miniQuiz` | **yer tutucu** | `el4_linear_heat` |
| D3 | `d3-s-1` | `sezgi` | Ayrı parçalar yerine tek çalışan zincir | stage3d: `signalPath` / widget: `NONE` | **yeterli** | `d3_system_chain` |
| D3 | `d3-e-1` | `etkilesim_ariza` | Üç yolu karşılaştır ve kopuk halkayı bul | stage3d: `signalPath` / widget: `signalPath` | **yeterli** | `d3_system_chain` |
| D3 | `d3-o-power` | `kisa_ornekleme` | Örnekleme: Güç yolu uyanıyor | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| D3 | `d3-o-data` | `kisa_ornekleme` | Örnekleme: Kod karta ulaşıyor | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| D3 | `d3-o-reassemble` | `kisa_ornekleme` | Örnekleme: Tüm kartı yeniden topla | stage3d: `NONE` / widget: `NONE` + 3B örnekleme | **yeterli** | `3B örnekleme + soyut dönüş görseli` |
| D3 | `d3-k-1` | `kontrol` | Kontrol: Koddan ışığa doğru sıra | stage3d: `quizCalm` / widget: `miniQuiz` | **yer tutucu** | `d3_system_chain` |
