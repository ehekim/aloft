# Metin Sadeleştirme Kaydı (v1.12.0)

Bu belge, `text-simplify` dalında (önceki durum: `pre-text` etiketi) yapılan tüm metin sadeleştirmelerini özetler.
Kaynaklı teknik iddiaların tamamı [CONTENT_REVIEW.md](CONTENT_REVIEW.md) ile bağlantılıdır; formüller ve ayrıntılı sayılar silinmemiş, varsayılan kapalı **Daha derin** alanlarına taşınmıştır.

## Özet Tablo (Önce / Sonra)

| Alan | Öğe Sayısı | Önce Ort. Kelime | Sonra Ort. Kelime | Değişim |
| --- | ---: | ---: | ---: | ---: |
| Ders adımları (`metin`) | 133 | 42.6 | 21.1 | -50% |
| Terim sözlüğü (`kisa`) | 74 | 13.1 | 6.8 | -48% |
| Cihaz parça kartları (`aciklama` / `katman1`) | 87 | 14.3 | 8.0 | -44% |
| Sinyal yolu adımları (`desc`) | 25 | 9.6 | 6.3 | -34% |
| Rehberli turlar (`tourData.js`) | 5 tur (25 adım, 15 soru) | — | sadeleştirildi | — |
| Arayüz & `README.md` | `index.html`, `hudController.js`, `audioController.js`, `howItWorksPanel.js`, `README.md` | — | sadeleştirildi | — |

`Aklında kalsın` ortalama uzunluğu: **6.7 kelime** (tüm adımlar ≤ 12).

## İşaretler

### Anlam değişti
- Yok. Tüm teknik sayılar, formüller ve sınır değerleri `derin` / `katman3` alanlarına taşınıp korundu.

### Temkin: emin değilim / genelde dili
- `pin_header_left` / `pin_header_right`, `voltage_regulator`, `usb_port`, `gpio2_led`, `passive_smd` ve tüm temsili cihazlarda kesin olmayan değerler için "genelde" / "temsili" dili korundu.
- Temsili cihaz kartları (`rc-car`, `rc-remote`, `robot`, `car-remote`) ürün bazlı değer uydurmadan genel çalışma prensibini anlatır.

## 1. Ders Adımları (133)

