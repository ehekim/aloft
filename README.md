# Aloft — ESP32 exploded view

Three.js + Vite tabanlı, fare, kamera el takibi (MediaPipe) ve **WebXR (Meta Quest 3 el takibi)** destekli interaktif ESP32 DevKit patlatılmış görünüm (exploded-view) uygulaması.

## Özellikler

- **Stüdyo 3B sahne:** Kırık beyaz `#F2F0EB` zemin, yumuşak kontakt gölgeler, PBR malzemeler ve prosedürel PCB serigrafisi.
- **Hiyerarşik patlatma:** Durum makinesi (`COLLAPSED` / `EXPLODING` / `EXPLODED` / `COLLAPSING`), alt seviyelere giriş/çıkış ve hover bilgi kartları.
- **Girdi katmanı ayrımı:** Aynı arayüzü paylaşan `MouseInput`, `HandInput` (MediaPipe, ihtiyaç anında yüklenir) ve `XRHandInput` (Meta Quest 3).
- **Web Audio ses sistemi:** Streaming `ambient.ogg` drone + prosedürel mekanik efektler (ducking, reverb, sahneye göre filtre nefes alışı).
- **Adaptif kalite & yerleşik benchmark:** Histerezisli FPS koruması, `?bench=1` / `?scale=` otomatik benchmark, QR kodlu rapor paylaşımı ve IWER emülasyon testleri.
- **Dersler sekmesi (v1.3.0):** İki bölümlü öğrenme akışı — *Konu* (3B sahne kapalı, 11 interaktif SVG/Canvas widget ve tıklanabilir sözlük) ve *Kartta Bul* (bölünmüş ekranda 3B odaklama ve sinyal yolu animasyonları). Sahnedeki parçalardan ilgili derse ters bağlantı bulunur.

## Kurulum ve Çalıştırma

```bash
npm install
npm run dev
```

Tüm doğrulamaları tek komutla çalıştırmak için:

```bash
npm run check
```

(`npm run check` = `lint` + `build` + `test:core` + `test:hand` + `test:xr`)

> **Ses dosyası notu:** Arka plan müziği (`public/audio/ambient.ogg`, Ogg Opus ~48 kbps) CC BY 4.0 kapsamında yeniden kodlanarak repoya dahil edilmiştir; ayrıntılar için `public/audio/CREDITS.md` dosyasına bakın. Orijinal kaynak yerel `assets/source-audio/` altında tutulur (`.gitignore`).

## Kontroller

### Masaüstü (Fare)
- **Sürükle / Tekerlek:** Döndür ve yakınlaş
- **Tık:** Alt seviyeye gir / boş alana tıkla: geri
- **`E` / `C`:** Patlat / Topla · **`Esc`:** Geri
- **`H`:** Kamera el takibi aç/kapa (MediaPipe yalnızca açıldığında yüklenir)
- **`M`:** Ses kapat/aç
- **`B`:** Otomatik benchmark başlat

### Kamera El Takibi (`H` ile açılır)
- **İşaret parmağı:** İmleç + hover
- **Kısa pinch:** Seç / alt seviyeye gir / boş alana pinch = geri
- **Pinch tut ve sürükle:** Modeli 1:1 çevir (bırakınca atalet)
- **İki el pinch veya yumruk:** Yakınlaş / uzaklaş
- **Açık avuç (600 ms):** Patlat · **Yumruk (600 ms):** Topla
- **`C`:** 5 sn pinch kalibrasyonu *(not: el modunda `C` kalibrasyon başlatır; toplamak için yumruk 600 ms veya `Topla` butonu kullanılır)*

### Meta Quest 3 (WebXR)
- **İşaret parmağı ışını:** Hover (parça vurgusu, world-space etiket, kontrolcü varsa haptic)
- **Kısa pinch (1.5 cm / 3.0 cm) veya Controller Select:** Seç / alt seviyeye gir
- **Pinch tut ve çevir:** Modeli doğrudan döndür (bırakınca atalet)
- **İki el pinch (veya iki Squeeze):** Ölçek (`0.5×–2.0×`) + taşıma
- **İki el açık avuç uzaklaştırma:** Patlat
- **İki el açık avuç birleştirme veya yumruk tutma (600 ms):** Topla

### Geliştirici / Debug Modu (`?debug=1`)
Varsayılan kullanıcı arayüzü sade tutulur. Geliştirici panelleri ve kısayolları yalnızca **`?debug=1`** parametresiyle açılır:
- **`D`:** El takibi debug paneli · **`K`:** İnce el iskeleti · **`R`:** 5 sn el zamanlama kaydı
- **`T`:** Canlı ses ayar paneli (`Ayar Paneli (T)` düğmesi) · **`P`:** 20 sn donanım/efekt karşılaştırma testi

