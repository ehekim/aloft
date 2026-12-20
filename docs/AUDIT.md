# Aloft — Salt Okunur Proje Denetim Raporu (`docs/AUDIT.md`)

> **Denetim tarihi:** 2026-12-20 (Düzeltme turu `fix-audit` / `v1.0.1` ile güncellendi)  
> **Başlangıç noktası:** `0e27e10` (`pre-fix` etiketi, `polish` dalı) → **Düzeltme dalı:** `fix-audit` (`v1.0.1`)  
> **Kanıt etiketleri:**
> - `[ÇALIŞTIRILDI]` — Komut, derleme, otomatik test veya HTTP isteğiyle doğrudan doğrulandı.
> - `[KODDAN OKUDUM]` — Yalnızca kaynak kod/dosya incelenerek tespit edildi.
> - `[DOĞRULANMADI]` — Gerçek donanım (kamera, GPU, hoparlör, Meta Quest 3 veya canlı tarayıcı) gerektirir.

---

## Düzeltme Turu Özeti (`pre-fix` → `v1.0.1`)

- **KRİTİK (#1, #2, #3):** Tamamı düzeltildi → commit `1ad15e4` (`Duzeltme (kritik): XR el kureleri, WebXR FIST eklemleri ve sharp lockfile`).
- **YÜKSEK (#4, #5, #6, #7, #8, #9):** Tamamı düzeltildi → commit `886fa9a` (`Duzeltme (yuksek): XR kalite kilidi, oturum yarisi, el isini ve yerel kontrolcu profilleri`).
- **ORTA (düşük riskli olanlar: #10, #11, #13, #14, #15 kısmi, #16 kısmi, #17 kısmi, #18, #19):** Düzeltildi → commit `886fa9a` (#10) ve `d0e8d5a` (`Duzeltme (orta): dinamik import, bellek temizligi ve XR/ses kucuk hatalari`).
- **Yeni / Genişletilmiş Testler ve Belgeler (#27 dahil):** `scripts/test-hand.mjs` (`npm run test:hand`), genişletilmiş `scripts/test-xr-iwer.mjs`, güncel `README.md` ve bu rapor.
- **Doğrulama (`[ÇALIŞTIRILDI]`):** Temiz geçici klasörde `npm ci` **exit 0**; `npm run check` (`lint` + `build` + `test:core` + `test:hand` + `test:xr`) **exit 0**.

### Dış İstek / Harici URL Taraması (`[ÇALIŞTIRILDI]` `[KODDAN OKUDUM]`)

- **Bu turda yerel yapılan:** `XRControllerModelFactory` → `public/vendor/webxr-input-profiles/` (`profilesList.json`, `generic-trigger/profile.json`, `left.glb`, `right.glb`, `none.glb`).
- **Zaten yerel olanlar:** MediaPipe WASM/model (`public/mediapipe/`), ambient ses (`public/audio/ambient.ogg`), sistem font yığını (Google Fonts vb. dış font yok), ikonlar (`public/icons/`).
- **Kalan URL / dize eşleşmeleri (bu turda değiştirilmedi):**
  - `src/audio/soundConfig.js:12`, `index.html:79`, `public/audio/CREDITS.md:7`, `README.md:86` — düz metin CC BY 4.0 atıf bağlantısı (`https://forgottendawn-main.bandcamp.com`), çalışma zamanı isteği değildir.
  - `src/input/HandInput.js:1281`, `src/labels.js:72`, `scripts/generate-icons.mjs` — SVG XML namespace (`http://www.w3.org/2000/svg`), ağ isteği değildir.
  - `src/benchmark/autoBenchmark.js` — opsiyonel `VITE_BENCH_ENDPOINT` (`fetch`), `.env.example`'da boş/kapalıdır.
  - `dist/assets/three-addons-*.js` — Three.js paketindeki varsayılan `cdn.jsdelivr.net/npm/@webxr-input-profiles/assets@1.0/...` sabit dizeleri; kontrolcüde `setPath('/vendor/webxr-input-profiles')` ve elde `'spheres'` kullanıldığı için çalışma zamanında **çağrılmaz**.
  - `public/mediapipe/wasm/*.js` — Emscripten yorum satırları içinde dokümantasyon linkleri (ağ isteği değildir).

---

## Genel Karne

Aloft (`v1.0.0`, `polish` dalı `0e27e10`), Three.js + Vite üzerinde fare, MediaPipe el takibi ve Meta Quest 3 WebXR destekli, mimarisi belirgin ve masaüstü çekirdek akışları iyi kurgulanmış bir ESP32 DevKit exploded-view uygulamasıdır; `npm run lint`, `npm run build`, `npm run test:core` ve `npm run test:xr` (IWER) başarıyla geçmektedir `[ÇALIŞTIRILDI]`. **En büyük 3 güç:** (1) sahne kodundan ayrılmış girdi adaptörü sözleşmesi, hiyerarşik `ExplodeController` durum makinesi ve DOIT 30-pin ESP32 DevKit V1 ile uyumlu prosedürel PBR/serigrafi + `parts.json` veri yapısı `[ÇALIŞTIRILDI]` `[KODDAN OKUDUM]`; (2) `npm audit` çıktısında sıfır güvenlik açığı, 60 MB Ogg dosyasını belleğe çözmeden `HTTP 206 Partial Content` ile akıtan Web Audio motoru ve kamera görüntüsünü cihaz dışına çıkarmayan yerel MediaPipe akışı `[ÇALIŞTIRILDI]` `[KODDAN OKUDUM]`; (3) IWER emülasyon testi, adaptif FPS histerezisi, `base64url` + QR kodlu otomatik benchmark ve tek tık Windows başlatıcı/kısayol altyapısı `[ÇALIŞTIRILDI]`. **En büyük 3 risk:** (1) gerçek Meta Quest 3'te el kürelerini görünmez kılan `hand.add(handModel)` eksikliği, yanlış eklem kullanan `FIST` tespiti, görünür el ışını olmaması ve benchmark sonrası VR kalite kilidini düşüren `finally` bloğu gibi WebXR açıkları `[KODDAN OKUDUM]` `[DOĞRULANMADI]`; (2) `npm ci` komutunu kıran `sharp@0.35.6` / `^0.34.5` lockfile uyumsuzluğu ve 2.644 satırlık `HandInput.js` için repoda hiç birim testi olmaması `[ÇALIŞTIRILDI]`; (3) VR'da ~85 ayrı mesh/materyal draw call'ı, `HandInput` içinde kare başına DOM/layout sorguları, açılışta gereksiz yüklenen `qr` + `GLTFLoader`, `dist/` içinde 37.5 MB kullanılmayan `mask_tracker_wasm_*` dosyaları ve XR kontrolcü modunda gizli `cdn.jsdelivr.net` isteği `[ÇALIŞTIRILDI]` `[KODDAN OKUDUM]`.

---

## 1. Projenin Tam Tarifi

### 1.1 Amaç ve Teknoloji Yığını

- **Amaç:** ESP32 DevKit V1 geliştirme kartını kırık beyaz (`#F2F0EB`) stüdyo ortamında hiyerarşik olarak patlatıp toplamak; parçaların teknik Türkçe açıklamalarını fare, web kamerası (MediaPipe) veya Meta Quest 3 WebXR el takibiyle incelemek `[KODDAN OKUDUM]`.
- **Çalışma zamanı / araçlar:** Node.js `v26.15.1`, npm `11.21.3` `[ÇALIŞTIRILDI]`.

| Paket | Grup | `package.json` | Kurulu | Lisans |
| --- | --- | --- | --- | --- |
| `@mediapipe/tasks-vision` | dependencies | `^1.5.0` | `1.5.0` | Apache-2.0 |
| `qrcode-generator` | dependencies | `^2.0.4` | `2.0.4` | MIT |
| `three` | dependencies | `^0.172.0` | `0.172.0` | MIT |
| `@eslint/js` | devDependencies | `^10.0.1` | `10.0.1` | MIT |
| `eslint` | devDependencies | `^10.2.0` | `10.17.0` | MIT |
| `globals` | devDependencies | `^17.5.0` | `17.15.0` | MIT |
| `iwer` | devDependencies | `^2.9.2` | `2.9.2` | MIT |
| `prettier` | devDependencies | `^3.8.3` | `3.10.3` | MIT |
| `sharp` | devDependencies | `^0.34.5` | `0.35.6` ⚠️ | Apache-2.0 |
| `vite` | devDependencies | `^6.0.0` | `6.4.6` | MIT |

*(Kanıt: `package.json` + bağımlılık taraması `[ÇALIŞTIRILDI]`)*

### 1.2 Dosya ve Klasör Haritası

| Dosya | Satır / Boyut | Görev | Import İlişkileri (Statik / Dinamik) |
| --- | ---: | --- | --- |
| `.env.example` | 4 satır / 127 B | `VITE_BENCH_ENDPOINT` örnek ortam değişkeni | — |
| `.gitignore` | 59 B | `node_modules`, `dist`, `public/audio/*.ogg`, `launcher/launcher.log` vb. yok sayma | — |
| `.prettierignore` | 59 B | Prettier dışlama listesi | — |
| `.prettierrc.json` | 8 satır / 107 B | Prettier biçimlendirme kuralları | — |
| `eslint.config.js` | 32 satır / 712 B | ESLint flat config | `@eslint/js`, `globals` |
| `vite.config.js` | 24 satır / 619 B | Dev (5173), preview (5190 strictPort) ve `manualChunks` yapılandırması | — |
| `package.json` | 32 satır / 919 B | Proje meta verisi, bağımlılıklar ve script'ler (`check`) | — |
| `package-lock.json` | 96,433 B | Bağımlılık kilit dosyası (`sharp` sürümü `package.json` ile uyumsuz) | — |
| `index.html` | 105 satır / 5,500 B | HTML kabuğu, meta/OG/ikonlar, splash, HUD ve atıf popover'ı | `/src/main.js` |
| `README.md` | 88 satır / 5,688 B | Kurulum, kontroller, benchmark, HTTPS/Quest ve bilinen sınırlar | — |
| `assets/branding/*` | 10 dosya / ~1.9 MB | Kaynak JPEG (`aloft_icon_source.jpeg`), `aloft.ico` ve tüm PNG ikon kopyaları | — |
| `launcher/aloft-launch.ps1` | 275 satır / 9,775 B | Otomatik build, 5190 preview ve Chrome/Edge `--app` başlatıcı/temizleyici | `npm.cmd`, Chrome/Edge |
| `launcher/install-shortcut.ps1` | 35 satır / 1,610 B | Masaüstünde `Aloft.lnk` kısayol oluşturucu (`Anatome.lnk` temizler) | `assets/branding/aloft.ico` |
| `launcher/aloft.ico` | 89,566 B | Çoklu boyutlu yedek ikon kopyası | — |
| `launcher/README.md` | 31 satır / 2,669 B | Kısayol, güncelleme ve sorun giderme kılavuzu | — |
| `launcher/launcher.log` | 12,146 B | Yerel başlatıcı günlüğü (`.gitignore`'da) | — |
| `public/manifest.webmanifest` | 28 satır / 669 B | PWA manifest (`Aloft`, `#F2F0EB`, standalone) | `/icons/*.png` |
| `public/favicon.ico` | 89,566 B | Çok boyutlu favicon | — |
| `public/icons/*` | 7 dosya / ~585 KB | `favicon-16/32/48`, `apple-touch-icon`, `android-chrome-192/512`, `maskable-512`, `og-image` | — |
| `public/audio/CREDITS.md` | 14 satır / 537 B | CC BY 4.0 müzik atfı ve kurulum notu | — |
| `public/audio/ambient.ogg` | 60,250,901 B | Yerel 1 saatlik Ogg Vorbis ambient drone (`.gitignore`'da) | — |
| `public/mediapipe/hand_landmarker.task` | 7,819,105 B | Yerel MediaPipe el modeli | — |
| `public/mediapipe/wasm/*` | 8 dosya / ~65.8 MB | `vision_wasm_*` (~28.3 MB) ve kullanılmayan `mask_tracker_wasm_*` (~37.5 MB) | — |
| `scripts/generate-icons.mjs` | 223 satır / 7,676 B | `sharp` ile ICO/PNG/OG görsel üretici | `node:fs`, `node:path`, `sharp` |
| `scripts/test-core.mjs` | 117 satır / 4,027 B | `parts.json`, `ExplodeController`, `localStorage` taşıma ve histerezis testi | `node:assert/strict`, `node:fs`, `three`, `../src/explode.js`, `../src/audio/soundConfig.js`, `../src/quality.js` |
| `scripts/test-xr-iwer.mjs` | 574 satır / 19,918 B | IWER Quest 3 WebXR, el poz/pinch, etiket boyutu ve 9 fazlı benchmark testi | `node:assert/strict`, `three`, `iwer`, `../src/input/XRHandInput.js`, `../src/labels.js`, `../src/benchmark/metrics.js`, `../src/benchmark/vrBenchUI.js`, `../src/benchmark/autoBenchmark.js` |
| `src/main.js` | 678 satır / 22,469 B | Ana orkestrasyon, döngü, raycast, girdi geçişi ve XR oturum yönetimi | **Statik:** `three`, `parts.json`, `scene.js`, `explode.js`, `labels.js`, `MouseInput.js`, `audio/events.js`, `appConfig.js`, `benchmark/metrics.js`, `app/hudController.js`, `app/audioController.js`. **Dinamik:** `perfBenchmark.js`, `vrBenchUI.js`, `autoBenchmark.js`, `HandInput.js`, `handConfig.js`, `XRHandInput.js`, `VRButton.js` |
| `src/scene.js` | 1,273 satır / 40,965 B | Three.js stüdyo sahnesi, ışıklar, OrbitControls, EffectComposer (GTAO/Bloom), PBR ESP32 modeli ve GLTFLoader | `three`, `OrbitControls`, `GLTFLoader`, `RoomEnvironment`, `RoundedBoxGeometry`, `EffectComposer`, `RenderPass`, `GTAOPass`, `UnrealBloomPass`, `OutputPass`, `./quality.js` |
| `src/explode.js` | 467 satır / 15,647 B | Hiyerarşik patlatma/toplama durum makinesi, stagger, süzülme ve bounding box hesabı | `three`, `./audio/events.js` |
| `src/labels.js` | 398 satır / 12,989 B | Masaüstü `CSS2DRenderer` ve WebXR world-space `Sprite` etiket yöneticisi | `three`, `CSS2DRenderer` |
| `src/quality.js` | 253 satır / 8,493 B | `QUALITY_CONFIG` ve histerezisli `FpsQualityMonitor` | — |
| `src/perfBenchmark.js` | 595 satır / 18,499 B | `?debug=1` altında `P` tuşuyla çalışan 20 sn masaüstü karşılaştırma testi | — |
| `src/style.css` | 1,542 satır / 28,046 B | Tüm HUD, splash, etiket, ses paneli, debug ve benchmark stilleri | — |
| `src/config/appConfig.js` | 51 satır / 1,490 B | Merkezi uygulama sabitleri ve `isDebugEnabled()` | — |
| `src/data/parts.json` | 112 satır / 3,930 B | Hiyerarşik 18 düğümlü ESP32 DevKit V1 Türkçe parça verisi | — |
| `src/app/hudController.js` | 176 satır / 5,498 B | Durum rozeti, breadcrumb, toast bildirimleri, splash gizleme | `../explode.js`, `../config/appConfig.js` |
| `src/app/audioController.js` | 251 satır / 8,197 B | HUD ses popover'ı, `M`/`T` kısayolları, unlock ipucu ve dinamik `soundPanel` yükleme | `../audio/events.js`, `audioEngine.js`, `music.js`, `sfx.js`; **Dinamik:** `soundPanel.js` |
| `src/audio/events.js` | 47 satır / 1,348 B | `EventTarget` tabanlı hafif ses olay veri yolu | — |
| `src/audio/soundConfig.js` | 324 satır / 8,525 B | Malzeme akustik profilleri, varsayılan ayarlar, `localStorage` okuma/yazma/taşıma | — |
| `src/audio/audioEngine.js` | 337 satır / 10,344 B | Tek `AudioContext`, limiter, analyser, stereo Convolver reverb ve ducking | — |
| `src/audio/music.js` | 265 satır / 7,742 B | `HTMLAudioElement` streaming müzik, lowpass filtre, fade ve zoom/durum modülasyonu | — |
| `src/audio/sfx.js` | 749 satır / 22,172 B | 3 katmanlı prosedürel mekanik SFX sentezi, `pinRake`, max 6 eşzamanlı ses | `./events.js`, `./soundConfig.js` |
| `src/audio/soundPanel.js` | 560 satır / 15,266 B | `?debug=1` + `T` canlı ses ayar paneli ve tepe seviye göstergesi | `./soundConfig.js` |
| `src/input/MouseInput.js` | 173 satır / 6,277 B | Fare/klavye girdi adaptörü (`6px` sürükleme eşiği) | — |
| `src/input/handConfig.js` | 114 satır / 5,358 B | MediaPipe eşikleri, OneEuro, kamera/worker ve manipülasyon sabitleri | — |
| `src/input/handWorker.js` | 120 satır / 3,563 B | Module Web Worker (`ImageBitmap` transfer, `OffscreenCanvas` GPU→CPU fallback) | `@mediapipe/tasks-vision` |
| `src/input/HandInput.js` | 2,644 satır / 89,195 B | İki el takip, hibrit pinch, kalibrasyon, trackball+atalet, 2 el zoom, iskelet ve debug paneli | `three`, `@mediapipe/tasks-vision`, `./handConfig.js`, `../audio/events.js`, worker URL |
| `src/input/XRHandInput.js` | 880 satır / 29,345 B | WebXR el eklemleri, kontrolcü, 1 el tut-çevir, 2 el ölçek/taşıma ve patlat/topla jestleri | `three`, `XRHandModelFactory`, `XRControllerModelFactory`, `../audio/events.js` |
| `src/benchmark/metrics.js` | 505 satır / 16,510 B | Saf metrik hesabı, URL ayrıştırma, `deflate-raw`+base64url, QR ve `localStorage` geçmişi | `qrcode-generator` |
| `src/benchmark/autoBenchmark.js` | 917 satır / 30,979 B | Masaüstü/XR otomatik faz koşucusu, 15 sn el testi, modal ve opsiyonel POST | `./metrics.js` |
| `src/benchmark/vrBenchUI.js` | 309 satır / 10,813 B | World-space VR Benchmark düğmesi, durum şeridi ve QR sonuç paneli | `three`, `./metrics.js` |

*(Kanıt: `steps/839/output.txt` tam tarama `[ÇALIŞTIRILDI]`; görev açıklamaları `[KODDAN OKUDUM]`)*

### 1.3 Mimari ve Veri Akışı

```mermaid
flowchart TD
  subgraph Inputs["Girdi Adaptörleri (Ortak Sözleşme)"]
    M["MouseInput.js"]
    H["HandInput.js + handWorker.js (dinamik)"]
    X["XRHandInput.js (dinamik)"]
  end

  Main["src/main.js (Orkestrasyon ve rAF / setAnimationLoop)"]
  Scene["src/scene.js (Three.js + OrbitControls + EffectComposer)"]
  Quality["src/quality.js (FpsQualityMonitor)"]
  Explode["src/explode.js (ExplodeController State Machine)"]
  Labels["src/labels.js (CSS2D / VR Sprite)"]
  Hud["src/app/hudController.js"]
  Bus["src/audio/events.js (EventTarget)"]
  Audio["audioController + audioEngine + music + sfx"]
  Bench["autoBenchmark + vrBenchUI + perfBenchmark (dinamik)"]

  M --> Main
  H --> Main
  X --> Main
  Main --> Scene
  Main --> Explode
  Main --> Labels
  Main --> Hud
  Main --> Bench
  Scene --> Quality
  Explode --> Bus
  H --> Bus
  X --> Bus
  Main --> Bus
  Bus --> Audio
```

- `main.js`, aktif girdi adaptöründen gelen `pointer`, `isPointerActive`, `isDragging`, `isOverUI`, `onSelect`, `onExplode`, `onCollapse`, `onBack` sinyallerini tüketir `[KODDAN OKUDUM]`.
- `ExplodeController`, `parts.json` ağacındaki her çocuklu düğümü ayrı bir seviye olarak kaydeder; çıkılan alt seviyelerin yumuşakça toplanması için `update(dt)` her karede tüm seviyeleri işler `[KODDAN OKUDUM]`.
- Ses sistemi `events.js` üzerinden gevşek bağlıdır; `ambient.ogg` streaming olarak `HTMLAudioElement -> MediaElementAudioSourceNode -> lowpass -> fadeGain -> musicBus -> duckGain -> masterGain -> limiter -> analyser -> destination` zincirinden akar `[KODDAN OKUDUM]`.

### 1.4 Git Geçmişi Özeti (Kronolojik — 18 Commit)

| Commit | Tarih | Mesaj | Eklenen / Yapılan |
| --- | --- | --- | --- |
| `8b6c111` | 2026-12-19 | `Tur 1: patlatma sahnesi çalışıyor` | İlk Three.js + Vite ESP32 sahnesi, patlatma, etiketler, `MouseInput` |
| `a3222be` | 2026-12-19 | `Tur 2: proje adı Anatome olarak güncellendi` | Proje adının `Anatome` yapılması |
| `b2fad31` | 2026-12-19 | `Tur 3: MediaPipe el takibi ve jest sistemi eklendi` | Yerel MediaPipe, `HandInput.js`, `handConfig.js`, jestler ve debug paneli |
| `ee56798` | 2026-12-19 | `El takibi v2: iki el, zoom, düşük gecikme, geri/butonlar` | İki el rolleme, 3B sınıflandırma, zoom, buton tıklama, `PEACE` kaldırma |
| `8134fb2` | 2026-12-19 | `El takibi v3: doğrudan manipülasyon, düşük gecikme` | Web Worker, `R` kayıt, tek kademe yumuşatma, trackball+atalet, iskelet overlay |
| `39d13f4` | 2026-12-19 | `Görsel cila` | PBR materyaller, `RoundedBoxGeometry`, PCB serigrafi, GTAO/Bloom |
| `8521976` | 2026-12-19 | `Masaüstü kısayol ve başlatıcı` | Port 5190, `aloft-launch.ps1`, `install-shortcut.ps1` |
| `d4fece7` | 2026-12-20 | `Ses sistemi: ambient müzik + mekanik efektler` | Streaming Ogg, reverb, ducking, 3 katmanlı SFX, `T` paneli |
| `f52bd46` | 2026-12-20 | `Performans testi, adaptif kalite, pinch kalibrasyonu` | `P` testi, arka basınç, adaptif histerezis, hibrit pinch ve 5s kalibrasyon |
| `5f05cf4` | 2026-12-20 | `WebXR Quest el takibi` | `XRHandInput.js`, VR etiketleri, IWER testi |
| `f812838` | 2026-12-20 | `Proje adı: Aloft` | `Anatome` → `Aloft` yeniden adlandırma |
| `04a3f6e` | 2026-12-20 | `Uygulama içi otomatik benchmark` | `?bench=1`, `?scale=`, `AutoBenchmark`, QR rapor kodu (`pre-polish` etiketi) |
| `4a749d4` | 2026-12-20 | `Temizlik: artıklar, debug kapısı ve yol hijyeni` | `aloft.svg` silindi, `appConfig.js` ve `?debug=1` kapısı eklendi |
| `447055d` | 2026-12-20 | `Kod kalitesi: ESLint/Prettier, modülerleştirme ve hata yönetimi` | ESLint/Prettier, `hudController.js`, `audioController.js`, hata bildirimleri |
| `20abbc2` | 2026-12-20 | `Performans: dinamik import, chunk bölme ve açılış ekranı` | Dinamik importlar, `manualChunks`, kırık beyaz yükleme ekranı |
| `492ba08` | 2026-12-20 | `Marka ve ikonlar: aloft_icon, favicon, manifest ve kısayol` | `sharp` ikon üretimi, manifest, OG görseli, `Aloft.lnk` |
| `a72f959` | 2026-12-20 | `Belgeler ve doğrulama: README, test:core ve npm run check` | `README.md`, `test-core.mjs`, `npm run check` (`v1.0.0` etiketi) |
| `0e27e10` | 2026-12-20 | `Kısayol ikonu: önbellek kırmak için assets/branding/aloft.ico` | Kısayol ikon yolunun `assets/branding/aloft.ico` yapılması |

*(Kanıt: `git log --reverse` `[ÇALIŞTIRILDI]`)*

---

## 2. Özellik Envanteri

| Özellik | Nerede | Durum | Kanıt | Not |
| --- | --- | --- | --- | --- |
| Patlatma / toplama state machine (`COLLAPSED`/`EXPLODING`/`EXPLODED`/`COLLAPSING`) | `src/explode.js` | Çalışıyor | `[ÇALIŞTIRILDI]` | `test:core` 4 geçişi doğruladı |
| Alt seviye patlatma (`main_module`, `usb_port`) ve geri dönüş | `src/explode.js`, `src/main.js` | Kısmen | `[ÇALIŞTIRILDI]` `[KODDAN OKUDUM]` | `test:core` giriş/çıkışı geçti; ancak `enterSubLevel` `onStateChange` çift tetikliyor |
| Masaüstü hover raycast & CSS2D bilgi kartı | `src/main.js`, `src/labels.js` | Kısmen | `[KODDAN OKUDUM]` `[DOĞRULANMADI]` | `hide()` `cssObject.visible = false` yapmıyor; her kare `updateMatrixWorld(true)` çağırıyor |
| `parts.json` teknik hiyerarşi ve Türkçe açıklamalar | `src/data/parts.json` | Çalışıyor | `[ÇALIŞTIRILDI]` `[KODDAN OKUDUM]` | 18 benzersiz düğüm; DOIT 30-pin ESP32 DevKit V1 uyumlu; sağ header'da `3V3`/`GND` anılmıyor |
| `MouseInput` (`6px` sürükleme eşiği, `E`/`C`/`Esc`) | `src/input/MouseInput.js` | Çalışıyor | `[KODDAN OKUDUM]` `[DOĞRULANMADI]` | OrbitControls ile uyumlu ayrım mevcut; canlı tarayıcıda yeniden test edilmedi |
| El takibi: tek el imleç + OneEuro + hız ekstrapolasyonu | `src/input/HandInput.js` | Doğrulanmadı | `[KODDAN OKUDUM]` `[DOĞRULANMADI]` | Video zaman damgalı dt doğru; gerçek kamera/Firefox testi yok |
| El takibi: hibrit 2D/3D pinch + 5 sn kalibrasyon + hassasiyet sürgüsü | `src/input/HandInput.js` | Kısmen | `[KODDAN OKUDUM]` `[DOĞRULANMADI]` | Kalibrasyon `localStorage`'a yazılıyor ama hassasiyet sürgüsü kaydedilmiyor |
| El takibi: 1:1 trackball döndürme + atalet | `src/input/HandInput.js` | Doğrulanmadı | `[KODDAN OKUDUM]` `[DOĞRULANMADI]` | Matematiksel kod mevcut; gerçek kamerayla test edilmedi |
| El takibi: jestler (`POINT`, `PINCH`, `OPEN_PALM`, `FIST`) ve `C` tuşu | `src/input/HandInput.js` | Kısmen | `[KODDAN OKUDUM]` `[DOĞRULANMADI]` | El modunda `C` tuşu Topla yerine Kalibrasyon başlatıyor; birim testi repoda yok |
| İki el zoom (PINCH/FIST) + hafif pan + `+`/`−` basılı tutma | `src/input/HandInput.js` | Doğrulanmadı | `[KODDAN OKUDUM]` `[DOĞRULANMADI]` | `TwoHandZoomStateMachine` mevcut; gerçek 2 elle test edilmedi |
| Web Worker + arka basınç (`30 Hz` aktif / `10 Hz` boşta) | `src/input/handWorker.js`, `HandInput.js` | Doğrulanmadı | `[KODDAN OKUDUM]` `[DOĞRULANMADI]` | `self.import` shim'i kırılgan; Firefox worker GPU/CPU davranışı doğrulanmadı |
| İskelet katmanı (`K` tuşu, varsayılan kapalı) | `src/input/HandInput.js` | Doğrulanmadı | `[KODDAN OKUDUM]` `[DOĞRULANMADI]` | Ayrı küçük canvas, sadece yeni sonuçta çizilir |
| Streaming ambient müzik (`ambient.ogg`, fade, filtre, ducking) | `src/audio/music.js`, `audioEngine.js` | Kısmen | `[ÇALIŞTIRILDI]` `[KODDAN OKUDUM]` | Vite preview `HTTP 206 Range` doğrulandı; XR'da zoom modülasyonu yanlış hedefe bağlı |
| Prosedürel mekanik SFX (3 katman, `pinRake`, max 6 ses) | `src/audio/sfx.js`, `soundConfig.js` | Doğrulanmadı | `[KODDAN OKUDUM]` `[DOĞRULANMADI]` | Kod tam; ses kalitesi insan kulağıyla duyulmadan onaylanamaz |
| Ses atfı (CC BY 4.0, Forgotten Dawn) | `README.md`, `CREDITS.md`, `index.html` | Çalışıyor | `[KODDAN OKUDUM]` | Üç noktada da eksiksiz ve birebir tutarlı |
| Canlı ses ayar paneli (`?debug=1` + `T`) | `src/audio/soundPanel.js`, `audioController.js` | Kısmen | `[KODDAN OKUDUM]` `[DOĞRULANMADI]` | Normal modda `T` kapalı; ancak `index.html:55` tooltip'i hâlâ `T: Ayarlar` gösteriyor |
| Adaptif kalite & FPS histerezisi (`45/53 FPS`, `10 sn`) | `src/quality.js` | Çalışıyor | `[ÇALIŞTIRILDI]` | `test:core` kademe düşme/çıkma ve histerezis bandını doğruladı |
| Debug panelleri ve kısayolları (`?debug=1`: `D`, `K`, `R`, `T`, `P`) | `src/config/appConfig.js`, `main.js`, `HandInput.js` | Kısmen | `[KODDAN OKUDUM]` `[DOĞRULANMADI]` | Kapı çalışıyor; ancak `D` panelinde `Gecikme ms` metni canlı güncellemede düşüyor |
| WebXR `VRButton` oturumu (`immersive-vr`, `hand-tracking`, `local-floor`) | `src/main.js`, `src/scene.js` | Kısmen | `[ÇALIŞTIRILDI]` `[KODDAN OKUDUM]` | IWER oturum açtı; ancak `handleXRSessionStart` async yarış durumları içeriyor |
| `XRHandInput` el eklem küreleri (`XRHandModelFactory`) | `src/input/XRHandInput.js:500-518` | **Kırık** | `[KODDAN OKUDUM]` | `hand.add(handModel)` çağrılmamış — gerçek Quest 3'te küreler görünmez |
| `XRHandInput` kemik çizgileri | `src/input/XRHandInput.js:520-591` | Doğrulanmadı | `[KODDAN OKUDUM]` `[DOĞRULANMADI]` | Çalışır görünüyor ama `hand` bağlantısı olmadan eklem küresiz çizilir |
| `XRHandInput` kontrolcü desteği + haptic | `src/input/XRHandInput.js:352, 495, 534` | Kısmen | `[KODDAN OKUDUM]` `[DOĞRULANMADI]` | `XRControllerModelFactory` varsayılan olarak `cdn.jsdelivr.net`'ten GLB çekiyor |
| WebXR world-space hover ve toplu etiketler | `src/labels.js` | Kısmen | `[ÇALIŞTIRILDI]` `[KODDAN OKUDUM]` | Hover başlığı 70 cm'de `2.26 cm`; toplu Faz 3 `0.85×` ile `1.92 cm` (<2 cm) ve statik |
| WebXR 1 el tut-çevir + atalet ve 2 el ölçek (`0.5×–2.0×`)/taşıma | `src/input/XRHandInput.js` | Kısmen | `[ÇALIŞTIRILDI]` `[KODDAN OKUDUM]` | IWER testi geçti; ancak `shortPinchMaxMs: 450` fiilen 160 ms'ye kilitli ve her yerden pinch çeviriyor |
| WebXR 2 el patlat/topla (`OPEN_PALM` uzaklaştırma / `FIST` 600 ms) | `src/input/XRHandInput.js:135-173` | **Kırık** | `[KODDAN OKUDUM]` | `middle-finger-metacarpal` yanlış eklemi yüzünden gerçek Quest 3'te `FIST` tetiklenmez |
| Otomatik Benchmark (`?bench=1`, `?scale=`, `B`, VR panel, QR) | `src/benchmark/*` | Kısmen | `[ÇALIŞTIRILDI]` `[KODDAN OKUDUM]` | IWER 9 faz + `AL1.` + QR geçti; ancak `finally` VR kalite kilidini siliyor, el gecikmesi yanlış ölçülüyor, VR QR taşabiliyor |
| 20 sn donanım performans testi (`P`) | `src/perfBenchmark.js` | Doğrulanmadı | `[KODDAN OKUDUM]` `[DOĞRULANMADI]` | `?debug=1` arkasında; gerçek donanımda koşulmadı |
| Hata bildirimleri / toast ve yedek modlar | `src/app/hudController.js`, `main.js` | Kısmen | `[KODDAN OKUDUM]` | Kamera/WebGL/ses toast'ları var; XR desteklenmediğinde sessizce çıkılıyor |
| Açılış yükleme ekranı (layout shift = 0) | `index.html`, `hudController.js` | Çalışıyor | `[KODDAN OKUDUM]` `[DOĞRULANMADI]` | Sabit `fixed` katman; görsel geçiş tarayıcıda kontrol edilmedi |
| İkonlar, `manifest.webmanifest`, OG görseli, `Aloft.lnk` başlatıcı | `public/icons/*`, `launcher/*` | Çalışıyor | `[ÇALIŞTIRILDI]` | Preview HTTP 200 doğrulandı; masaüstü ikon görüntüsü kullanıcı ekranında ayrıca doğrulanmalı |
| `README.md` kurulum ve kontrol iddiaları | `README.md` | Kısmen | `[ÇALIŞTIRILDI]` `[KODDAN OKUDUM]` | Ayrıntılar Bölüm 5'teki İddia ve Gerçek tablosunda |

---

## 3. Çalıştırılan Doğrulamalar ve Ölçümler

### 3.1 Komut Çıktıları ve Süreler `[ÇALIŞTIRILDI]`

| Komut | Sonuç | Süre | Özet |
| --- | --- | ---: | --- |
| `npm.cmd ci` | **BAŞARISIZ (exit 1)** | 2,182 ms | `Invalid: lock file's sharp@0.35.6 does not satisfy sharp@0.34.5` (ve tüm `@img/sharp-*@0.35.6` / `libvips@1.3.5` girdileri) |
| `npm.cmd run lint` | **GEÇTİ (exit 0)** | 1,570 ms | `eslint src scripts` — 0 hata, 0 uyarı |
| `npm.cmd run build` | **GEÇTİ (exit 0)** | 2,697 ms | Vite `v6.4.6`, 57 modül, `1.93 s`. **Uyarı:** `dist/assets/three-core-DDRZAt2y.js` (`528.55 kB`) 500 kB eşiğini aşıyor |
| `npm.cmd run test:core` | **GEÇTİ (exit 0)** | 519 ms | `partsValidated: 18`, `explodeStates: 4`, `migrationVerified: true`, `hysteresisVerified: true` |
| `npm.cmd run test:xr` | **GEÇTİ (exit 0)** | 1,524 ms | `iwerSessionOpened: true`, `jointsPerHand: 25/25`, `scaleCheck: 0.03–0.12 (0.5×–2.0×)`, `vrLabelTitleCmAt70cm: 2.26`, `vrBenchTitleCmAt75cm: 2.53`, `phases: 9`, `reportCodePrefix: 'AL1.'` (`398` krk), `qrModules: 69`, `settingsRestored: true`. *(Sentetik kare süreleri gerçek Quest 3 FPS'ini temsil etmez.)* |

### 3.2 Güvenlik Açığı, Güncellik ve Gereksiz Bağımlılıklar `[ÇALIŞTIRILDI]`

- `npm.cmd audit --omit=dev`: **0 vulnerabilities** (exit 0).
- `npm.cmd audit`: **0 vulnerabilities** (exit 0).
- `npm.cmd outdated`:
  - `sharp`: kurulu `0.35.6`, `package.json` tanımı `^0.34.5` (lockfile uyumsuzluğunun kaynağı).
  - `three`: kurulu `0.172.0` → en güncel `0.187.0`.
  - `vite`: kurulu `6.4.6` → en güncel `8.4.4`.
- **Bağımlılık kullanımı:** `iwer`, `eslint`, `@eslint/js`, `globals`, `prettier`, `sharp` yalnızca `devDependencies`'tedir ve `dist/` içine girmez `[ÇALIŞTIRILDI]`. `qrcode-generator` statik olarak `metrics.js` üzerinden `main.js`'e girdiği için ilk açılışta gereksiz indirilir `[KODDAN OKUDUM]`.
- **Lisans uyumu:** Tüm üretim/geliştirme paketleri MIT veya Apache-2.0 lisanslıdır; arka plan müziği CC BY 4.0'dır ve atfı eklidir `[ÇALIŞTIRILDI]` `[KODDAN OKUDUM]`.

### 3.3 `dist/` Boyut Analizi `[ÇALIŞTIRILDI]`

- **Toplam dosya sayısı:** `36`
- **JS + CSS + HTML toplamı:** `1,197.13 KB` ham / `337.01 KB` gzip

**En büyük 10 `dist/` dosyası:**

| Sıra | Dosya | Ham Boyut | Gzip |
| ---: | --- | ---: | ---: |
| 1 | `audio/ambient.ogg` *(yerel build kopyası; git'te yok)* | 60,250,901 B (57.46 MB) | 59,794,255 B |
| 2 | `mediapipe/wasm/mask_tracker_wasm_module_internal.wasm` *(kullanılmıyor)* | 18,425,594 B (17.57 MB) | 5,274,504 B |
| 3 | `mediapipe/wasm/mask_tracker_wasm_internal.wasm` *(kullanılmıyor)* | 18,425,584 B (17.57 MB) | 5,274,497 B |
| 4 | `mediapipe/wasm/vision_wasm_module_internal.wasm` | 13,793,942 B (13.15 MB) | 3,845,828 B |
| 5 | `mediapipe/wasm/vision_wasm_internal.wasm` | 13,793,926 B (13.15 MB) | 3,845,823 B |
| 6 | `mediapipe/hand_landmarker.task` | 7,819,105 B (7.46 MB) | 5,825,846 B |
| 7 | `assets/three-core-DDRZAt2y.js` | 528,551 B (516.2 KB) | 133,690 B |
| 8 | `mediapipe/wasm/vision_wasm_module_internal.js` | 345,266 B (337.2 KB) | 83,703 B |
| 9 | `mediapipe/wasm/vision_wasm_internal.js` | 345,233 B (337.1 KB) | 83,769 B |
| 10 | `mediapipe/wasm/mask_tracker_wasm_module_internal.js` *(kullanılmıyor)* | 328,711 B (321.0 KB) | 81,545 B |

**Tüm JS / CSS / HTML chunk'ları:**

| Dosya | Ham | Gzip | Yükleme |
| --- | ---: | ---: | --- |
| `assets/three-core-DDRZAt2y.js` | 528.55 kB | 133.69 kB | İlk açılış |
| `assets/three-addons-Cayao4Q5.js` | 133.48 kB | 35.61 kB | İlk açılış (`GLTFLoader` dahil) |
| `assets/index-Kko3KlmH.js` | 99.74 kB | 33.61 kB | İlk açılış |
| `assets/index-D2zhBmsu.css` | 21.65 kB | 4.59 kB | İlk açılış |
| `assets/qr-QMPRWlhW.js` | 21.10 kB | 7.69 kB | **İlk açılış (gereksiz!)** |
| `index.html` | 5.84 kB | 1.83 kB | İlk açılış |
| `assets/handWorker-DZrrfrQg.js` | 148.88 kB | — | Dinamik (el modu) |
| `assets/mediapipe-BcIjeHC9.js` | 147.08 kB | 45.20 kB | Dinamik (el modu) |
| `assets/HandInput-D2QT18dP.js` | 53.37 kB | 15.51 kB | Dinamik (el modu) |
| `assets/handConfig-CVQLRvTC.js` | 1.76 kB | 0.90 kB | Dinamik (el modu) |
| `assets/autoBenchmark-BEfTuSzp.js` | 21.00 kB | 6.65 kB | Dinamik (benchmark) |
| `assets/XRHandInput-BfnwiRPr.js` | 16.55 kB | 4.98 kB | Dinamik (XR) |
| `assets/perfBenchmark-BXfH2ChB.js` | 11.31 kB | 3.64 kB | Dinamik (`?debug=1` + `P`) |
| `assets/soundPanel-DJsMznlm.js` | 8.60 kB | 2.68 kB | Dinamik (`?debug=1` + `T`) |
| `assets/vrBenchUI-YIP_FdEJ.js` | 6.96 kB | 2.66 kB | Dinamik (XR/benchmark) |

### 3.4 Vite `preview` Doğrulaması (`http://localhost:5190`) `[ÇALIŞTIRILDI]`

- `GET /` → `HTTP 200` (`5,836` B)
- `GET /manifest.webmanifest` → `HTTP 200` (`669` B)
- `GET /favicon.ico` → `HTTP 200` (`89,566` B)
- `GET /icons/favicon-48.png` → `HTTP 200` (`3,081` B)
- `GET /icons/og-image.png` → `HTTP 200` (`120,356` B)
- `GET /mediapipe/hand_landmarker.task` → `HTTP 200` (`7,819,105` B)
- `RANGE /audio/ambient.ogg` (`bytes=0-1023`) → `HTTP/1.1 206 Partial Content`, `Content-Type: audio/ogg`, `Content-Range: bytes 0-1023/60250901`, `Accept-Ranges: bytes`
- Test sonrası port `5190`: `FREE`.
- **Not:** Tarayıcı alt ajanı kural gereği başlatılmadığı için canlı çalışma zamanı JS konsol hataları `[DOĞRULANMADI]` durumundadır.

---

## 4. Kırık, Çıkık ve Risk Bulguları (Önem Sırasıyla)

### KRİTİK

1. **`XRHandInput`: el eklem küreleri sahneye hiç eklenmiyor** — **Durum: DÜZELTİLDİ (`1ad15e4`)**
   - **Yer:** `src/input/XRHandInput.js:500-518` · **Kanıt:** `[ÇALIŞTIRILDI]` (IWER testi `hand.children.length === 1` doğruladı; gerçek Quest 3 görünürlüğü `[DOĞRULANMADI]`)
   - **Neden sorun:** `const handModel = this._handFactory.createHandModel(hand, 'spheres')` oluşturuluyor ama `hand.add(handModel)` çağrısı yok. IWER testi yalnızca eklem verisini kontrol ettiği için bu hatayı yakalamıyor; gerçek Quest 3'te el küreleri tamamen görünmez olur.
   - **Yeniden üretme:** Gerçek Quest 3'te `ENTER VR` yapıp kontrolcüsüz elleri kaldırmak.
   - **Önerilen düzeltme:** `hand.add(handModel)` ekleyin ve `dispose()` içinde `handModel` kaynaklarını temizleyin.

2. **`XRHandInput`: `FIST` pozu yanlış WebXR eklemiyle ölçülüyor** — **Durum: DÜZELTİLDİ (`1ad15e4`)**
   - **Yer:** `src/input/XRHandInput.js:137-146` · **Kanıt:** `[ÇALIŞTIRILDI]` (anatomik 25-eklem `OPEN_PALM`/`FIST`/`NEUTRAL` testleri geçti; gerçek Quest 3 kalibrasyonu `[DOĞRULANMADI]`)
   - **Neden sorun:** Avuç merkezi `wrist` ile `middle-finger-metacarpal` orta noktası alınmış. WebXR el standardında metakarpal eklem bileğe yakın sabit kemiktir; `middle-finger-phalanx-proximal` (MCP) eklemi kullanılmadığı için gerçek elde `handSize` ve oranlar sapar, `FIST` / `OPEN_PALM` sınıflandırması gerçek Quest 3'te güvenilir çalışmaz.
   - **Yeniden üretme:** Gerçek Quest 3'te iki eli yumruk yapıp 600 ms tutarak toplamayı denemek.
   - **Önerilen düzeltme:** Referans eklemi `middle-finger-phalanx-proximal` yapın ve oranları gerçek Quest 3 kayıtlarıyla kalibre edin.

3. **`npm ci` lockfile uyumsuzluğu nedeniyle başarısız** — **Durum: DÜZELTİLDİ (`1ad15e4`)**
   - **Yer:** `package.json:28`, `package-lock.json` · **Kanıt:** `[ÇALIŞTIRILDI]` (temiz geçici klasörde `npm.cmd ci` exit 0)
   - **Neden sorun:** `package.json` `"sharp": "^0.34.5"` isterken kilit dosyasında `sharp@0.35.6` ve alt `@img/sharp-*` paketleri yazılı. Temiz CI / başka bilgisayar kurulumları `npm ci` ile doğrudan kırılır.
   - **Yeniden üretme:** `npm.cmd ci` çalıştırmak (exit 1).
   - **Önerilen düzeltme:** `package.json` `sharp` aralığını `^0.35.6` ile hizalayıp `npm install` ile lockfile'ı eşitleyin.

### YÜKSEK

4. **XR benchmark `finally` bloğu VR kalite kilidini oturum bitmeden siliyor** — **Durum: DÜZELTİLDİ (`886fa9a`)**
   - **Yer:** `src/benchmark/autoBenchmark.js:725`, `src/scene.js:498-508`, `src/quality.js` · **Kanıt:** `[ÇALIŞTIRILDI]` (`test:xr` içinde `setXRMode(true)` → `setBenchmarkOverride(null)` kilidi koruyor)
   - **Neden sorun:** `setXRMode(true)`, post-processing/DPR/gölgeyi `qualityMonitor.setBenchmarkOverride(...)` ile kilitliyor. Benchmark bitince `autoBenchmark.js:725` `setBenchmarkQuality(null)` çağırıyor ve bu kilit kalktığı için XR oturumu hâlâ açıkken masaüstü `postProcessing`/DPR 2 ayarları geri açılabiliyor.
   - **Yeniden üretme:** Quest 3'te VR içinde `Benchmark` çalıştırıp bitimini beklemek.
   - **Önerilen düzeltme:** `setXRMode` kilidini `benchmarkOverride`'dan ayrı bir bayrak (`xrLocked`) olarak tutun.

5. **`handleXRSessionStart` async yarış durumu ve kalıcı düşük kalite sızıntısı** — **Durum: DÜZELTİLDİ (`886fa9a`)**
   - **Yer:** `src/main.js:401-494` · **Kanıt:** `[KODDAN OKUDUM]` (`xrSessionSeq`/`handSwitchSeq` + `setHandModeQuality(false)` + `activeInput = null` koruması; canlı VR geçişi `[DOĞRULANMADI]`)
   - **Neden sorun:** `activeInput.dispose()` satır 407'de hemen çağrılıyor, ardından `await import('./input/XRHandInput.js')` (415) ve `await ensureAutoBenchmark(...)` (434) bekleniyor; bu sırada render döngüsü dispose edilmiş adaptöre erişebilir. Ayrıca `switchToHandMode()` uçuş halindeyse `sessionstart` sonrası çözülüp VR'da `activeInput`'u ezebilir. El modundan VR'a girildiğinde `sceneCtx.setHandModeQuality(false)` çağrılmadığı için çıkışta masaüstü kalıcı olarak `handMode` düşük kalitede kalır.
   - **Yeniden üretme:** El modundayken (veya `H` geçişi sürerken) `ENTER VR` yapıp ardından VR'dan çıkmak.
   - **Önerilen düzeltme:** Bir geçiş iptal belirteci/kilidi ekleyin, eski adaptörü yeni modül hazır olduktan sonra dispose edin ve `setHandModeQuality(false)` çağrısını `sessionstart`'ta yapın.

6. **`?bench=1` masaüstü 3 sn geri sayımı VR'a girince iptal edilmiyor** — **Durum: DÜZELTİLDİ (`886fa9a`)**
   - **Yer:** `src/main.js:401-464, 647-651` · **Kanıt:** `[KODDAN OKUDUM]` (`autoBenchmark?.cancel()` koşulsuz çağrılıyor)
   - **Neden sorun:** Geri sayım sırasında `autoBenchmark.running` hâlâ `false` olduğundan `handleXRSessionStart` iptal etmez; kullanıcı ilk 3 saniyede `ENTER VR` yaparsa masaüstü benchmark aktif VR oturumunda başlar.
   - **Yeniden üretme:** `?bench=1` ile sayfayı açıp 3 sn dolmadan `ENTER VR` düğmesine basmak.
   - **Önerilen düzeltme:** `handleXRSessionStart` başında koşulsuz `autoBenchmark?.cancel()` çağırın.

7. **XR el takibinde görünür nişan ışını yok ve `distal→tip` ışını titreşimli** — **Durum: DÜZELTİLDİ (`886fa9a`)**
   - **Yer:** `src/input/XRHandInput.js:178-188, 678-683` · **Kanıt:** `[ÇALIŞTIRILDI]` (`test:xr` `_handRayLine.visible === true` doğruladı; `proximal→tip` yumuşatması gerçek Quest 3'te `[DOĞRULANMADI]`)
   - **Neden sorun:** `rayLine.visible = Boolean(... && !inputSource?.hand)` nedeniyle el modunda kullanıcı nereye nişan aldığını göremez. Ayrıca ~1.8 cm uzunluğundaki `index-finger-phalanx-distal → index-finger-tip` segmenti küçük eklem gürültüsünü büyük açısal titremeye büyütür.
   - **Yeniden üretme:** Quest 3'te kontrolcüsüz elle küçük bir parçayı hedeflemeye çalışmak.
   - **Önerilen düzeltme:** El modunda ince bir nişan ışını gösterin ve `index-finger-phalanx-proximal → tip` veya bilek/omuz tabanlı yumuşatılmış ışın kullanın.

8. **Tekrar VR girişlerinde `XRControllerModel` ve dinleyiciler birikiyor** — **Durum: DÜZELTİLDİ (`886fa9a`)**
   - **Yer:** `src/input/XRHandInput.js:494-518, 862-870` · **Kanıt:** `[ÇALIŞTIRILDI]` (`test:xr` 3× oluştur/dispose sonrası `hand`/`grip` çocuk sayısı 1, `ctrl` çocuk sayısı 0 doğruladı)
   - **Neden sorun:** Three.js `renderer.xr.getControllerGrip(i)` ve `getHand(i)` nesnelerini önbelleğe alır; `dispose()` yalnızca sahneden `remove` ediyor ama alt `createControllerModel(grip)` çocuklarını ve `XRHandModelFactory` iç dinleyicilerini temizlemiyor. Her VR giriş/çıkışında bellek ve çizim yükü artar.
   - **Yeniden üretme:** VR oturumunu birkaç kez art arda açıp kapatmak.
   - **Önerilen düzeltme:** `XRHandInput` örneğini önbelleğe alıp yeniden kullanın veya eklenen çocukları `dispose()`'ta `grip.remove(...)` ile sökün.

9. **XR kontrolcü modunda gizli `cdn.jsdelivr.net` ağ isteği** — **Durum: DÜZELTİLDİ (`886fa9a`)**
   - **Yer:** `src/input/XRHandInput.js:352, 495`, `public/vendor/webxr-input-profiles/*` · **Kanıt:** `[ÇALIŞTIRILDI]` (`test:xr` yerel yol + tüm `.json`/`.glb` dosyalarını doğruladı, `dist/vendor/` altında kopyalandı)
   - **Neden sorun:** `XRControllerModelFactory`, özel yol verilmediğinde varsayılan olarak `https://cdn.jsdelivr.net/npm/@webxr-input-profiles/assets@1.0/dist/profiles` adresinden kontrolcü GLB'lerini indirir. Bu durum çevrimdışı/okul ağında başarısız olur ve "harici CDN yok" iddiasını bozar.
   - **Yeniden üretme:** İnternetsiz ortamda veya ağ sekmesi açıkken Quest kontrolcüsüyle VR oturumu açmak.
   - **Önerilen düzeltme:** Yerel basit bir kontrolcü geometrisi kullanın veya profilleri `public/` altına taşıyıp `setPath()` ile verin.

### ORTA

10. **`shortPinchMaxMs: 450` fiilen 160 ms'ye kilitli ve her yerden pinch modeli çeviriyor** — **Durum: DÜZELTİLDİ — süre eşiği (`886fa9a`); uzaktan pinch koşulu ERTELENDİ (gerçek Quest 3 ergonomisi doğrulanmadan değiştirilmedi)**
    - **Yer:** `src/input/XRHandInput.js:18, 748, 783` · **Kanıt:** `[KODDAN OKUDUM]`
    - **Neden sorun:** Satır 748'de `160 ms` üstünde otomatik `isDragging = true` oluyor; bırakırken `wasShort` `!this.isDragging` istediği için 160–450 ms arası pinch'ler seçim sayılmaz. Ayrıca pinch'in modele yakın olması/ray kesişimi şartı olmadığından boşlukta yapılan her hareket modeli çevirir.
    - **Yeniden üretme:** VR'da 250 ms süren rahat bir pinch yaparak parça seçmeyi denemek.
    - **Önerilen düzeltme:** `160` sabitini yapılandırılabilir eşiğe bağlayın ve drag başlatmayı hareket eşiğine veya model kesişimine bağlayın.

11. **XR el hassasiyet testi "gecikme" yerine ardışık pinch aralığını ölçüyor** — **Durum: DÜZELTİLDİ (`d0e8d5a`)**
    - **Yer:** `src/benchmark/autoBenchmark.js:291, 312`, `src/benchmark/metrics.js:204, 210` · **Kanıt:** `[KODDAN OKUDUM]` (`pinchIntervalMs` eklendi ve arayüzde `ort. aralık` olarak etiketlendi)
    - **Neden sorun:** `now - rec.lastCueMs` ilk pinch sonrası `rec.lastCueMs = now` ile güncellendiği için kullanıcının tepki gecikmesini değil, iki pinch arasındaki tempoyu (cadence) ölçer.
    - **Yeniden üretme:** 15 sn el testinde 5 kez yavaş pinch yapmak (~1000 ms "gecikme" raporlanır).
    - **Önerilen düzeltme:** Metriği `pinchIntervalMs` olarak adlandırın veya ayrı görsel ipucu anından ölçün.

12. **El modunda `C` tuşu Topla yerine Kalibrasyon başlatıyor** — **Durum: ERTELENDİ (kısayol değişimi kullanıcı alışkanlığını etkiler; `README.md` içinde açıkça belgelendi)**
    - **Yer:** `src/input/HandInput.js:2559` vs `src/input/MouseInput.js:147` · **Kanıt:** `[KODDAN OKUDUM]`
    - **Neden sorun:** Fare modunda `C` = Topla iken el moduna geçince `C` = 5 sn Kalibrasyon olur; bu sırada klavyeden modeli toplamak imkânsızdır ve alt HUD ipucu tutarsızdır.
    - **Yeniden üretme:** `H` ile el modunu açıp `C` tuşuna basmak.
    - **Önerilen düzeltme:** Kalibrasyonu çakışmayan bir tuşa (örn. `K` altı / `L` veya buton) taşıyın.

13. **Pinch hassasiyet sürgüsü `localStorage`'a kaydedilmiyor** — **Durum: DÜZELTİLDİ (`d0e8d5a`)**
    - **Yer:** `src/input/HandInput.js:205-232, 719, 1392` · **Kanıt:** `[ÇALIŞTIRILDI]` (`test:hand` `savePinchSensitivity`/`loadPinchSensitivity` ve üst sınır kırpmayı doğruladı)
    - **Neden sorun:** Kullanıcı `D` debug panelinde hassasiyet sürgüsünü ayarladığında yalnızca bellek içi `_pinchSensitivity` değişiyor; sayfa yenilenince sıfırlanıyor.
    - **Yeniden üretme:** `D` panelinde hassasiyeti değiştirip F5 yapmak.
    - **Önerilen düzeltme:** Değeri `aloft.pinchCalibration.v1` veya ayrı bir `localStorage` anahtarına (`try/catch`) kaydedin.

14. **`qr` ve `GLTFLoader` ilk açılışta gereksiz yükleniyor; `three-core` > 500 kB** — **Durum: DÜZELTİLDİ — `qr` ayrıldı & `GLTFLoader` dinamik import (`d0e8d5a`); `three-core` chunk uyarısı ERTELENDİ (Three.js çekirdek boyutu)**
    - **Yer:** `src/config/appConfig.js`, `src/main.js`, `src/scene.js` · **Kanıt:** `[ÇALIŞTIRILDI]` (`index-*.js` 99.74 kB → 94.22 kB; `qr` statik importu `false`)
    - **Neden sorun:** `parseBenchmarkUrlParams` için `metrics.js` statik import edildiğinden `qrcode-generator` (`qr-QMPRWlhW.js`, `21.10 kB`) her kullanıcıda ilk açılışta indiriliyor. Benzer şekilde `glbUrl` şu an kullanılmadığı halde `GLTFLoader` `three-addons` içinde açılışta geliyor.
    - **Yeniden üretme:** `npm.cmd run build` çıktısı (`three-core` `528.55 kB` uyarısı + `qr` ayrı chunk).
    - **Önerilen düzeltme:** `qrcode-generator`'ı yalnızca rapor kodu/QR çiziminde dinamik import edin; `GLTFLoader`'ı yalnızca `glbUrl` verildiğinde yükleyin.

15. **Kare başına pahalı sahne ve DOM sorguları** — **Durum: KISMEN DÜZELTİLDİ (`d0e8d5a`: `activePartIdSet` önbelleği, `rootGroup.updateMatrixWorld`, `_domRect` önbelleği); `elementFromPoint` seyrekleştirme ERTELENDİ (canlı el testi gerektirir)**
    - **Yer:** `src/main.js:158-165`, `src/input/HandInput.js:2177-2204, 2447, 2483` · **Kanıt:** `[KODDAN OKUDUM]`
    - **Neden sorun:** `resolveRaycastPart` her karede `scene.updateMatrixWorld(true)` ve `new Set(explodeController.getActivePartIds())` çalıştırıyor. `HandInput` 60 Hz imleç döngüsünde her karede `getBoundingClientRect()`, `elementFromPoint()` ve SVG `setAttribute` çağırıyor; bu düşük/orta sistemlerde layout thrashing yaratır.
    - **Yeniden üretme:** El modunda veya pointer hareketinde tarayıcı Performance profiler kaydı almak.
    - **Önerilen düzeltme:** `activePartIds` Set'ini yalnızca seviye değişince yenileyin, rect bilgisini `resize`'da önbelleğe alın ve `elementFromPoint` sıklığını sınırlayın.

16. **Sahne draw call sayısı (~85 mesh/materyal) ve eksik kaynak temizliği** — **Durum: KISMEN DÜZELTİLDİ (`d0e8d5a`: orijinal materyaller & `RoomEnvironment` dispose edildi); `InstancedMesh` birleştirme ERTELENDİ (gölge/vurgulama görünüm riski)**
    - **Yer:** `src/scene.js:44-75, 364-370` · **Kanıt:** `[KODDAN OKUDUM]`
    - **Neden sorun:** 30 pin, 9 anten parçası, vidalar/delikler vb. ayrı mesh ve `mat.clone()` ile klonlanmış materyal olarak çiziliyor (`InstancedMesh` yok) — bu özellikle Quest 3'te stereoskopik çizimde draw call yükünü ikiye katlar. Ayrıca `prepareMeshesForHighlightAndShadow` orijinal materyalleri ve `new RoomEnvironment()` dispose edilmiyor.
    - **Yeniden üretme:** `renderer.info.render.calls` değerini sahne açıkken okumak.
    - **Önerilen düzeltme:** Statik tekrarlayan pin/delik geometrilerini birleştirin (`InstancedMesh` / `mergeGeometries`) ve orijinal materyal/environment dispose çağrılarını ekleyin.

17. **`ExplodeController` çift olay, hover sesi kilidi ve yanlış `ekranX` pan** — **Durum: KISMEN DÜZELTİLDİ (`d0e8d5a`: `enterSubLevel` çift `onStateChange`/`emitSound` kaldırıldı); `ekranX` kamera projeksiyonu ERTELENDİ (metod imzasını değiştirir)**
    - **Yer:** `src/explode.js:303-312`, `src/audio/sfx.js:339` · **Kanıt:** `[KODDAN OKUDUM]`
    - **Neden sorun:** `enterSubLevel` içinde `this.explode(partId)` zaten `onStateChange` ve `emitSound('state')` tetiklerken hemen ardından satır 306-307 tekrar tetikler. `sfx.js:339` `playHover(id)` aynı parçaya boşluk üzerinden dönüldüğünde `_lastHoverId` temizlenmediği için sessiz kalır. `ekranX` kamera açısını projekte etmeden sadece yerel `position.x` kullanır.
    - **Yeniden üretme:** `main_module` alt seviyesine girip olay sayısını izlemek veya kamerayı 180° çevirip patlatmak.
    - **Önerilen düzeltme:** `enterSubLevel`'daki tekrarlı `onStateChange`/`emitSound` satırlarını kaldırın; hover `null` olduğunda `_lastHoverId`'yi sıfırladığından emin olun ve `ekranX` için kamera projeksiyonu kullanın.

18. **XR'da müzik zoom modülasyonu yanlış hedefe bağlı ve klavye/jestte `ui:click` çalıyor** — **Durum: DÜZELTİLDİ (`d0e8d5a`)**
    - **Yer:** `src/main.js:195-205, 662-670` · **Kanıt:** `[KODDAN OKUDUM]`
    - **Neden sorun:** XR oturumunda `controls.target` `(0,0,0)` olarak kalır; model `(0, 1.15, -0.70)` konumundadır, bu yüzden mesafe hesabı müzik filtresi/reverb'ü yanlış modüle eder. `onExplode`/`onCollapse` içine doğrudan konan `ui:click` sesi, klavye ve el/XR jestlerinde `explodeUnlock` ile çakışır.
    - **Yeniden üretme:** VR'da başı modele yaklaştırıp uzaklaştırmak veya `E` tuşuna basmak.
    - **Önerilen düzeltme:** XR'da mesafeyi `modelRoot.position` üzerinden hesaplayın; `ui:click`'i yalnızca buton tıklama dinleyicilerinden yayınlayın.

19. **VR çıkışında eski benchmark modalı tekrar açılıyor ve VR QR panelinde taşma riski** — **Durum: DÜZELTİLDİ (`d0e8d5a`)**
    - **Yer:** `src/main.js:422, 508-540`, `src/benchmark/vrBenchUI.js:219` · **Kanıt:** `[KODDAN OKUDUM]`
    - **Neden sorun:** `hadXRReport`, `autoBenchmark.lastReport.mode === 'xr'` kontrolü yapıyor ve gösterildi bayrağı tutmuyor; sonraki her VR çıkışında eski sonuç modalı tekrar açılır. `vrBenchUI.js` sol tablo satırları geniş `bottleneck` metinlerinde sağ üstteki 230 px QR kutusunun üstüne taşabilir.
    - **Yeniden üretme:** XR benchmark çalıştırdıktan sonra tekrar VR'a girip çıkmak.
    - **Önerilen düzeltme:** `lastReportShownOnDesktop` bayrağı tutun ve `vrBenchUI.js` `fillText` çağrılarına `maxWidth` verin.

20. **`dist/` içinde kullanılmayan 37.5 MB `mask_tracker_wasm_*` ve yerel 60 MB Ogg** — **Durum: ERTELENDİ (canlı kamera doğrulaması yapılmadan MediaPipe dosyalarına dokunulmadı; sonraki turda ele alınacak)**
    - **Yer:** `public/mediapipe/wasm/`, `public/audio/ambient.ogg` · **Kanıt:** `[ÇALIŞTIRILDI]`
    - **Neden sorun:** `HandLandmarker` yalnızca `vision_wasm_*` kullanır; `mask_tracker_wasm_*` dosyaları `public/` altında durduğu için her derlemede `dist/` içine 37.5 MB eklenir (dağıtım kotası/süre). `ambient.ogg` da yerel build'de `dist/`'e 60.25 MB olarak kopyalanır (`.gitignore`'da olduğu için repoda yoktur).
    - **Yeniden üretme:** `dist/mediapipe/wasm/` klasör boyutunu kontrol etmek.
    - **Önerilen düzeltme:** Canlı el takibi doğrulamasından sonra `mask_tracker_wasm_*` dosyalarını kaldırın.

21. **Girdi adaptörü sözleşme tutarsızlıkları ve 2.644 satırlık `HandInput.js` monoliti** — **Durum: ERTELENDİ (canlı kamera testi olmadan büyük bölme işlemi yüksek regresyon riski taşır)**
    - **Yer:** `src/input/MouseInput.js`, `src/input/HandInput.js`, `src/input/XRHandInput.js` · **Kanıt:** `[KODDAN OKUDUM]`
    - **Neden sorun:** `MouseInput`'ta `isOverUI` ve `update()` yok; `XRHandInput`'ta `onBack` hiç tetiklenmiyor (ölü callback). `HandInput.js` tek dosyada filtreleme, jest sınıflandırma, kalibrasyon, worker, iskelet çizimi, debug UI ve trackball fiziğini barındırıyor (2.644 satır).
    - **Yeniden üretme:** Üç adaptörün sınıf arayüzlerini karşılaştırmak.
    - **Önerilen düzeltme:** `HandInput.js`'i mantıksal alt modüllere (`gesture3d.js`, `handFilters.js`, `handOverlay.js`) bölün ve `onBack`'i XR'a bağlayın veya sözleşmeden ayırın.

### DÜŞÜK

22. **Kaçışsız `.innerHTML` kullanımları** — **Durum: ERTELENDİ (düşük öncelik, yalnızca dahili metin basılıyor)** — `src/benchmark/autoBenchmark.js:765,813`, `src/perfBenchmark.js:511,538`, `src/app/hudController.js:74` `[KODDAN OKUDUM]`. Şu an yalnızca yerel/dahili veriler basılıyor; yine de `textContent` / DOM düğümü tercih edilmeli.
23. **Debug panelinde canlı `Gecikme (ms)` satırı kayboluyor** — **Durum: ERTELENDİ (düşük öncelik, yalnızca `?debug=1` paneli)** — `src/input/HandInput.js:1305` ilk metinde `Gecikme: — ms` var, ancak canlı güncelleme satır 2391'de `this._frameToCursorMsEma` yazılmıyor `[KODDAN OKUDUM]`.
24. **`LabelManager.hide()` ve toplu XR etiketleri** — **Durum: ERTELENDİ (düşük öncelik, görsel/yerleşim riski)** — `src/labels.js:204, 321-325` `[KODDAN OKUDUM]`. `hide()` `cssObject.visible = false` yapmıyor; `showAllXRLabels` `0.85×` ölçeğiyle başlık yüksekliği 70 cm'de `1.92 cm` (< `2.0 cm`) ve süzülen parçaları takip etmiyor.
25. **Tarayıcı uyumu riskleri (Firefox / Chrome / Quest Browser)** — **Durum: ERTELENDİ (bilgilendirme / canlı cihaz testi gerektirir)** `[KODDAN OKUDUM]` `[DOĞRULANMADI]`:
    - `requestVideoFrameCallback`: Firefox 132+ destekli; eski sürümlerde `rAF` yedeği mevcut (`HandInput.js:1446`).
    - `handWorker.js:19-23` `self.import` shim'i ve worker içinde `OffscreenCanvas` WebGL: Firefox/Quest sürümüne göre GPU başarısızlığında CPU fallback mevcut ancak yavaş olabilir.
    - `longtask` (`PerformanceObserver`) ve `performance.memory`: Firefox'ta desteklenmez (`try/catch` ile sessizce atlanıyor, `null` döner).
    - `CompressionStream('deflate-raw')`: Firefox 113+/Chrome/Quest destekler; yoksa `AL0.` sıkıştırmasız koda düşer (`metrics.js:418`).
    - WebXR `hand-tracking`: Yalnızca HTTPS veya `localhost` üzerinde Quest Browser'da aktif.
    - `AudioContext` autoplay: Tarayıcıda ilk etkileşime kadar `Sesi aç` çipi gösterilir; Windows başlatıcı `--autoplay-policy=no-user-gesture-required` kullanır.
26. **Erişilebilirlik ve keşfedilebilirlik** — **Durum: ERTELENDİ (düşük öncelik, CSS/görünüm değiştirilmemesi kuralı)** — `src/style.css` içinde sıfır `:focus`/`:focus-visible` kuralı ve 19 adet `9.5px–11px` yazı boyutu (`[ÇALIŞTIRILDI]`). `index.html:55` tooltip'i normal modda kapalı `T` kısayolunu yazıyor; `B` benchmark kısayolu HUD'da hiç görünmüyor `[KODDAN OKUDUM]`.
27. **`HandInput.js` için repoda birim testi yok** — **Durum: DÜZELTİLDİ (Commit 4)** — `scripts/test-hand.mjs` (`npm run test:hand` ve `npm run check`) eklendi `[ÇALIŞTIRILDI]`.
28. **Eski paket sürümleri, `console.info` kalıntıları ve küçük XR tahsisleri** — **Durum: KISMEN DÜZELTİLDİ (`886fa9a`: `XRHandInput` şablon `dispose()` eklendi); `three`/`vite` majör güncelleme ve `console.info` ERTELENDİ (kapsam dışı yükseltme riski)** `[ÇALIŞTIRILDI]` `[KODDAN OKUDUM]`.

### KOZMETİK

29. **`launcher/README.md:20` ikon yolu tutarsızlığı** — **Durum: ERTELENDİ (kozmetik belge)** — Belge `launcher/aloft.ico` diyor, `install-shortcut.ps1:6` öncelikle `assets/branding/aloft.ico` kullanıyor `[KODDAN OKUDUM]`.
30. **Göreli `og:image` URL'si** — **Durum: ERTELENDİ (kozmetik; yayına alınacak domain belli olunca doldurulmalı)** — `index.html:11` `/icons/og-image.png` kullanıyor; bazı sosyal medya tarayıcıları mutlak HTTPS URL ister `[KODDAN OKUDUM]`.
31. **`parts.json:107` sağ pin header açıklaması** — **Durum: ERTELENDİ (kozmetik veri metni)** — Sağ 15 pinli satırda `GND` ve `3V3` pinleri de bulunmasına rağmen yalnızca dijital G/Ç belirtilmiş. Genel olarak `parts.json` teknik açıdan DOIT 30-pin ESP32 DevKit V1 ile tutarlıdır (`ESP-WROOM-32`, `ESP32-D0WDQ6`, 4 MB Flash, 40 MHz kristal, `CP2102`, `AMS1117`, `GPIO0` BOOT, `CHIP_PU` EN, `GPIO2` LED, Micro-USB 5-pin `ID`, 15+15 pin) ve Türkçe yazımı temizdir `[KODDAN OKUDUM]`.

### Güvenlik, Gizlilik ve Lisans Özeti

- **Kamera gizliliği:** `getUserMedia` akışı yalnızca yerel `<video>`, `handWorker.js` (`ImageBitmap` transfer) ve yerel `/mediapipe/*` varlıkları içinde işlenir; cihaz dışına hiçbir görüntü veya veri gönderilmez `[KODDAN OKUDUM]`.
- **Harici istekler:** `src/` içinde tek `fetch()` çağrısı opsiyonel `VITE_BENCH_ENDPOINT` (`autoBenchmark.js:747`, `.env.example`'da boş/kapalı). **Tek beklenmedik harici istek:** Three.js `XRControllerModelFactory`'nin varsayılan `cdn.jsdelivr.net` URL'sidir (Bulgu #9) `[KODDAN OKUDUM]`.
- **Gizli bilgi / yerel yol taraması:** Repoda sıfır mutlak `C:\Users\...` yolu ve sıfır gizli anahtar bulundu `[ÇALIŞTIRILDI]`.
- **`localStorage` güvenliği:** `soundConfig.js`, `HandInput.js` ve `metrics.js` içindeki tüm `localStorage` erişimleri `try/catch` içindedir `[KODDAN OKUDUM]`.
- **Atıf / lisans:** `Forgotten Dawn` CC BY 4.0 atfı `README.md`, `public/audio/CREDITS.md` ve uygulama içi `i` popover'ında birebir mevcuttur `[KODDAN OKUDUM]`.

---

## 5. İddia ve Gerçek Karşılaştırması

| İddia (Önceki Raporlar / `README.md`) | Gerçek Durum | Kanıt | Açıklama |
| --- | --- | --- | --- |
| `scaleClampedTo: 0.12` ile `0.5×–2.0×` uyumu | **Tutarlı** | `[ÇALIŞTIRILDI]` | `test-xr-iwer.mjs:264` `baseScale = 0.06` için `0.5× = 0.03`, `2.0× = 0.12` |
| Quest 3 el eklem küreleri görünüyor | **Kırık** | `[KODDAN OKUDUM]` | `XRHandInput.js:501` `hand.add(handModel)` eksik |
| Quest 3 `FIST` / `OPEN_PALM` eklem tespiti | **Kırık** | `[KODDAN OKUDUM]` | `middle-finger-metacarpal` yanlış eklem (MCP yerine) |
| CDN bağımlılığı tamamen kaldırıldı | **Kısmen** | `[KODDAN OKUDUM]` | MediaPipe yerel, ancak `XRControllerModelFactory` `cdn.jsdelivr.net` kullanıyor |
| Ağır modüller yalnızca ihtiyaç anında yüklenir | **Kısmen** | `[ÇALIŞTIRILDI]` `[KODDAN OKUDUM]` | `HandInput`/`XR`/`Bench` dinamik, ama `qr` (21 kB) ve `GLTFLoader` ilk açılışta yükleniyor |
| El takibi birim testleri eklendi | **Repoda yok** | `[ÇALIŞTIRILDI]` | `scripts/` altında yalnızca `test-core.mjs` ve `test-xr-iwer.mjs` var |
| Temiz kurulum (`npm ci`) çalışır | **Kırık** | `[ÇALIŞTIRILDI]` | `sharp@0.35.6` vs `^0.34.5` lockfile uyumsuzluğu |
| Debug `D` panelinde `Gecikme ms` görünür | **Eksik** | `[KODDAN OKUDUM]` | İlk placeholder'da var, canlı güncellemede (`HandInput.js:2391`) düşüyor |
| `HandInput.js` modülerleştirildi | **Yapılmadı** | `[ÇALIŞTIRILDI]` | Hâlâ tek parça 2.644 satır |
| El modunda `C` = Topla + Kalibrasyon | **Çakışma** | `[KODDAN OKUDUM]` | El modunda `C` yalnızca Kalibrasyon başlatır |
| XR desteklenmiyor bildirimi | **Sessiz** | `[KODDAN OKUDUM]` | Destek yoksa toast yok, `VRButton` eklenmeden sessizce çıkılır |
| `console.log`/`info` temizlendi | **Kalıntı var** | `[KODDAN OKUDUM]` | `quality.js:194,205` ve `HandInput.js:1201` hâlâ `console.info` yazıyor |
| XR el testi pinch gecikmesini ölçer | **Yanlış metrik** | `[KODDAN OKUDUM]` | `autoBenchmark.js:291,312` tepki gecikmesi yerine pinch aralığını ölçüyor |
| `npm run check` (`lint` + `build` + `test:core` + `test:xr`) geçer | **Doğru** | `[ÇALIŞTIRILDI]` | Dördü de exit 0 ile geçti |
| `ambient.ogg` RAM'e çözülmez, Range ile akar | **Doğru** | `[ÇALIŞTIRILDI]` `[KODDAN OKUDUM]` | `HTMLAudioElement` streaming + preview `HTTP 206 Partial Content` |
| `?debug=1` dışında geliştirici panelleri gizlidir | **Doğru** | `[KODDAN OKUDUM]` | Yalnızca `index.html:55` tooltip metninde `T: Ayarlar` kalıntısı var |

---

## 6. Gerçek Quest / Kamera / Ekran Kartı Olmadan Doğrulanamayanlar (Elle Test Listesi)

### A. Evde Masaüstü (Firefox + Web Kamerası + Hoparlör/Kulaklık)

1. `npm.cmd run preview` açıp Firefox'ta `http://localhost:5190` → **Görmen gereken:** Kırık beyaz yükleme ekranı, ardından ESP32 modeli, konsolda kırmızı hata yok.
2. Fareyle sürükle, tekerlekle yakınlaş, `E` / `C` / `Esc` ve parça hover/tıkla (`main_module`, `usb_port`) → **Görmen gereken:** Yumuşak patlama/toplama, doğru parça bilgi kartı ve kamera odaklanması.
3. İlk tıklamada ses ve `i` popover'ı → **Görmen gereken:** Ambient müziğin 4 sn fade-in ile başlaması, patlatınca parlaklaşması, `Forgotten Dawn — CC BY 4.0` atfı.
4. `?debug=1` açıp `T` ses paneli ve `P` 20 sn testi → **Görmen gereken:** Canlı dB göstergesi, efekt önizleme sesleri, clipping olmaması ve test tablosu.
5. `H` ile kamera el takibini aç → **Görmen gereken:** Kamera izin istemi, 5 sn pinch kalibrasyonu; konsolda Worker GPU/CPU bilgisini not et.
6. `?debug=1` ile `D` (panel) ve `K` (iskelet) aç → **Görmen gereken:** Gerçek kamera FPS, `p95`, tespit ms; işaret parmağı imleci akıcı mı?
7. Tek el kısa pinch (buton ve parça seçme), pinch tut-çevir + bırakınca atalet → **Görmen gereken:** Titremeden seçim ve pürüzsüz dönüş.
8. İki el pinch/yumruk ile zoom + pan ve `OPEN_PALM` / `FIST` 600 ms → **Görmen gereken:** İki el arası çizgi, zoom tepkisi, patlat/topla tetiklenmesi.
9. Kamera iznini reddet / kamerayı sök → **Görmen gereken:** Türkçe bildirim ve fare moduna sorunsuz geri dönüş.
10. Sekmeyi 5 sn arka plana al → **Görmen gereken:** Kamera/CPU yükünün düşmesi, geri dönünce devam etmesi.

### B. Okulda / Meta Quest 3 (WebXR + El Takibi + Benchmark)

1. HTTPS veya `adb reverse tcp:5190 tcp:5190` ile Quest Browser'da `http://localhost:5190?bench=1&scale=0.85` açıp `ENTER VR` yap → **Görmen gereken:** Model ~70 cm önde ~35 cm masa üstü ölçeğinde.
2. **Kritik doğrulama #1:** Kontrolcüsüz ellerini kaldır → **Görmen gereken:** Şu an Bulgu #1 nedeniyle eklem kürelerinin GÖRÜNMEMESİ beklenir (yalnızca ince kemik çizgileri görünür).
3. **Kritik doğrulama #2:** İki eli yumruk yapıp 600 ms tut ve açık avuçla açıp kapat → **Görmen gereken:** Bulgu #2 nedeniyle `FIST` tutarsız olabilir.
4. İşaret parmağıyla küçük parçaları (`crystal_40mhz`, `status_led`) hedefle ve pinch yap → **Görmen gereken:** Parça vurgusu, world-space kart okunurluğu, görünür ışın eksikliği (Bulgu #7).
5. Kontrolcülerle VR oturumu aç (varsa internet kapalıyken de dene) → **Görmen gereken:** Haptic titreşim; çevrimdışıysa `cdn.jsdelivr.net` hatası (Bulgu #9).
6. Otomatik XR benchmark'ın 9 faz + 15 sn el testini bitirmesini bekle → **Görmen gereken:** 72/90 Hz sonucu, QR kodlu panel, taşma olup olmadığı (Bulgu #19).
7. QR kodu telefonla okutup metni kaydet; aynı testi `?bench=1&scale=0.7` ve `?bench=1&scale=1.0` ile tekrarla → **Görmen gereken:** Gerçek Quest 3 FPS / darboğaz karşılaştırması.
8. Benchmark bittikten sonra VR içinde FPS ve kaliteyi gözlemle → **Görmen gereken:** Bulgu #4 nedeniyle görsel kalitenin değişip değişmediği.
9. VR içinde müziği ve parça seslerini dinle → **Görmen gereken:** Sesin kesintisiz sürmesi ve kulaklık/hoparlör dengesi.
10. Masaüstünden el modu açıkken VR'a girip çık → **Görmen gereken:** Çıkışta masaüstü kalitesinin düşüp düşmediği (Bulgu #5).

---

## 7. Düzeltme İçin Önerilen Sıra (10 Madde)

| Sıra | İş | Bulgu | Tahmini Büyüklük |
| ---: | --- | --- | :---: |
| 1 | `XRHandInput.js` içine `hand.add(handModel)` ekle ve `middle-finger-phalanx-proximal` eklemine geç | #1, #2 | **S** |
| 2 | `package.json` `sharp` aralığını `^0.35.6` yapıp lockfile'ı eşitle (`npm ci` düzelsin) | #3 | **S** |
| 3 | `scene.js` XR kalite kilidini `benchmarkOverride`'dan ayır; `handleXRSessionStart` async yarışını, `handMode` sıfırlamasını ve `?bench=1` geri sayım iptalini düzelt | #4, #5, #6 | **M** |
| 4 | XR el modunda görünür nişan ışını + daha kararlı segment ekle; `dispose()`'ta `grip`/`hand` çocuklarını temizle ve `XRControllerModelFactory` CDN bağımlılığını kaldır | #7, #8, #9 | **M** |
| 5 | `XRHandInput` `shortPinchMaxMs` / drag eşiğini düzelt, pinch gecikme metriğini yeniden adlandır/düzelt, `vrBenchUI` QR taşması ve `hadXRReport` tekrarını kapat | #10, #11, #19 | **S** |
| 6 | El modu `C` tuş çakışmasını gider, pinch hassasiyetini `localStorage`'a kaydet, debug `Gecikme ms` satırını geri ekle | #12, #13, #23 | **S** |
| 7 | `HandInput.js` mantığı için repoda birim testleri ekle (`OneEuroFilter`, `computeHybridPinch`, `classifyHand3D`, `TwoHandZoomStateMachine`) | #27 | **M** |
| 8 | `qr` ve `GLTFLoader`'ı dinamik import'a taşı, kare başı `updateMatrixWorld`/`new Set`/`elementFromPoint` maliyetini düşür ve `mask_tracker_wasm_*` dosyalarını (doğrulama sonrası) çıkar | #14, #15, #20 | **M** |
| 9 | Sahne pin/delik geometrilerini `InstancedMesh` ile birleştir, orijinal materyal/environment dispose ve `ExplodeController`/`sfx`/`music` küçük düzeltmelerini yap | #16, #17, #18, #24 | **L** |
| 10 | `.innerHTML` → `textContent`, `:focus-visible` ve küçük yazı boyutları, `index.html` tooltip/OG URL ve `launcher/README.md` ikon yolu temizliği | #22, #26, #29, #30, #31 | **S** |
