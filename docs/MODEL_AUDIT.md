# Aloft — Model Denetimi (`docs/MODEL_AUDIT.md`)

> **Kapsam:** Salt okunur denetim. Kodda, asset'lerde veya yapılandırmada hiçbir değişiklik yapılmadı; commit atılmadı.
> **Kanıt kaynakları:** `public/` altındaki `.glb` dosyalarının doğrudan ikili glTF 2.0 JSON ayrıştırması, `src/scene.js` içindeki prosedürel ESP32 modelinin Three.js ile çalıştırılarak ölçülen node/mesh/üçgen/bbox dökümü ve `src/data/parts.json`.

---

## 1. Özet Bulgu

1. **`public/` altında ESP32 DevKit'e ait herhangi bir `.glb` / `.gltf` dosyası YOKTUR.**
2. `public/` altındaki tek `.glb` dosyaları, WebXR kontrolcü yer tutucusu olarak kullanılan **3 küçük dosyadır**:
   - `public/vendor/webxr-input-profiles/generic-trigger/left.glb` (`1008` bayt)
   - `public/vendor/webxr-input-profiles/generic-trigger/none.glb` (`992` bayt)
   - `public/vendor/webxr-input-profiles/generic-trigger/right.glb` (`1008` bayt)
3. Uygulamada görüntülenen ESP32 DevKit V1 modeli, `src/main.js` içinden `loadESP32Model(partsData)` (`glbUrl = null`) çağrılarak **`src/scene.js` (`buildPlaceholderESP32`) tarafından tamamen prosedürel Three.js geometrisiyle** üretilir.

---

## 2. `public/` Altındaki `.glb` Dosyalarının İncelemesi

Hiçbir kaynak tahmini yapılmamıştır; aşağıdakiler doğrudan `.glb` ikili başlık ve JSON bloklarından okunan meta verilerdir:

| Dosya | Boyut | Magic / Sürüm | `asset.version` | `asset.generator` | `extras` | `extensionsUsed` | Node Ağacı | Mesh / Üçgen / Vertex | Materyal | BBox (`min` → `max`) | Konum (`translation`) | Doku |
| --- | ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `public/vendor/webxr-input-profiles/generic-trigger/left.glb` | 1008 B | `glTF` / v2 | `2.0` | `Aloft local WebXR profile generator` | `null` | `[]` | `scene 0` → `node 0: controller_body` (`mesh 0`, çocuk yok) | `controller_mesh` · **12** üçgen · **8** vertex | `controller_matte` (`baseColorFactor: [0.16, 0.17, 0.19, 1]`, `metallic: 0.15`, `roughness: 0.62`) | `[-0.021, -0.018, -0.115]` → `[0.013, 0.018, 0.01]` | `[0, 0, 0]` | Yok (`0`) |
| `public/vendor/webxr-input-profiles/generic-trigger/none.glb` | 992 B | `glTF` / v2 | `2.0` | `Aloft local WebXR profile generator` | `null` | `[]` | `scene 0` → `node 0: controller_body` (`mesh 0`, çocuk yok) | `controller_mesh` · **12** üçgen · **8** vertex | `controller_matte` (`baseColorFactor: [0.16, 0.17, 0.19, 1]`, `metallic: 0.15`, `roughness: 0.62`) | `[-0.017, -0.018, -0.115]` → `[0.017, 0.018, 0.01]` | `[0, 0, 0]` | Yok (`0`) |
| `public/vendor/webxr-input-profiles/generic-trigger/right.glb` | 1008 B | `glTF` / v2 | `2.0` | `Aloft local WebXR profile generator` | `null` | `[]` | `scene 0` → `node 0: controller_body` (`mesh 0`, çocuk yok) | `controller_mesh` · **12** üçgen · **8** vertex | `controller_matte` (`baseColorFactor: [0.16, 0.17, 0.19, 1]`, `metallic: 0.15`, `roughness: 0.62`) | `[-0.013, -0.018, -0.115]` → `[0.021, 0.018, 0.01]` | `[0, 0, 0]` | Yok (`0`) |

> **Meta veri özeti:** Üç dosyanın tamamında `rotation: [0, 0, 0, 1]`, `scale: [1, 1, 1]`, `extras: null`, `images/textures: []` olarak kayıtlıdır; harici kaynak veya lisans alanı içermezler.

---

## 3. Aktif ESP32 DevKit Modeli Envanteri (`src/scene.js` Prosedürel)