## Otomatik Benchmark (`?bench=1` ve `?scale=`)

- **Masaüstünde:** `B` tuşu veya URL'e **`?bench=1`** ekleyin (3 sn geri sayımla başlar).
- **Quest 3 XR'da:** VR oturumunda model yanındaki world-space **`Benchmark`** düğmesine tıklayın veya **`?bench=1`** ekli URL ile `ENTER VR` yapın.
- **Framebuffer ölçek karşılaştırması:** **`?scale=0.7`**, **`?scale=0.85`** veya **`?scale=1.0`** ile ayrı oturumlar açın (ör. `?bench=1&scale=0.7`). Geçmiş sonuçlar `localStorage`'da (`aloft.benchHistory.v1`) yan yana karşılaştırılır.
- **Ortam derinliği varyantları (`?env=`):** **`?env=a`** (ufuksuz zemin + mesafe sisi + radyal temas gölgesi + dithering'li ışık gradyanı), **`?env=b`** (*varsayılan*, `a` + yavaş toz zerrecikleri) veya **`?env=c`** (`b` + zeminde silik halkalar, opaklık ≤ 0.06). Benchmark raporu `a/b/c` fazlarının kare süresi maliyetini ayrıca karşılaştırır.
- **Rapor paylaşımı:** VR panelinde sıkıştırılmış `base64url` rapor kodu ve **QR kod** gösterilir; masaüstünde **`JSON Kopyala`** / **`JSON İndir`** bulunur.
- **Opsiyonel POST (`VITE_BENCH_ENDPOINT`):** `.env.example` dosyasını `.env` olarak kopyalayıp `VITE_BENCH_ENDPOINT` değerini doldurursanız sonuçlar otomatik `POST` edilir (varsayılan boş/kapalı).

## Okulda Çalıştırma (Plan A ve Plan B)

### Plan A — HTTPS Yayın Linki (Önerilen)
- **Ne zaman:** Okul bilgisayarı internete çıkıyorsa ve **Meta Quest 3** kullanılacaksa.
- **Nasıl:** GitHub Pages yayın linkini (`.github/workflows/pages.yml`) tarayıcıda açın. WebXR (`immersive-vr`) ve kamera izinleri HTTPS üzerinde doğrudan çalışır.
- **Not:** Repo `main` dalına push edildiğinde otomatik derlenip yayınlanır; `vite.config.js` içindeki `base: './'` ayarı sayesinde alt yollarda (`/repo-adi/`) da sorunsuz çalışır.

### Plan B — Taşınabilir USB Paketi (Çevrimdışı Windows)
- **Ne zaman:** Yönetici hakkı yoksa, Node/Python kurulu değilse veya okul ağı kısıtlı/çevrimdışıysa.
- **Nasıl:** `npm run package` ile üretilen (veya GitHub Release'ten indirilen) `release/Aloft-portable-v<sürüm>.zip` dosyasını bir klasöre çıkarıp **`Start-Aloft.bat`** dosyasına çift tıklayın. Kapatmak için **`Stop-Aloft.bat`** kullanın.
- **Önemli:** **Meta Quest 3 için Plan B (USB paketi) DEĞİL, Plan A (HTTPS yayın linki) gerekir.** Quest gözlüğü bu Windows bilgisayardaki `http://localhost` adresine ulaşamaz.
- **Bilinen engeller ve çözümler:**
  - *SmartScreen / "İnternetten indirildi" uyarısı:* Zip'e sağ tık → **Özellikler** → **Engellemeyi kaldır** seçip yeniden çıkarın.
  - *Antivirüs / grup ilkesi engeli:* Zip'i farklı bir klasöre (ör. Masaüstü/Belgeler) çıkarın, BT biriminden izin isteyin veya **Plan A** yayın linkini açın.
  - *Kısıtlı çalıştırma:* Yanındaki `node\node.exe` engellenirse `Start-Aloft.bat` sırayla sistem `node`'u ve `python` (`http.server`, ses sarma sınırlı) dener.

## HTTPS ile Yayınlama ve Quest 3'ten Açma

WebXR ve kamera API'leri yalnızca **HTTPS** veya `localhost` üzerinde çalışır:
- **Cloudflare Pages / Netlify:** Build komutu `npm run build`, çıktı klasörü `dist`.
- **Yerel test (USB `adb reverse`):** `npm run preview` çalıştırıp `adb reverse tcp:5190 tcp:5190` sonrası Quest Browser'da `http://localhost:5190` açın.
- **Quest 3 el takibini açma:** **Ayarlar → Hareket Takibi → El ve Vücut Takibi** seçeneğini etkinleştirip sağ alttaki **`ENTER VR`** düğmesine tıklayın.

## Bilinen Sınırlar

- **Gerçek Quest 3 doğrulaması:** Geliştirme ortamında fiziksel Meta Quest 3 olmadığı için stereoskopik 72/90 Hz performans, foveation etkisi, fiziksel el takibi gecikmesi, 1.5/3 cm pinch hissi, VR etiket okunurluğu, haptic ve Quest Browser streaming ses davranışı yalnızca IWER emülasyonuyla (mantık düzeyinde) doğrulanmıştır.
- **Gerçek kamera / ses:** Kamera el takibi ve Web Audio çıkış kalitesi gerçek donanımda kullanıcı tarafından ayarlanmalıdır (`?debug=1` ile `T` ses paneli, `D` hassasiyet sürgüsü).
- **WASM paketi:** `public/mediapipe/wasm/mask_tracker_wasm_*` dosyaları MediaPipe paketinin dahili bütünlüğü korunarak bırakılmıştır; canlı test olmadan silinmemiştir.
- **Yerel varlıklar ve CDN:** MediaPipe WASM/model (`public/mediapipe/`), ambient ses (`public/audio/ambient.ogg`) ve WebXR kontrolcü profilleri/modelleri (`public/vendor/webxr-input-profiles/`) yerel olarak sunulur; çalışma zamanında harici CDN isteği yapılmaz. (Three.js `three-addons` paketi içinde kullanılmayan varsayılan `cdn.jsdelivr.net` sabit dizeleri bulunur ancak çağrılmaz.)
- **Dinamik yükleme:** `HandInput`, `XRHandInput`, `AutoBenchmark`, `qr`, `PerfBenchmark`, `SoundPanel` ve `GLTFLoader` ihtiyaç anında dinamik yüklenir. `manualChunks` tüm `three/examples/jsm` eklentilerini tek `three-addons` chunk'ında topladığı için `GLTFLoader` bu chunk içinde yer alır.
- **Müzik dosyası:** `public/audio/ambient.ogg` (60 dk 3 sn), süre korunarak Ogg Opus ~48 kbps olarak yeniden kodlanmıştır (sıkıştırıldı). Orijinal dosya yerel `assets/source-audio/` altında tutulur (`.gitignore`). Ses dosyası bulunamazsa uygulama sessizce müziksiz çalışmaya devam eder.

## Lisans ve Atıflar

- **Kaynak kodu (PolyForm Noncommercial 1.0.0):** Bu depoda yer alan Aloft kaynak kodu (ve koddan üretilen yerel geometriler) [`LICENSE`](LICENSE) dosyası kapsamında **PolyForm Noncommercial License 1.0.0** (`PolyForm-Noncommercial-1.0.0`) ile lisanslanmıştır. Kişisel kullanım, okul/eğitim projeleri, araştırma ve ticari olmayan geliştirme/dağıtım serbesttir; **ticari kullanım yasaktır** (ayrı yazılı izin gerekir).
  `Required Notice: Copyright (c) 2026 ehekim (https://github.com/ehekim/aloft)`
- **Müzik (CC BY 4.0):**
  `1h-002 | Lo-Fi Space Ambient — Forgotten Dawn — https://forgottendawn-main.bandcamp.com — CC BY 4.0 — Değişiklik: yeniden kodlandı (sıkıştırıldı, Ogg Opus ~48 kbps)`
  *(Aynı atıf metni `public/audio/CREDITS.md` dosyasında ve uygulama içi "i / Credits" bölümünde de yer alır.)*
- **Üçüncü taraf kütüphaneler ve modeller:**
  - `three` (Three.js) — MIT
  - `@mediapipe/tasks-vision` ve `hand_landmarker.task` — Apache-2.0
  - `qrcode-generator` — MIT
  - `iwer` — MIT *(yalnızca `devDependencies`)*
- **3B modeller (`.glb`):** ESP32 DevKit modeli harici bir `.glb` dosyası değil, Three.js ile koddan (prosedürel) üretilmektedir. Repodaki `public/vendor/webxr-input-profiles/generic-trigger/{left,right,none}.glb` dosyaları ise proje içinde üretilmiş (`generator: "Aloft local WebXR profile generator"`) ~1 KB boyutunda minimal yer tutucu kontrolcü geometrileridir (PolyForm-Noncommercial-1.0.0). Harici üçüncü taraf `.glb` modeli bulunmamaktadır.