| Ders | Adım ID | Önce | Sonra | Aklında kalsın | Not |
| --- | --- | ---: | ---: | ---: | --- |
| `ders-0` | `d0-s-1` | 69 | 26 | 7 | — |
| `ders-0` | `d0-e-1` | 55 | 21 | 7 | — |
| `ders-0` | `d0-e-2` | 61 | 22 | 8 | — |
| `ders-0` | `d0-o-usb` | 48 | 22 | 6 | — |
| `ders-0` | `d0-o-pwr` | 40 | 21 | 6 | — |
| `ders-0` | `d0-o-gpio2` | 35 | 21 | 6 | — |
| `ders-0` | `d0-o-passive` | 41 | 19 | 7 | temkin: emin değilim / genelde dili |
| `ders-0` | `d0-o-pin` | 35 | 22 | 6 | — |
| `ders-0` | `d0-k-1` | 29 | 13 | 4 | — |
| `ders-1` | `d1-s-1` | 60 | 22 | 6 | — |
| `ders-1` | `d1-e-1` | 52 | 19 | 7 | — |
| `ders-1` | `d1-e-2` | 54 | 22 | 7 | — |
| `ders-1` | `d1-o-module` | 39 | 18 | 7 | — |
| `ders-1` | `d1-o-shield` | 35 | 20 | 6 | — |
| `ders-1` | `d1-o-soc` | 36 | 17 | 7 | — |
| `ders-1` | `d1-o-flash` | 37 | 17 | 6 | temkin: emin değilim / genelde dili |
| `ders-1` | `d1-o-crystal` | 36 | 20 | 6 | — |
| `ders-1` | `d1-k-1` | 26 | 13 | 6 | — |
| `ders-2` | `d2-s-1` | 50 | 23 | 5 | — |
| `ders-2` | `d2-e-1` | 52 | 24 | 7 | — |
| `ders-2` | `d2-e-2` | 48 | 21 | 6 | — |
| `ders-2` | `d2-o-reg` | 42 | 20 | 6 | — |
| `ders-2` | `d2-o-uart` | 35 | 20 | 5 | — |
| `ders-2` | `d2-o-buttons` | 34 | 19 | 7 | — |
| `ders-2` | `d2-o-antenna` | 34 | 19 | 7 | — |
| `ders-2` | `d2-k-1` | 21 | 10 | 6 | — |
| `ders-3` | `d3-s-1` | 55 | 24 | 7 | — |
| `ders-3` | `d3-e-1` | 45 | 19 | 8 | — |
| `ders-3` | `d3-o-power` | 35 | 17 | 5 | — |
| `ders-3` | `d3-o-data` | 31 | 19 | 6 | — |
| `ders-3` | `d3-o-reassemble` | 38 | 21 | 7 | — |
| `ders-3` | `d3-k-1` | 24 | 12 | 7 | — |
| `el-1` | `el1-s-1` | 77 | 26 | 7 | temkin: emin değilim / genelde dili |
| `el-1` | `el1-s-2` | 62 | 28 | 5 | — |
| `el-1` | `el1-s-3` | 76 | 25 | 7 | — |
| `el-1` | `el1-e-1` | 27 | 23 | 7 | — |
| `el-1` | `el1-e-2` | 38 | 22 | 6 | — |
| `el-1` | `el1-e-3` | 38 | 21 | 6 | — |
| `el-1` | `el1-o-1` | 32 | 19 | 6 | temkin: emin değilim / genelde dili |
| `el-1` | `el1-k-1` | 21 | 13 | 7 | — |
| `el-1` | `el1-k-2` | 24 | 15 | 6 | — |
| `el-2` | `el2-s-1` | 55 | 25 | 7 | temkin: emin değilim / genelde dili |
| `el-2` | `el2-s-2` | 61 | 24 | 7 | temkin: emin değilim / genelde dili |
| `el-2` | `el2-s-3` | 59 | 23 | 8 | — |
| `el-2` | `el2-e-1` | 47 | 22 | 7 | — |
| `el-2` | `el2-e-2` | 41 | 21 | 7 | — |
| `el-2` | `el2-e-3` | 65 | 20 | 8 | temkin: emin değilim / genelde dili |
| `el-2` | `el2-o-1` | 42 | 21 | 5 | temkin: emin değilim / genelde dili |
| `el-2` | `el2-k-1` | 25 | 13 | 5 | — |
| `el-2` | `el2-k-2` | 31 | 16 | 7 | — |
| `el-3` | `el3-s-1` | 89 | 24 | 7 | temkin: emin değilim / genelde dili |
| `el-3` | `el3-s-2` | 80 | 24 | 7 | temkin: emin değilim / genelde dili |
| `el-3` | `el3-s-3` | 55 | 24 | 8 | temkin: emin değilim / genelde dili |
| `el-3` | `el3-e-1` | 33 | 19 | 7 | — |
| `el-3` | `el3-e-2` | 36 | 21 | 7 | — |
| `el-3` | `el3-b-1` | 48 | 20 | 7 | temkin: emin değilim / genelde dili |
| `el-3` | `el3-k-1` | 22 | 14 | 8 | — |
| `el-3` | `el3-k-2` | 30 | 16 | 6 | — |
| `el-4` | `el4-s-1` | 59 | 24 | 6 | temkin: emin değilim / genelde dili |
| `el-4` | `el4-s-2` | 52 | 26 | 6 | temkin: emin değilim / genelde dili |
| `el-4` | `el4-s-3` | 59 | 23 | 6 | — |
| `el-4` | `el4-s-4` | 54 | 22 | 7 | temkin: emin değilim / genelde dili |
| `el-4` | `el4-e-1` | 41 | 21 | 7 | temkin: emin değilim / genelde dili |
| `el-4` | `el4-e-2` | 34 | 18 | 8 | — |
| `el-4` | `el4-e-3` | 29 | 19 | 7 | — |
| `el-4` | `el4-o-1` | 34 | 18 | 6 | temkin: emin değilim / genelde dili |
| `el-4` | `el4-k-1` | 23 | 14 | 6 | — |
| `el-4` | `el4-k-2` | 24 | 15 | 7 | — |
| `el-5` | `el5-s-1` | 48 | 25 | 7 | — |
| `el-5` | `el5-s-2` | 62 | 22 | 6 | temkin: emin değilim / genelde dili |
| `el-5` | `el5-s-3` | 60 | 21 | 7 | temkin: emin değilim / genelde dili |
| `el-5` | `el5-s-4` | 67 | 20 | 7 | temkin: emin değilim / genelde dili |
| `el-5` | `el5-e-1` | 30 | 20 | 6 | — |
| `el-5` | `el5-e-2` | 28 | 21 | 6 | — |
| `el-5` | `el5-e-3` | 39 | 19 | 8 | — |
| `el-5` | `el5-e-4` | 34 | 22 | 6 | — |
| `el-5` | `el5-b-1` | 40 | 19 | 6 | — |
| `el-5` | `el5-k-1` | 27 | 15 | 5 | — |
| `el-6` | `el6-s-1` | 59 | 25 | 7 | — |
| `el-6` | `el6-s-2` | 44 | 23 | 6 | — |
| `el-6` | `el6-s-3` | 54 | 24 | 6 | temkin: emin değilim / genelde dili |
| `el-6` | `el6-e-1` | 37 | 22 | 6 | — |
| `el-6` | `el6-e-2` | 46 | 24 | 8 | — |
| `el-6` | `el6-e-3` | 37 | 21 | 6 | — |
| `el-6` | `el6-e-4` | 29 | 20 | 6 | — |
| `el-6` | `el6-b-1` | 37 | 22 | 6 | — |
| `el-6` | `el6-k-1` | 18 | 13 | 6 | — |
| `el-6` | `el6-k-2` | 18 | 15 | 7 | — |
| `e1` | `e1-s-1` | 48 | 28 | 7 | — |
| `e1` | `e1-s-2` | 54 | 28 | 8 | — |
| `e1` | `e1-s-3` | 48 | 26 | 8 | temkin: emin değilim / genelde dili |
| `e1` | `e1-e-1` | 43 | 30 | 9 | — |
| `e1` | `e1-e-2` | 51 | 29 | 8 | — |
| `e1` | `e1-e-3` | 51 | 28 | 8 | — |
| `e1` | `e1-k-1` | 19 | 14 | 6 | — |
| `e1` | `e1-k-2` | 33 | 18 | 7 | — |
| `e1` | `e1-k-3` | 33 | 24 | 7 | — |
| `e2` | `e2-s-1` | 37 | 25 | 7 | — |
| `e2` | `e2-s-2` | 39 | 28 | 9 | — |
| `e2` | `e2-e-1` | 43 | 28 | 8 | — |
| `e2` | `e2-e-2` | 45 | 27 | 8 | — |
| `e2` | `e2-e-3` | 42 | 27 | 7 | — |
| `e2` | `e2-o-1` | 40 | 22 | 6 | temkin: emin değilim / genelde dili |
| `e2` | `e2-k-1` | 19 | 16 | 6 | — |
| `e2` | `e2-k-2` | 27 | 15 | 7 | — |
| `e2` | `e2-k-3` | 25 | 18 | 7 | — |
| `e3` | `e3-s-1` | 46 | 26 | 8 | — |
| `e3` | `e3-s-2` | 34 | 25 | 6 | — |
| `e3` | `e3-s-3` | 41 | 26 | 6 | — |
| `e3` | `e3-e-1` | 43 | 23 | 7 | — |
| `e3` | `e3-e-2` | 44 | 27 | 7 | — |
| `e3` | `e3-e-3` | 50 | 30 | 8 | — |
| `e3` | `e3-k-1` | 24 | 16 | 6 | — |
| `e3` | `e3-k-2` | 24 | 16 | 7 | — |
| `e3` | `e3-k-3` | 27 | 17 | 7 | — |
| `e4` | `e4-s-1` | 61 | 27 | 6 | — |
| `e4` | `e4-s-2` | 62 | 27 | 6 | — |
| `e4` | `e4-s-3` | 68 | 26 | 6 | — |
| `e4` | `e4-e-1` | 42 | 28 | 7 | temkin: emin değilim / genelde dili |
| `e4` | `e4-e-2` | 47 | 27 | 7 | — |
| `e4` | `e4-o-1` | 32 | 23 | 7 | temkin: emin değilim / genelde dili |
| `e4` | `e4-k-1` | 18 | 12 | 6 | — |
| `e4` | `e4-k-2` | 25 | 14 | 7 | — |
| `e4` | `e4-k-3` | 31 | 20 | 7 | — |
| `e5` | `e5-s-1` | 75 | 23 | 7 | — |
| `e5` | `e5-s-2` | 73 | 23 | 6 | — |
| `e5` | `e5-s-3` | 66 | 26 | 6 | — |
| `e5` | `e5-e-1` | 49 | 25 | 8 | temkin: emin değilim / genelde dili |
| `e5` | `e5-e-2` | 44 | 23 | 7 | temkin: emin değilim / genelde dili |
| `e5` | `e5-e-3` | 108 | 26 | 7 | temkin: emin değilim / genelde dili |
| `e5` | `e5-k-1` | 23 | 13 | 6 | — |
| `e5` | `e5-k-2` | 21 | 15 | 7 | — |
| `e5` | `e5-k-3` | 26 | 15 | 6 | — |

