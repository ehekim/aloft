# Aloft Başlatıcı — Kısayol, Güncelleme ve Sorun Giderme

## Kısayolu Yeniden Oluşturma
Masaüstündeki **Aloft** kısayolu silinirse veya proje başka bir klasöre taşınırsa PowerShell'de şu komutu çalıştırın:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "<proje-klasörü>\launcher\install-shortcut.ps1"
```

*(Not: Klasörü başka bir konuma taşırsanız veya yeniden adlandırırsanız yukarıdaki scripti yeni klasörden tekrar çalıştırmanız yeterlidir.)*

## Güncelleme Nasıl Geliyor?
Her açılışta (`Aloft` kısayoluna çift tıkladığınızda) [aloft-launch.ps1](aloft-launch.ps1) arka planda otomatik olarak `npm.cmd run build` çalıştırır. Böylece kodda yapılan tüm değişiklikler **bir sonraki açılışta otomatik olarak** uygulamaya yansır.

- Eğer yeni derleme başarısız olursa ve önceki `dist/` klasörü mevcutsa uyarı penceresi gösterilerek eski sürüm açılır.
- `dist/` klasörü hiç yoksa hata penceresi gösterilir ve başlatma durur.

## İkonu Değiştirme
- Kaynak görsel: `assets/branding/aloft_icon.jpeg` (etiketli sürüm: `assets/branding/aloft_labeled_icon.jpeg`)
- Kısayolda kullanılan çoklu boyutlu ikon (`16 / 24 / 32 / 48 / 64 / 128 / 256`): `assets/branding/aloft.ico` (yedek yol: `launcher/aloft.ico`)
- İkonu değiştirmek için `assets/branding/aloft_icon.jpeg` dosyasını güncelleyip `node scripts/generate-icons.mjs` çalıştırın, ardından `install-shortcut.ps1` script'ini tekrar çalıştırın (gerekirse Explorer ikon önbelleğini yenilemek için `ie4uinit.exe -show` çalıştırın).

## Sorun Giderme
- **Günlük dosyası**: Tüm açılış, derleme, sunucu ve kapatma adımları `launcher/launcher.log` dosyasına tarih/saatle yazılır. (Bu dosya `.gitignore`'dadır.)
- **Port 5190 dolu hatası**:
  - Portu önceki bir `Aloft` (veya eski `Anatome`) preview sunucusu tutuyorsa başlatıcı onu otomatik kapatıp yeniden başlatır.
  - Başka bir uygulama `5190` portunu kullanıyorsa başlatıcı güvenlik amacıyla durur ve uyarı gösterir; o uygulamayı kapatıp tekrar deneyin.
- **Ayrı profil ve ayar kalıcılığı**: Uygulama Chrome'u ayrı bir profilde (`%LOCALAPPDATA%\Aloft\profile`) ve sabit origin'de (`http://localhost:5190`) açar. Ses tercihleri, ders ilerlemesi ve benchmark geçmişi (`localStorage`) bu profilde kalıcı olarak hatırlanır.
- **Tarayıcı seçimi**: Başlatıcı Chrome'u sırasıyla `Program Files`, `Program Files (x86)` ve `%LOCALAPPDATA%` altında arar. Bulamazsa otomatik olarak Edge'e (`msedge.exe --app=...`) düşer.
- **Pencere kapanınca sunucu**: Chrome/Edge uygulama penceresi kapandığında arka plandaki `preview` sunucusu ve alt `node` süreçleri `taskkill /T /F` ile tamamen sonlandırılır; yetim süreç kalmaz.
