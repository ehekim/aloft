# Aloft — ESP32 exploded view

Three.js + Vite tabanlı, masaüstünde **fare + klavye + dersler**, sanal gerçeklikte ise **Meta Quest 3 WebXR el takibi** destekli interaktif ESP32 DevKit patlatılmış görünüm (exploded-view) uygulaması.

## Özellikler

- **Stüdyo 3B sahne:** Kırık beyaz `#F2F0EB` ufuksuz zemin, radyal temas gölgesi, toz zerrecikleri, PBR malzemeler ve prosedürel PCB serigrafisi.
- **Masaüstü gezinme ve UX (`v1.6.0`):** Tek üst çubuk (`Aloft | Keşfet / Dersler | Ses, ?, Hakkında`), klavyeyle gezilebilir 21 parçalık katlanır sol liste (dar ekranda alt çekmece), tek `Patlat`/`Topla` eylemi ve `Görünümü sıfırla`.
- **Doğrulanmış sade tanımlar:** `parts.json` (21 parça) ve `terimler.json` (28 terim) sade Türkçe + İngilizce karşılıkla yenilendi; teknik iddialar `docs/CONTENT_REVIEW.md` içinde datasheet'lerle güncellendi.
- **Erişilebilirlik ve önce/sonra kanıt:** Tutarlı cam panel sistemi, `:focus-visible` halkaları, `prefers-reduced-motion` desteği ve `docs/ux/` ekran görüntüleri eklendi.
- **Hiyerarşik patlatma:** Durum makinesi (`COLLAPSED` / `EXPLODING` / `EXPLODED` / `COLLAPSING`), alt seviyelere giriş/çıkış ve ekran/açısal kararlı hover bilgi kartları.
- **Girdi katmanı ayrımı:** Aynı arayüzü paylaşan `MouseInput` (masaüstü) ve `XRHandInput` (Meta Quest 3 WebXR el takibi ve kontrolcü).
- **Web Audio ses sistemi:** Streaming `ambient.ogg` drone + prosedürel mekanik efektler (ducking, reverb, sahneye göre filtre nefes alışı).
- **Adaptif kalite & yerleşik benchmark:** Histerezisli FPS koruması, `?bench=1` / `?scale=` otomatik benchmark, QR kodlu rapor paylaşımı ve IWER emülasyon testleri.
- **Dersler sekmesi (15 dk örnekleme modu):** Aloft Gerçekliği içinde 4 bloklu (`sezgi`, `etkilesim_ariza`, `kisa_ornekleme`, `kontrol`) ders akışı; her ders ayrı lazy chunk olarak yüklenir, 11 interaktif widget ve tıklanabilir sözlük içerir.

## Kurulum ve Çalıştırma

```bash
npm install
npm run dev
```

Tüm doğrulamaları tek komutla çalıştırmak için:

```bash
npm run check
```

(`npm run check` = `lint` + `build` + `test:core` + `test:hover` + `test:lessons` + `test:xr`)

> **Ses dosyası notu:** Arka plan müziği (`public/audio/ambient.ogg`, Ogg Opus ~48 kbps) CC BY 4.0 kapsamında yeniden kodlanarak repoya dahil edilmiştir; ayrıntılar için `public/audio/CREDITS.md` dosyasına bakın. Orijinal kaynak yerel `assets/source-audio/` altında tutulur (`.gitignore`).

## Kontroller

### Masaüstü (Fare + Klavye)
- **Sürükle / Tekerlek:** Döndür ve yakınlaş
- **Tık:** Alt seviyeye gir / boş alana tıkla: geri
- **`E` / `C`:** Patlat / Topla · **`Esc`:** Geri
- **`M`:** Ses kapat/aç
- **`B`:** Otomatik benchmark başlat