`buildPlaceholderESP32(partsData)` çıktısının doğrudan ölçülen envanteri:

- **Kayıtlı `partNodes` sayısı:** **21**
- **Toplam mesh sayısı:** **100**
- **Toplam üçgen sayısı:** **15.004**
- **Prosedürel `CanvasTexture` dokuları (3 adet):**
  - `pcbSilkscreen`: `1024 × 2048` px (mat siyah soldermask, izler, GPIO etiketleri, `ESP32 DEVKIT V1`)
  - `brushedRoughness`: `512 × 512` px (fırçalanmış metal pürüzlülük)
  - `shieldStamp`: `512 × 512` px (`ESP-WROOM-32`, Wi-Fi ikonu, `FCC ID` baskısı)
- **Harici dosya boyutu:** `0` B (model doğrudan JS kodu içinde oluşturulur).

| `id` (Node) | Ebeveyn | Yerel Konum `[x, y, z]` | Kendi Mesh | Kendi Üçgen | Dünya BBox Merkezi `[x, y, z]` | Dünya BBox Boyutu `[w, h, d]` | Materyaller |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
| `esp32_devkit` | — | `[0, 0, 0]` | 0 | 0 | `[0, -0.029, 0.025]` | `[2.8, 1.023, 5.55]` | — |
| `pcb_board` | `esp32_devkit` | `[0, 0, 0]` | 10 | 1614 | `[0, 0, 0]` | `[2.8, 0.172, 5.5]` | `MeshPhysical(#16191d)`, `MeshStandard(#ffffff)`, `MeshStandard(#e2ba52)`, `MeshStandard(#dedad2)` |
| `main_module` | `esp32_devkit` | `[0, 0.08, -1.35]` | 1 | 300 | `[0, 0.282, -1.35]` | `[1.8, 0.403, 2.55]` | `MeshStandard(#1e242a)` |
| `pcb_antenna` | `main_module` | `[0, 0.085, -0.96]` | 10 | 1272 | `[0, 0.171, -2.31]` | `[1.8, 0.041, 0.62]` | `MeshStandard(#1b2026)`, `MeshStandard(#e2ba52)` |
| `esp32_soc` | `main_module` | `[0, 0.12, 0.28]` | 2 | 312 | `[0, 0.204, -1.07]` | `[0.56, 0.088, 0.56]` | `MeshPhysical(#17191d)`, `MeshStandard(#383d46)` |
| `flash_chip` | `main_module` | `[-0.46, 0.12, -0.22]` | 3 | 516 | `[-0.46, 0.2, -1.57]` | `[0.4, 0.09, 0.42]` | `MeshPhysical(#17191d)`, `MeshStandard(#d8dce1)` |
| `crystal_40mhz` | `main_module` | `[0.48, 0.12, -0.2]` | 1 | 300 | `[0.48, 0.2, -1.55]` | `[0.28, 0.08, 0.22]` | `MeshPhysical(#cfd4da)` |
| `shield_can` | `main_module` | `[0, 0.08, 0.28]` | 6 | 1502 | `[0, 0.321, -1.07]` | `[1.64, 0.323, 1.78]` | `MeshPhysical(#c8cdd4)`, `MeshStandard(#ffffff)` |
| `usb_uart` | `esp32_devkit` | `[0, 0.125, 1.08]` | 2 | 408 | `[0, 0.125, 1.08]` | `[0.56, 0.09, 0.56]` | `MeshStandard(#d8dce1)`, `MeshPhysical(#17191d)` |
| `voltage_regulator` | `esp32_devkit` | `[-0.68, 0.145, 1.82]` | 5 | 924 | `[-0.68, 0.145, 1.805]` | `[0.52, 0.13, 0.59]` | `MeshPhysical(#17191d)`, `MeshStandard(#cfd4da)`, `MeshStandard(#d8dce1)` |
| `usb_port` | `esp32_devkit` | `[0, 0.22, 2.52]` | 0 | 0 | `[0, 0.22, 2.52]` | `[0.76, 0.28, 0.56]` | — |
| `usb_shell` | `usb_port` | `[0, 0, 0]` | 5 | 1500 | `[0, 0.22, 2.52]` | `[0.76, 0.28, 0.56]` | `MeshPhysical(#cfd4da)` |
| `usb_tongue` | `usb_port` | `[0, 0, 0]` | 6 | 840 | `[0, 0.226, 2.53]` | `[0.46, 0.067, 0.42]` | `MeshPhysical(#181b1f)`, `MeshStandard(#e2ba52)` |
| `boot_button` | `esp32_devkit` | `[0.68, 0.135, 2.36]` | 2 | 412 | `[0.68, 0.165, 2.36]` | `[0.32, 0.15, 0.24]` | `MeshPhysical(#e6e5df)`, `MeshPhysical(#181b1f)` |
| `en_button` | `esp32_devkit` | `[-0.68, 0.135, 2.36]` | 2 | 412 | `[-0.68, 0.165, 2.36]` | `[0.32, 0.15, 0.24]` | `MeshPhysical(#e6e5df)`, `MeshPhysical(#181b1f)` |
| `status_led` | `esp32_devkit` | `[0.58, 0.115, 1.52]` | 0 | 0 | `[0.58, 0.13, 1.52]` | `[0.38, 0.08, 0.1]` | — |
| `pwr_led` | `status_led` | `[-0.11, 0, 0]` | 2 | 600 | `[0.47, 0.13, 1.52]` | `[0.16, 0.08, 0.1]` | `MeshStandard(#f4f3ee)`, `MeshPhysical(#ff3b47)` |
| `gpio2_led` | `status_led` | `[0.11, 0, 0]` | 2 | 600 | `[0.69, 0.13, 1.52]` | `[0.16, 0.08, 0.1]` | `MeshStandard(#f4f3ee)`, `MeshPhysical(#3b82f6)` |
| `passive_smd` | `esp32_devkit` | `[0, 0.105, 1.56]` | 9 | 972 | `[-0.002, 0.111, 1.655]` | `[1.475, 0.06, 1.16]` | `MeshStandard(#17191d)`, `MeshStandard(#b88b5a)`, `MeshStandard(#2b313a)`, `MeshStandard(#1d2024)` |
| `pin_header_left` | `esp32_devkit` | `[-1.18, -0.02, 0.25]` | 16 | 1260 | `[-1.18, -0.21, 0.25]` | `[0.24, 0.66, 3.82]` | `MeshPhysical(#181b1f)`, `MeshStandard(#e2ba52)` |
| `pin_header_right` | `esp32_devkit` | `[1.18, -0.02, 0.25]` | 16 | 1260 | `[1.18, -0.21, 0.25]` | `[0.24, 0.66, 3.82]` | `MeshPhysical(#181b1f)`, `MeshStandard(#e2ba52)` |

