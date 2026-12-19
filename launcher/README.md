# Anatome Başlatıcı — Kısayol, Güncelleme ve Sorun Giderme

## Kısayolu Yeniden Oluşturma
Masaüstündeki **Anatome** kısayolu silinirse veya proje başka bir klasöre taşınırsa PowerShell'de şu komutu çalıştırın:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "C:\Users\<kullanici>\Documents\Anatome\launcher\install-shortcut.ps1"
```

## Güncelleme Nasıl Geliyor?
Her açılışta (`Anatome` kısayoluna çift tıkladığınızda) [anatome-launch.ps1](anatome-launch.ps1) arka planda otomatik olarak `npm.cmd run build` çalıştırır. Böylece kodda yapılan tüm değişiklikler **bir sonraki açılışta otomatik olarak** uygulamaya yansır.

- Eğer yeni derleme başarısız olursa ve önceki `dist/` klasörü mevcutsa uyarı penceresi gösterilerek eski sürüm açılır.
- `dist/` klasörü hiç yoksa hata penceresi gösterilir ve başlatma durur.

## İkonu Değiştirme
- Vektör kaynak dosya: `launcher/anatome.svg`
- Kısayolda kullanılan çoklu boyutlu ikon (`16 / 32 / 48 / 256`): `launcher/anatome.ico`
- İkonu değiştirmek için yeni `.ico` dosyanızı `launcher/anatome.ico` olarak kaydedip `install-shortcut.ps1` script'ini tekrar çalıştırın (gerekirse Explorer ikon önbelleğini yenilemek için masaüstünde `F5` yapın).

## Sorun Giderme
- **Günlük dosyası**: Tüm açılış, derleme, sunucu ve kapatma adımları `launcher/launcher.log` dosyasına tarih/saatle yazılır. (Bu dosya `.gitignore`'dadır.)
- **Port 5190 dolu hatası**:
  - Portu önceki bir `Anatome` preview sunucusu tutuyorsa başlatıcı onu otomatik kapatıp yeniden başlatır.
  - Başka bir uygulama `5190` portunu kullanıyorsa başlatıcı güvenlik amacıyla durur ve uyarı gösterir; o uygulamayı kapatıp tekrar deneyin.
- **Kamera izni**: Uygulama Chrome'u ayrı bir profilde (`%LOCALAPPDATA%\Anatome\profile`) ve sabit origin'de (`http://localhost:5190`) açar. İlk açılışta verdiğiniz kamera izni bu profilde kalıcı olarak hatırlanır.
- **Tarayıcı seçimi**: Başlatıcı Chrome'u sırasıyla `Program Files`, `Program Files (x86)` ve `%LOCALAPPDATA%` altında arar. Bulamazsa otomatik olarak Edge'e (`msedge.exe --app=...`) düşer.
- **Pencere kapanınca sunucu**: Chrome/Edge uygulama penceresi kapandığında arka plandaki `preview` sunucusu ve alt `node` süreçleri `taskkill /T /F` ile tamamen sonlandırılır; yetim süreç kalmaz.
