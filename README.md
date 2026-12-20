# Aloft — ESP32 exploded view

Three.js + Vite tabanlı, fare, kamera el takibi (MediaPipe) ve **WebXR (Meta Quest 3 el takibi)** destekli ESP32 DevKit patlatma (exploded-view) uygulaması.

## Kurulum ve Çalıştırma

```bash
npm install
npm run dev
```

Üretim derlemesi:

```bash
npm run build
npm run preview
```

WebXR (IWER emülasyon) testi:

```bash
npm run test:xr
```

> **Ses dosyası notu:** Arka plan müziği (`public/audio/ambient.ogg`) repoya dahil değildir. Ayrıntılar için `public/audio/CREDITS.md` dosyasına bakın.

---

## HTTPS ile Yayınlama (Quest 3 için zorunlu)

WebXR ve kamera API'leri yalnızca **HTTPS** (veya `localhost`) üzerinde çalışır.

### Seçenek 1 — Cloudflare Pages (önerilen)
1. Depoyu GitHub'a yükleyin.
2. Cloudflare Dashboard → **Pages → Create a project**.
3. Build komutu: `npm run build`, Çıktı klasörü: `dist`.
4. Yayınlanan `https://...pages.dev` adresini Quest 3'ten açın.

### Seçenek 2 — Netlify
1. `dist/` klasörünü [Netlify Drop](https://app.netlify.com/drop) üzerine sürükleyin veya Git deposunu bağlayın.
2. Build komutu: `npm run build`, Publish directory: `dist`.

### Seçenek 3 — GitHub Pages
- `vite.config.js` içine `base: '/<repo-adi>/'` ekleyip `dist/` çıktısını GitHub Actions ile yayınlayın.

### Seçenek 4 — Yerel geliştirme (USB ile `adb reverse`)
Quest 3'ü USB ile bilgisayara bağlayıp port yönlendirerek `localhost` üzerinden HTTPS olmadan test edebilirsiniz:

```bash
npm run preview
adb reverse tcp:5190 tcp:5190
```

Ardından Quest Browser'da `http://localhost:5190` adresini açın.

---

## Meta Quest 3'ten Açma

1. Quest 3'te **Meta Quest Browser** uygulamasını açın.
2. Yukarıdaki HTTPS adresine (veya `adb reverse` ile `http://localhost:5190` adresine) gidin.
3. Sağ alt köşedeki **`ENTER VR`** butonuna tıklayın (bu tıklama aynı zamanda Web Audio ses sistemini başlatır).
4. Model masa üstü ölçeğinde (~35 cm), göz hizasının biraz altında ~70 cm önünüzde açılır.

## Quest 3'te El Takibini Açma

1. Quest menüsünden **Ayarlar (Settings)** → **Hareket Takibi (Movement Tracking)** bölümüne gidin.
2. **El ve Vücut Takibi (Hand and Body Tracking)** seçeneğini açın.
3. İsterseniz **Kontrolcüler ve eller arasında otomatik geçiş (Auto switch)** seçeneğini etkinleştirin.
4. Tarayıcıda ilk kez girdiğinizde el takibi iznini onaylayın.

---

## Kontroller

### Masaüstü (Fare)
- **Sürükle / Tekerlek:** Döndür ve yakınlaş
- **Tık:** Alt seviyeye gir / boş alana tıkla: geri
- **`E` / `C`:** Patlat / Topla · **`Esc`:** Geri
- **`H`:** Kamera el takibi aç/kapa
- **`K`:** El iskeleti · **`R`:** 5 sn el zamanlama kaydı · **`D`:** El debug paneli
- **`M`:** Ses kapat/aç · **`T`:** Canlı ses ayar paneli
- **`P`:** 20 sn yerleşik performans testi

### WebXR (Meta Quest 3)
- **İşaret parmağı ışını:** Hover (parça vurgusu + world-space bilgi kartı + kontrolcü varsa kısa haptic)
- **Kısa pinch (1.5 cm kapanış / 3.0 cm açılış) veya Controller Select:** Parçayı seç / alt seviyeye gir
- **Pinch tut ve çevir:** Modelin dönüşünü elinizle doğrudan kontrol edin (bırakınca ataletle sönümlenir)
- **İki el pinch (veya iki Controller Squeeze):** Eller arası mesafe ile ölçekleme (`0.5×` – `2.0×`) ve orta nokta ile taşıma
- **İki el açık avuç uzaklaştırma:** Patlat
- **İki el açık avuç birleştirme veya yumruk tutma (~600 ms):** Topla

---

## Otomatik Benchmark (Masaüstü + Quest 3 XR)

Uygulama kendi kendine çalışan fazlı benchmark ve el hassasiyet testi içerir:

- **Masaüstünde başlatma:** `B` tuşuna basın veya URL'e **`?bench=1`** ekleyin (3 sn geri sayımla başlar).
- **Quest 3 XR'da başlatma:** VR oturumunda model yanındaki world-space **`Benchmark`** düğmesine ışın/pinch ile tıklayın veya **`?bench=1`** eklenmiş adresten `ENTER VR` ile girin (kullanıcı jestiyle ses/XR izni otomatik alınır).
- **Framebuffer ölçek karşılaştırması:** XR oturumu açıkken değişmediği için oturum öncesi **`?scale=0.7`**, **`?scale=0.85`** veya **`?scale=1.0`** parametresiyle ayrı oturumlar açın (ör. `?bench=1&scale=0.7`). Sonuçlar `localStorage` geçmişinde saklanır ve yan yana karşılaştırma tablosunda gösterilir.
- **Sonucu okuma:** En üstteki karne (`72 fps stabil / sınırda / zayıf`), baskın darboğaz (`CPU / GPU / Etiketler / Eller`), önerilen ayar kombinasyonu ve 15 sn el testi (`1.5/3 cm` özel pinch vs yerel `selectstart/end`, `indexTipRay` vs `targetRaySpace` ışın titremesi) otomatik özetlenir. VR panelinde çıkan **QR kodu** telefonunuzla okutup sıkıştırılmış `base64url` rapor kodunu kopyalayabilir, masaüstünde ise **`JSON Kopyala`** veya **`JSON İndir`** düğmelerini kullanabilirsiniz.

### İsteğe Bağlı Otomatik Rapor Gönderimi (`VITE_BENCH_ENDPOINT`)

Varsayılan olarak kapalıdır. Build öncesinde `.env` dosyanıza `VITE_BENCH_ENDPOINT=https://sunucunuz/bench` eklerseniz (veya ortam değişkeni olarak verirseniz) benchmark bittiğinde `{ reportCode, report }` JSON gövdesi bu adrese HTTP `POST` ile gönderilir; gönderim hatası arayüzü kesintiye uğratmaz.