> **Not:** `pcb_board`, `pcb_antenna`, `shield_can`, `usb_shell`, `usb_tongue`, `boot_button`, `en_button`, `pwr_led`, `gpio2_led`, `passive_smd`, `pin_header_*` düğümleri altındaki çocuk mesh'lerin çoğunun `.name` alanı boştur (yalnızca `pcb_substrate`, `pcb_silkscreen`, `module_substrate` isimlendirilmiştir).

---

## 4. Gerçek ESP32 DevKit V1 Bileşen Karşılaştırması

| Gerçek ESP32 DevKit Bileşeni | Durum (Aktif Model) | Açıklama / Node |
| --- | --- | --- |
| Taşıyıcı PCB (FR-4 + serigrafi + montaj delikleri) | **Birleşik** | `pcb_board` içinde substrate + serigrafi düzlemi + 4 köşe halka/deliği tek düğümde |
| ESP-WROOM-32 modül gövdesi | **Ayrı node** | `main_module` (altında sabit `module_substrate` + 5 alt parça node'u) |
| EMI koruma kapağı (Shield Can) | **Ayrı node** | `shield_can` (`main_module` çocuğu, 5 duvar + lazer baskı) |
| 2.4 GHz PCB meander anten | **Ayrı node** | `pcb_antenna` (`main_module` çocuğu, alt tabaka + 9 altın iz) |
| ESP32-D0WDQ6 SoC | **Ayrı node** | `esp32_soc` (`main_module` çocuğu) |
| SPI Flash bellek (4 MB) | **Ayrı node** | `flash_chip` (`main_module` çocuğu) |
| 40 MHz kristal osilatör | **Ayrı node** | `crystal_40mhz` (`main_module` çocuğu) |
| USB-UART köprü çipi (CP2102) | **Ayrı node** | `usb_uart` |
| 3.3V voltaj regülatörü (AMS1117) | **Ayrı node** | `voltage_regulator` |
| Micro-USB konnektörü | **Ayrı node (2 alt parça)** | `usb_port` → `usb_shell` + `usb_tongue` |
| EN (Reset) butonu | **Ayrı node** | `en_button` |
| BOOT butonu | **Ayrı node** | `boot_button` |
| Güç LED'i (PWR, kırmızı) ve Kullanıcı LED'i (GPIO2, mavi) | **Ayrı node (2 alt parça)** | `status_led` → `pwr_led` (kırmızı) + `gpio2_led` (mavi) |
| Sol pin başlığı (15 pin + plastik ray) | **Birleşik** | `pin_header_left` içinde 1 plastik ray + 15 ayrı altın pin mesh'i tek düğümde |
| Sağ pin başlığı (15 pin + plastik ray) | **Birleşik** | `pin_header_right` içinde 1 plastik ray + 15 ayrı altın pin mesh'i tek düğümde |
| Otomatik programlama NPN transistörleri (2× S8050/MMBT2222) | **Sembolik grup** | `passive_smd` içinde 2× SOT-23 kutu (temsili/sembolik) |
| Decoupling / filtre SMD kapasitörler | **Sembolik grup** | `passive_smd` içinde 3× kapasitör kutusu (temsili/sembolik) |
| Pull-up / akım sınırlama SMD dirençler | **Sembolik grup** | `passive_smd` içinde 3× direnç kutusu (temsili/sembolik) |
| 5V ters akım / Schottky koruma diyotu | **Sembolik grup** | `passive_smd` içinde 1× diyot kutusu (temsili/sembolik) |

---

## 5. `parts.json` ↔ Model Node Eşlemesi

- **`public/` altındaki `.glb` dosyaları ile:** **0 / 21** eşleşme (bu dosyalar yalnızca WebXR kontrolcü yer tutucusudur).
- **Aktif prosedürel model (`src/scene.js`) ile:** **21 / 21** tam 1:1 eşleşme:
  - Kök (1): `esp32_devkit`
  - Üst seviye (11): `pcb_board`, `main_module`, `usb_uart`, `voltage_regulator`, `usb_port`, `boot_button`, `en_button`, `status_led`, `passive_smd`, `pin_header_left`, `pin_header_right`
  - `main_module` içi (5): `shield_can`, `esp32_soc`, `flash_chip`, `crystal_40mhz`, `pcb_antenna`
  - `usb_port` içi (2): `usb_shell`, `usb_tongue`
  - `status_led` içi (2): `pwr_led`, `gpio2_led`
- **Ayrılamayan (tekil adreslenemeyen) alt öğeler:**
  1. `passive_smd` içindeki 2 transistör, 3 kapasitör, 3 direnç ve 1 Schottky diyotu (temsili/sembolik grup düğümü).
  2. `pin_header_left` / `pin_header_right` içindeki plastik ray ve tekil 15'er pin (tekil `id` yok).
  3. `pcb_board` içindeki FR-4 kart, serigrafi katmanı ve 4 köşe montaj halkası.
  4. `main_module` alt tabakası (`module_substrate` — `main_module` düğümüne doğrudan bağlı, `parts.json` içinde ayrı girişi yok).

---

## 6. Geliştirme Seçenekleri ve Maliyet Karşılaştırması

| Seçenek | Ne Yapılır | İş Büyüklüğü | FPS / Paket Etkisi | Lisans Riski | Artı / Eksi |
| --- | --- | --- | --- | --- | --- |
| **(1) Mevcut node'larla daha derin hiyerarşi** | `parts.json` ve `explode.js` içinde mevcut 21 düğümü mantıksal gruplara ayırma (`rf_group`, `power_group`, `io_group` vb.) | **Küçük** (~0.5–1 gün) | ~0 (yeni geometri yok) | Yok | + Hızlı, güvenli, risksiz<br>− Sembolik pasifler tekil adreslenmez |
| **(2) Birleşik mesh'leri ayırma** | Mevcut prosedürel modelde `pin_header_*` (ray/pinler) ve gerekirse `passive_smd` alt gruplarını ayrı `partNodes` yapma *(`status_led` → `pwr_led`/`gpio2_led` ayrımı tamamlandı; ileride harici `.glb` gelirse Blender/gltf-transform ile ayırma)* | **Orta** (~1–2 gün; harici `.glb` gelirse 2–4 gün) | Düşük (+5–15% draw call eğer pinler tekil olursa; ray+pin dizisi 2 grup kalırsa ~0) | Yok (prosedürel) | + Pin rayı ve pinler ayrı ayrı vurgulanabilir<br>− Tekil 30 pin için ayrı node açmak hover ve ses karmaşası yaratır |
| **(3) Eksik bileşenleri basit prosedürel geometriyle tamamlama ("sembolik" etiketli)** | NPN transistör çifti, SMD kapasitörler, dirençler ve Schottky diyotu `passive_smd` grup düğümü altında **"Temsili / sembolik"** olarak eklendi | **Tamamlandı** | Düşük (+9 basit mesh, `passive_smd` grubu) | Yok (tamamen kod içi) | + DevKit gerçekçiliği ve eğitim değeri arttı<br>− Gerçek şema/PCB footprint bire birliği iddia edilmez |

### Öneri
**Mevcut durum (`21/21` eşleme: `status_led` → `pwr_led` + `gpio2_led` ayrımı ve `passive_smd` sembolik grup düğümü tamamlandı):**
- `src/scene.js` prosedürel mimarisi temiz `21/21` eşlemeye ve sıfır üçüncü taraf `.glb` lisans riskine sahiptir.
- Tekil 30 pini ayırmak yerine `pin_header_left/right` içinde mevcut hali korumak (veya yalnızca `plastik_ray` + `pin_dizisi` ayrımı), Quest 3 FPS'i ve hover kararlılığı için en dengeli yaklaşımdır.
- Eklenen pasif bileşenler (`passive_smd`: 2 transistör, 3 kapasitör, 3 direnç, 1 Schottky diyotu) **grup düğümü** olarak kalmalı ve arayüzde **"temsili / sembolik"** etiketini korumalıdır.

---

## 7. Katmanlı Patlatma İçin Model Kısıtları

Hedeflenen sıra: **1) Kapak (`shield_can`) → 2) Modül içi (`soc`, `flash`, `crystal`, `antenna`) → 3) Fonksiyon grupları (Güç / USB-Haberleşme / Kontrol-G/Ç)**.