### Meta Quest 3 (WebXR)
- **Hedef ışını (`targetRaySpace`):** Varsayılan omuzdan türetilen kararlı ışın; hover'da ince çizgi belirginleşir, world-space etiket açılır ve kontrolcü varsa haptic tetiklenir. (`rayMode: 'index'` yedek seçenektir.)
- **Yerel seçim (`selectstart` / `selectend`):** Sistem seviyesinde filtrelenmiş kısa pinch veya Controller Select = seç / alt seviyeye gir. (`selectionMode: 'joint'` ile 1.5 / 3.0 cm eklem mesafesi yedek veya benchmark karşılaştırması için kullanılabilir.)
- **Pinch tut ve çevir:** Modeli doğrudan döndür (bırakınca akıcı atalet).
- **İki el pinch (veya iki Squeeze):** Ölçek (`0.5×–2.0×`) + taşıma.
- **İki el açık avuç uzaklaştırma:** Patlat.
- **İki el açık avuç birleştirme veya yumruk tutma (600 ms):** Topla. *(Tut-çevir veya ölçekleme sonrası **400 ms cooldown** uygulanır; yanlış tetikleme engellenir.)*

### Geliştirici / Debug Modu (`?debug=1`)
Varsayılan kullanıcı arayüzü sade tutulur. Geliştirici panelleri ve kısayolları yalnızca **`?debug=1`** parametresiyle açılır:
- **`T`:** Canlı ses ayar paneli (`Ayar Paneli (T)` düğmesi) · **`P`:** Masaüstü donanım/efekt karşılaştırma testi

## Otomatik Benchmark (`?bench=1` ve `?scale=`)

