# Aloft — Masaüstü UX Teşhisi (`docs/UX_NOTES.md`)

**Kapsam:** `v1.5.0` (`pre-ux`) masaüstü arayüzünün **1366×768** ve **1920×1080** çözünürlüklerde yerel headless Chrome + CDP ekran görüntüleri (`docs/ux/before-*.png`) ve kod incelemesiyle teşhisi.

## Önce Ekran Görüntüleri
- `1366×768`: [before-1366-landing.png](ux/before-1366-landing.png) · [before-1366-exploded.png](ux/before-1366-exploded.png) · [before-1366-sublevel.png](ux/before-1366-sublevel.png) · [before-1366-lessons.png](ux/before-1366-lessons.png)
- `1920×1080`: [before-1920-landing.png](ux/before-1920-landing.png) · [before-1920-exploded.png](ux/before-1920-exploded.png) · [before-1920-sublevel.png](ux/before-1920-sublevel.png) · [before-1920-lessons.png](ux/before-1920-lessons.png)

## 8 Maddelik Teşhis Listesi

1. **Dersler açıldığında alt HUD gizlenmiyor (`.hud[hidden]` hatası):** `src/style.css` içinde `.hud { display: flex; }` kuralı tarayıcının varsayılan `[hidden]` kuralını ezdiği için `before-1366-lessons.png` görüntüsünde `Patlat | Topla | + | −` ve alt ipucu satırı Dersler ekranında görünmeye devam ediyor.
2. **Dağınık yüzen üst arayüz:** Marka (`Aloft`), konum çubuğu ve durum rozeti sol üstte; `Dersler`, `Sesi aç`, ses ve `i` sağ üstte birbirinden kopuk duruyor. Tek bir net üst çubuk (`Aloft | Keşfet / Dersler | Ses, ?, Hakkında`) eksik.
3. **Küçük ve gizli parçalara doğrudan erişim yok:** `21` parçayı gösteren katlanır bir parça listesi/ağacı olmadığı için `esp32_soc`, `flash_chip`, `crystal_40mhz`, `pwr_led`, `gpio2_led` gibi küçük/iç parçalara ulaşmak yalnızca 3B sahnede tıklamaya kalıyor.
4. **İlk açılışta tıklanabilirlik ve eylem daveti belirsiz:** Kullanıcı ilk bakışta parçaların üzerine gelinebileceğini ve alt seviyelere inilebileceğini göremiyor. Alt kısımdaki `11px` düşük kontrastlı ipucu satırı kolayca gözden kaçıyor; kısa bir ilk ziyaret daveti ve `?` yardım penceresi gerekli.
5. **Ana eylem çubuğunda gereksiz tekrar ve eksik sıfırlama:** Altta `Patlat` ve `Topla` yan yana duruyor (biri pasif gri); tek bir akıllı `Patlat`/`Topla` düğmesi, yanında `Görünümü sıfırla` ve daha küçük ikincil `+/−` düğmeleri daha anlaşılır.
6. **Dersler ↔ Keşfet geçişi tutarsız:** `Dersler` ayrı bir üst çubuk açarak `Aloft` başlığını gizliyor ve sağdaki `"Sahneye dön"` düğmesi `"Keşfet"` sekmesiyle aynı gezinme dilini paylaşmıyor.
7. **Tipografi, kontrast ve klavye odak eksikliği:** Çok sayıda `10–11.5px` yazı boyutu (`12–13px` altı), kırık beyaz zeminde silik `Aloft` ikonu, dar bilgi kartı (`240px`) ve sıfır `:focus-visible` halkası okunabilirliği ve klavye kullanımını zayıflatıyor.
8. **Dar ekran (`<= 800px`) düzeni eksik:** Küçük pencerelerde parça listesi için alt çekmece (bottom sheet) ve üst çubuk sıkıştırma kuralları tanımlı değil; öğelerin üst üste binme riski var.

## Başlangıç Ölçümleri (`v1.5.0`)
- **`dist/assets/index-*.js`:** `125.52 kB` (`gzip: 40.62 kB`)
- **`dist/assets/index-*.css`:** `16.37 kB` (`gzip: 3.79 kB`)
- **SwiftShader başlangıç süresi:** `1366×768`: `5318 ms` · `1920×1080`: `4879 ms`