Mevcut model ve mimariden gelen somut kısıtlar:

1. **Tek aşamalı `ExplodeController`:** Her seviye şu an yalnızca tek bir `EXPLODED` durumuna sahiptir; aynı seviye içinde "önce kapak kalksın, sonra içindekiler açılsın" için aşamalı (`stage: 0 → 1 → 2`) veya zaman gecikmeli sıra desteği yoktur.
2. **İç içe gömülü `shield_can`:** `shield_can`, `main_module` seviyesinin içinde diğer modül içi bileşenlerle (`esp32_soc`, `flash_chip`, `crystal_40mhz`, `pcb_antenna`) aynı kardeştir; ayrı bir üst kapak katmanı değildir.
3. **Çakışma (clipping) riski:** `shield_can` (`y = 0.08..0.403`) doğrudan `esp32_soc`, `flash_chip` ve `crystal_40mhz` üstünü örter. Kapağın yükselmesi bitmeden iç bileşenlerin patlamaya başlaması görsel geçişme/clipping üretir.
4. **Fonksiyon grubu ara düğümlerinin olmaması:** `parts.json` içinde `voltage_regulator`, `usb_uart`, `usb_port`, `en_button`, `boot_button`, `status_led`, `passive_smd` doğrudan `esp32_devkit` altındadır; `güç_devresi`, `usb_haberleşme`, `kontrol_ve_gösterge` gibi ara düğümler yoktur.
5. **`status_led` ayrımı tamamlandı:** Kırmızı **PWR** LED'i (`pwr_led`) ve mavi **GPIO2** LED'i (`gpio2_led`) ayrı alt düğümlere ayrılmıştır (`status_led` alt seviyesi). *(Yine de üst seviyede aynı ebeveyne bağlı oldukları için farklı fonksiyon gruplarına taşımak gerekirse ara hiyerarşi yeniden düzenlenmelidir.)*
6. **Küçük parça hover ve okunurluk yoğunluğu:** Çok sayıda minik SMD direnç/kapasitör tekil node yapılırsa `30 px` (mouse) / `40 px` (el) / `2.5°` (XR) yakalama yarıçapları üst üste biner. Katmanlı patlatma ve etiketleme okunurluğu için pasif bileşenlerin **fonksiyonel küme düğümü** olarak ele alınması gerekir.