## 2. Terim Sözlüğü (74)

| ID | Terim | Önce (`kisa`) | Sonra (`kisa`) |
| --- | --- | ---: | ---: |
| `elektron` | elektron | 13 | 6 |
| `iletken` | iletken | 10 | 4 |
| `yalitkan` | yalıtkan | 10 | 4 |
| `gerilim` | gerilim | 12 | 5 |
| `akim` | akım | 16 | 5 |
| `direnc` | direnç | 12 | 4 |
| `devre` | kapalı devre | 13 | 7 |
| `led` | LED | 15 | 8 |
| `toprak` | toprak (GND) | 10 | 6 |
| `islemci` | işlemci | 10 | 6 |
| `bellek` | RAM (geçici bellek) | 13 | 6 |
| `kalici_bellek` | kalıcı bellek (flash) | 11 | 6 |
| `mikrodenetleyici` | mikrodenetleyici | 15 | 7 |
| `saat_sinyali` | saat sinyali | 11 | 7 |
| `frekans` | frekans | 15 | 7 |
| `bit` | bit | 15 | 6 |
| `gpio` | GPIO | 16 | 9 |
| `regulator` | voltaj regülatörü | 13 | 8 |
| `guc_kaybi` | ısı kaybı | 12 | 6 |
| `uart` | UART | 19 | 8 |
| `baud` | baud hızı | 13 | 6 |
| `tasiyici` | taşıyıcı dalga | 12 | 6 |
| `modulasyon` | modülasyon | 16 | 6 |
| `anten` | anten | 14 | 6 |
| `kalkan` | EMI kalkanı | 13 | 6 |
| `diyot` | koruma diyotu | 14 | 7 |
| `dekuplaj` | dekuplaj kapasitörü | 13 | 8 |
| `bootloader` | yükleme modu (bootloader) | 12 | 7 |
| `yuk` | elektrik yükü | 12 | 6 |
| `guc` | elektriksel güç | 15 | 6 |
| `enerji` | elektriksel enerji | 14 | 9 |
| `dc` | doğru akım (DC) | 14 | 6 |
| `ac` | alternatif akım (AC) | 12 | 7 |
| `kisa_devre` | kısa devre | 14 | 7 |
| `sigorta` | sigorta | 13 | 6 |
| `multimetre` | multimetre | 13 | 8 |
| `ozdirenc` | özdirenç | 13 | 7 |
| `kcl` | KCL (akım kanunu) | 14 | 7 |
| `kvl` | KVL (gerilim kanunu) | 14 | 7 |
| `gerilim_bolucu` | gerilim bölücü | 14 | 8 |
| `ic_direnc` | iç direnç | 15 | 7 |
| `kapasitor` | kapasitör (kondansatör) | 15 | 8 |
| `bobin` | bobin (indüktör) | 14 | 7 |
| `zaman_sabiti` | zaman sabiti (τ) | 16 | 6 |
| `flyback` | flyback (geri dönüş) diyotu | 13 | 7 |
| `rms` | RMS (etkin değer) | 16 | 7 |
| `faz` | faz farkı | 11 | 7 |
| `reaktans` | reaktans | 14 | 7 |
| `empedans` | empedans | 15 | 6 |
| `suzgec` | alçak geçiren süzgeç | 9 | 7 |
| `topraklama` | koruma topraklaması | 12 | 8 |
| `tolerans` | tolerans | 13 | 7 |
| `potansiyometre` | potansiyometre | 10 | 8 |
| `ferrit` | ferrit boncuk | 10 | 8 |
| `ileri_gerilim` | ileri gerilim (Vf) | 11 | 8 |
| `zener` | Zener diyot | 15 | 8 |
| `bjt` | BJT transistör | 14 | 9 |
| `mosfet` | MOSFET | 14 | 7 |
| `logic_level` | logic-level eşik | 17 | 8 |
| `buck` | buck dönüştürücü | 17 | 7 |
| `adc` | ADC | 10 | 7 |
| `kuantalama` | kuantalama | 12 | 7 |
| `ntc` | NTC termistör | 8 | 5 |
| `ldr` | LDR (foto direnç) | 9 | 6 |
| `ultrasonik` | ultrasonik sensör | 12 | 7 |
| `pir` | PIR sensör | 11 | 7 |
| `imu` | IMU (ivmeölçer/jiroskop) | 13 | 7 |
| `hall` | Hall etkisi sensörü | 10 | 6 |
| `kalibrasyon` | kalibrasyon | 11 | 7 |
| `geri_emf` | geri EMF | 13 | 6 |
| `pwm` | PWM | 15 | 7 |
| `h_koprusu` | H-köprüsü | 16 | 8 |
| `servo` | servo motor | 18 | 7 |
| `step_motor` | step (adım) motor | 12 | 8 |