- **Masaüstünde:** `B` tuşu veya URL'e **`?bench=1`** ekleyin (3 sn geri sayımla başlar). Fazlar: sakin, patlamış, `pixelRatio 1.0/0.75`, ortam varyantları `a/b/c`.
- **Quest 3 XR'da:** VR oturumunda model yanındaki world-space **`Benchmark`** düğmesine tıklayın veya **`?bench=1`** ekli URL ile `ENTER VR` yapın. Fazlar: sakin, patlamış, tüm etiketler, iki el + eklem küreleri, foveation `0/0.5/1.0`, `72/90 Hz`, ortam `a/b/c` ve 15 sn el hassasiyet testi (özel 1.5/3 cm vs yerel `selectstart`/`selectend`, işaret ucu vs `targetRaySpace`).
- **Framebuffer ölçek karşılaştırması:** **`?scale=0.7`**, **`?scale=0.85`** veya **`?scale=1.0`** ile ayrı oturumlar açın (ör. `?bench=1&scale=0.7`). Geçmiş sonuçlar `localStorage`'da (`aloft.benchHistory.v1`) yan yana karşılaştırılır.
- **Ortam derinliği varyantları (`?env=`):** **`?env=a`** (ufuksuz zemin + mesafe sisi + radyal temas gölgesi + dithering'li ışık gradyanı), **`?env=b`** (*varsayılan*, `a` + yavaş toz zerrecikleri) veya **`?env=c`** (`b` + zeminde silik halkalar, opaklık ≤ 0.06).
- **Rapor paylaşımı:** VR panelinde sıkıştırılmış `base64url` rapor kodu ve **QR kod** gösterilir; masaüstünde **`JSON Kopyala`** / **`JSON İndir`** bulunur.
- **Opsiyonel POST (`VITE_BENCH_ENDPOINT`):** `.env.example` dosyasını `.env` olarak kopyalayıp `VITE_BENCH_ENDPOINT` değerini doldurursanız sonuçlar otomatik `POST` edilir (varsayılan boş/kapalı).

## Okulda Çalıştırma (Plan A ve Plan B)

### Plan A — HTTPS Yayın Linki (Önerilen)
- **Ne zaman:** Okul bilgisayarı internete çıkıyorsa ve **Meta Quest 3** kullanılacaksa.
- **Nasıl:** GitHub Pages yayın linkini (`.github/workflows/pages.yml`) tarayıcıda açın. WebXR (`immersive-vr`) HTTPS üzerinde doğrudan çalışır.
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

WebXR API'leri yalnızca **HTTPS** veya `localhost` üzerinde çalışır:
- **Cloudflare Pages / Netlify:** Build komutu `npm run build`, çıktı klasörü `dist`.
- **Yerel test (USB `adb reverse`):** `npm run preview` çalıştırıp `adb reverse tcp:5190 tcp:5190` sonrası Quest Browser'da `http://localhost:5190` açın.
- **Quest 3 el takibini açma:** **Ayarlar → Hareket Takibi → El ve Vücut Takibi** seçeneğini etkinleştirip sağ alttaki **`ENTER VR`** düğmesine tıklayın.

## Bilinen Sınırlar

- **Gerçek Quest 3 doğrulaması:** Geliştirme ortamında fiziksel Meta Quest 3 olmadığı için stereoskopik 72/90 Hz performans, foveation etkisi, yerel `selectstart`/`selectend` ve `targetRaySpace` hissi, VR etiket okunurluğu, haptic ve Quest Browser streaming ses davranışı yalnızca IWER emülasyonuyla (mantık düzeyinde) doğrulanmıştır.
- **Ses çıkışı:** Web Audio çıkış kalitesi gerçek donanımda kullanıcı tarafından ayarlanmalıdır (`?debug=1` ile `T` ses paneli).
- **Yerel varlıklar ve CDN:** Ambient ses (`public/audio/ambient.ogg`) ve WebXR kontrolcü profilleri/modelleri (`public/vendor/webxr-input-profiles/`) yerel olarak sunulur; çalışma zamanında harici CDN isteği yapılmaz. (Three.js `three-addons` paketi içinde kullanılmayan varsayılan `cdn.jsdelivr.net` sabit dizeleri bulunur ancak çağrılmaz.)
- **Dinamik yükleme:** `XRHandInput`, `AutoBenchmark`, `qr`, `PerfBenchmark`, `SoundPanel` ve Dersler (ders başına ayrı `lesson-0..3` chunk'ı) ihtiyaç anında dinamik yüklenir.
- **Müzik dosyası:** `public/audio/ambient.ogg` (60 dk 3 sn), süre korunarak Ogg Opus ~48 kbps olarak yeniden kodlanmıştır (sıkıştırıldı). Orijinal dosya yerel `assets/source-audio/` altında tutulur (`.gitignore`). Ses dosyası bulunamazsa uygulama sessizce müziksiz çalışmaya devam eder.

## Lisans ve Atıflar

- **Kaynak kodu (MIT):** Bu depoda yer alan Aloft kaynak kodu [`LICENSE`](LICENSE) dosyası kapsamında **MIT Lisansı** (`Copyright (c) 2026 ehekim`) ile lisanslanmıştır. MIT lisansı yalnızca proje kaynak kodunu kapsar.
- **Müzik (CC BY 4.0):**
  `1h-002 | Lo-Fi Space Ambient — Forgotten Dawn — https://forgottendawn-main.bandcamp.com — CC BY 4.0 — Değişiklik: yeniden kodlandı (sıkıştırıldı, Ogg Opus ~48 kbps)`
  *(Aynı atıf metni `public/audio/CREDITS.md` dosyasında ve uygulama içi "i / Credits" bölümünde de yer alır.)*
- **Üçüncü taraf kütüphaneler ve modeller:**
  - `three` (Three.js) — MIT
  - `qrcode-generator` — MIT
  - `iwer` — MIT *(yalnızca `devDependencies`)*
- **3B modeller (`.glb`):** ESP32 DevKit modeli harici bir `.glb` dosyası değil, Three.js ile koddan (prosedürel) üretilmektedir. Repodaki `public/vendor/webxr-input-profiles/generic-trigger/{left,right,none}.glb` dosyaları ise proje içinde üretilmiş (`generator: "Aloft local WebXR profile generator"`) ~1 KB boyutunda minimal yer tutucu kontrolcü geometrileridir. Harici üçüncü taraf `.glb` modeli bulunmamaktadır.