## 3. Cihaz Parça Kartları (87)

| Cihaz | Parça ID | Önce | K1 | K2 | K3 | Düşün | Not |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| `esp32` | `esp32_devkit` | 20 | 10 | 16 | 20 | 8 | — |
| `esp32` | `pcb_board` | 18 | 9 | 15 | 18 | 7 | — |
| `esp32` | `main_module` | 17 | 10 | 14 | 17 | 9 | — |
| `esp32` | `shield_can` | 16 | 7 | 13 | 16 | 7 | — |
| `esp32` | `esp32_soc` | 18 | 9 | 13 | 18 | 7 | — |
| `esp32` | `flash_chip` | 19 | 8 | 11 | 19 | 5 | temkin: genelde / temsili |
| `esp32` | `crystal_40mhz` | 18 | 8 | 16 | 18 | 7 | — |
| `esp32` | `pcb_antenna` | 18 | 9 | 16 | 18 | 8 | — |
| `esp32` | `usb_uart` | 18 | 9 | 14 | 18 | 7 | — |
| `esp32` | `voltage_regulator` | 19 | 11 | 14 | 19 | 8 | — |
| `esp32` | `usb_port` | 16 | 9 | 15 | 16 | 8 | temkin: genelde / temsili |
| `esp32` | `usb_shell` | 15 | 9 | 16 | 15 | 7 | — |
| `esp32` | `usb_tongue` | 19 | 10 | 15 | 19 | 10 | — |
| `esp32` | `boot_button` | 16 | 9 | 14 | 16 | 9 | — |
| `esp32` | `en_button` | 13 | 5 | 13 | 13 | 7 | — |
| `esp32` | `status_led` | 16 | 9 | 14 | 16 | 6 | — |
| `esp32` | `pwr_led` | 16 | 7 | 14 | 16 | 8 | — |
| `esp32` | `gpio2_led` | 20 | 6 | 14 | 20 | 8 | temkin: genelde / temsili |
| `esp32` | `passive_smd` | 21 | 9 | 14 | 21 | 7 | temkin: genelde / temsili |
| `esp32` | `pin_header_left` | 24 | 10 | 14 | 24 | 8 | temkin: genelde / temsili |
| `esp32` | `pin_header_right` | 27 | 9 | 15 | 27 | 8 | temkin: genelde / temsili |
| `rc-car` | `rc_car` | 22 | 9 | 16 | 22 | 8 | temkin: genelde / temsili |
| `rc-car` | `rc_body_shell` | 16 | 10 | 9 | 16 | 10 | temkin: genelde / temsili |
| `rc-car` | `rc_chassis` | 15 | 9 | 13 | 15 | 8 | — |
| `rc-car` | `rc_wheel_fl` | 19 | 7 | 14 | 19 | 7 | temkin: genelde / temsili |
| `rc-car` | `rc_wheel_fr` | 15 | 7 | 10 | 15 | 7 | — |
| `rc-car` | `rc_wheel_rl` | 17 | 5 | 12 | 17 | 8 | — |
| `rc-car` | `rc_wheel_rr` | 16 | 5 | 13 | 16 | 7 | — |
| `rc-car` | `rc_drive_left` | 17 | 8 | 15 | 17 | 8 | — |
| `rc-car` | `rc_motor_l` | 15 | 6 | 14 | 15 | 7 | temkin: genelde / temsili |
| `rc-car` | `rc_gearbox_l` | 16 | 8 | 12 | 16 | 10 | temkin: genelde / temsili |
| `rc-car` | `rc_drive_right` | 17 | 8 | 14 | 17 | 9 | — |
| `rc-car` | `rc_motor_r` | 16 | 7 | 12 | 16 | 10 | temkin: genelde / temsili |
| `rc-car` | `rc_gearbox_r` | 16 | 9 | 13 | 16 | 9 | temkin: genelde / temsili |
| `rc-car` | `rc_control_board` | 16 | 7 | 14 | 16 | 8 | — |
| `rc-car` | `rc_pcb` | 14 | 8 | 16 | 14 | 9 | temkin: genelde / temsili |
| `rc-car` | `rc_receiver_ic` | 12 | 8 | 10 | 12 | 8 | temkin: genelde / temsili |
| `rc-car` | `rc_mcu_ic` | 16 | 9 | 12 | 16 | 8 | — |
| `rc-car` | `rc_hbridge_ic` | 19 | 9 | 15 | 19 | 7 | — |
| `rc-car` | `rc_battery_pack` | 17 | 8 | 11 | 17 | 8 | temkin: genelde / temsili |
| `rc-car` | `rc_power_switch` | 10 | 7 | 9 | 10 | 7 | — |
| `rc-car` | `rc_antenna` | 12 | 7 | 13 | 12 | 7 | temkin: genelde / temsili |
| `rc-car` | `rc_wire_harness` | 17 | 8 | 14 | 17 | 9 | temkin: genelde / temsili |
| `rc-car` | `rc_front_lights` | 14 | 7 | 14 | 14 | 7 | — |
| `rc-remote` | `rc_remote` | 16 | 8 | 16 | 16 | 8 | temkin: genelde / temsili |
| `rc-remote` | `rem_top_shell` | 14 | 6 | 12 | 14 | 7 | temkin: genelde / temsili |
| `rc-remote` | `rem_bottom_shell` | 10 | 8 | 11 | 10 | 7 | — |
| `rc-remote` | `rem_joy_left` | 20 | 9 | 14 | 20 | 9 | temkin: genelde / temsili |
| `rc-remote` | `rem_joy_l_gimbal` | 9 | 7 | 11 | 9 | 9 | — |
| `rc-remote` | `rem_joy_l_potx` | 8 | 9 | 12 | 8 | 7 | — |
| `rc-remote` | `rem_joy_l_poty` | 7 | 9 | 14 | 7 | 7 | — |
| `rc-remote` | `rem_joy_l_spring` | 9 | 6 | 13 | 9 | 8 | — |
| `rc-remote` | `rem_joy_l_stick` | 8 | 7 | 10 | 8 | 8 | — |
| `rc-remote` | `rem_joy_right` | 17 | 9 | 14 | 17 | 8 | temkin: genelde / temsili |
| `rc-remote` | `rem_joy_r_gimbal` | 8 | 8 | 11 | 8 | 6 | — |
| `rc-remote` | `rem_joy_r_potx` | 7 | 8 | 12 | 7 | 8 | — |
| `rc-remote` | `rem_joy_r_poty` | 7 | 8 | 13 | 7 | 6 | — |
| `rc-remote` | `rem_joy_r_spring` | 8 | 7 | 10 | 8 | 6 | — |
| `rc-remote` | `rem_joy_r_stick` | 7 | 8 | 10 | 7 | 8 | — |
| `rc-remote` | `rem_pcb` | 12 | 8 | 13 | 12 | 6 | — |
| `rc-remote` | `rem_mcu_ic` | 13 | 8 | 12 | 13 | 8 | — |
| `rc-remote` | `rem_tx_module` | 13 | 7 | 12 | 13 | 8 | temkin: genelde / temsili |
| `rc-remote` | `rem_antenna` | 10 | 6 | 9 | 10 | 7 | — |
| `rc-remote` | `rem_buttons` | 12 | 9 | 14 | 12 | 8 | — |
| `rc-remote` | `rem_power_switch` | 7 | 7 | 9 | 7 | 7 | — |
| `rc-remote` | `rem_status_led` | 9 | 8 | 10 | 9 | 7 | — |
| `rc-remote` | `rem_battery_pack` | 10 | 7 | 12 | 10 | 9 | temkin: genelde / temsili |
| `robot` | `robot_kit` | 16 | 9 | 16 | 16 | 7 | — |
| `robot` | `rob_chassis` | 12 | 9 | 11 | 12 | 9 | — |
| `robot` | `rob_top_deck` | 12 | 9 | 10 | 12 | 6 | — |
| `robot` | `rob_standoffs` | 10 | 9 | 12 | 10 | 9 | — |
| `robot` | `rob_wheel_l` | 11 | 6 | 13 | 11 | 5 | — |
| `robot` | `rob_wheel_r` | 15 | 6 | 12 | 15 | 8 | — |
| `robot` | `rob_caster` | 9 | 8 | 12 | 9 | 9 | — |
| `robot` | `rob_motor_l` | 13 | 8 | 12 | 13 | 8 | temkin: genelde / temsili |
| `robot` | `rob_motor_r` | 10 | 8 | 12 | 10 | 7 | temkin: genelde / temsili |
| `robot` | `rob_brain` | 14 | 7 | 12 | 14 | 9 | — |
| `robot` | `rob_driver` | 14 | 8 | 10 | 14 | 8 | — |
| `robot` | `rob_ultrasonic` | 17 | 8 | 14 | 17 | 9 | temkin: genelde / temsili |
| `robot` | `rob_sensor_bracket` | 13 | 8 | 13 | 13 | 8 | — |
| `robot` | `rob_battery_pack` | 13 | 9 | 12 | 13 | 7 | temkin: genelde / temsili |
| `robot` | `rob_power_switch` | 9 | 7 | 12 | 9 | 7 | — |
| `robot` | `rob_status_led` | 11 | 9 | 11 | 11 | 7 | — |
| `robot` | `rob_wire_harness` | 11 | 8 | 13 | 11 | 7 | — |
| `car-remote` | `car_remote_pair` | 17 | 8 | 12 | 17 | 7 | temkin: genelde / temsili |
| `car-remote` | `pair_remote` | 13 | 8 | 10 | 13 | 7 | — |
| `car-remote` | `pair_car` | 11 | 8 | 11 | 11 | 8 | — |

## 4. Sinyal Yolu Adımları (25)

| Cihaz | Adım | Önce | Sonra |
| --- | --- | ---: | ---: |
| `esp32` | `esp32-power-led#1` | 9 | 8 |
| `esp32` | `esp32-power-led#2` | 10 | 8 |
| `esp32` | `esp32-power-led#3` | 10 | 8 |
| `rc-car` | `rc-car-drive#1` | 8 | 6 |
| `rc-car` | `rc-car-drive#2` | 6 | 5 |
| `rc-car` | `rc-car-drive#3` | 12 | 7 |
| `rc-car` | `rc-car-drive#4` | 9 | 7 |
| `rc-car` | `rc-car-drive#5` | 10 | 7 |
| `rc-car` | `rc-car-drive#6` | 9 | 7 |
| `rc-remote` | `rc-remote-tx#1` | 8 | 6 |
| `rc-remote` | `rc-remote-tx#2` | 13 | 7 |
| `rc-remote` | `rc-remote-tx#3` | 11 | 6 |
| `robot` | `robot-obstacle-loop#1` | 12 | 7 |
| `robot` | `robot-obstacle-loop#2` | 10 | 6 |
| `robot` | `robot-obstacle-loop#3` | 11 | 6 |
| `robot` | `robot-obstacle-loop#4` | 9 | 6 |
| `robot` | `robot-obstacle-loop#5` | 10 | 5 |
| `car-remote` | `pair-full-radio#1` | 7 | 5 |
| `car-remote` | `pair-full-radio#2` | 10 | 7 |
| `car-remote` | `pair-full-radio#3` | 9 | 6 |
| `car-remote` | `pair-full-radio#4` | 9 | 5 |
| `car-remote` | `pair-full-radio#5` | 9 | 6 |
| `car-remote` | `pair-full-radio#6` | 11 | 6 |
| `car-remote` | `pair-full-radio#7` | 9 | 6 |
| `car-remote` | `pair-full-radio#8` | 8 | 5 |
