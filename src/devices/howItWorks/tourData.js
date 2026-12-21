/**
 * Aloft — "Nasıl Çalışır?" Rehberli Tur, Blok Şema ve Kontrol Verisi
 *
 * Tüm cihazlar tipik ve temsili kabul edilir; yalnızca kaynaklı teknik
 * ifadeler kullanılır, kesin olmayan değerlerde "genelde" dili tercih edilir.
 */

export const HOW_IT_WORKS_DATA = {
  esp32: {
    ad: 'ESP32 DevKit',
    diagramBlocks: [
      { id: 'usb_port', label: 'USB 5 V', role: 'guc' },
      { id: 'voltage_regulator', label: 'Regülatör 3.3 V', role: 'guc' },
      { id: 'main_module', label: 'Ana Modül', role: 'islem' },
      { id: 'status_led', label: 'Durum LED', role: 'cikis' }
    ],
    steps: [
      {
        title: '1. Güç girişi',
        body: 'USB portu bilgisayardan veya adaptörden genelde 5 V doğru akım alır.',
        why: 'Aynı kablo hem enerji taşır hem de program yükleme hattını sağlar.',
        partId: 'usb_port',
        explode: false
      },
      {
        title: '2. Gerilim düşürme',
        body: 'Voltaj regülatörü 5 V girişi mikrodenetleyicinin kullandığı 3.3 V seviyesine düşürür.',
        why: 'İşlemci pinleri doğrudan 5 V gerilime dayanıklı değildir; düşürme koruma sağlar.',
        partId: 'voltage_regulator',
        explode: true
      },
      {
        title: '3. Seri veri köprüsü',
        body: 'USB-UART çipi bilgisayardaki USB mesajlarını kartın anlayacağı seri sinyale çevirir.',
        why: 'Bu köprü sayesinde ek programlayıcı gerekmeden kod yüklenebilir.',
        partId: 'usb_uart',
        explode: true
      },
      {
        title: '4. İşlemci ve bellek',
        body: 'Ana modül içinde işlemci, kalıcı flash bellek, kristal ve PCB anten bir arada bulunur.',
        why: 'Metal koruma kapağı radyo devresini dış gürültüden yalıtmaya yardımcı olur.',
        partId: 'main_module',
        explode: true
      },
      {
        title: '5. Çıkış ve durum göstergesi',
        body: 'İşlemci pinleri uygun seri direnç üzerinden durum LED’ini yakıp söndürebilir.',
        why: 'Direnç olmadan LED içinden aşırı akım geçerek hem LED’e hem pine zarar verebilir.',
        partId: 'status_led',
        explode: true,
        signalPathIndex: 0
      }
    ],
    quizzes: [
      {
        q: 'ESP32 geliştirme kartında voltaj regülatörünün temel görevi nedir?',
        options: [
          'Radyo sinyalini güçlendirmek',
          '5 V girişi işlemci için 3.3 V seviyesine düşürmek',
          'Program kodunu kalıcı olarak saklamak'
        ],
        answerIdx: 1,
        explain: 'Lineer regülatör genelde 5 V USB gerilimini düşürerek 3.3 V lojik beslemesi üretir.'
      },
      {
        q: 'Metal koruma kapağının (shield can) ana modülde bulunmasının sebebi nedir?',
        options: [
          'Sadece kartı ağırlaştırmak',
          'Radyo devresini elektromanyetik parazitlerden korumak',
          'Pin sayısını artırmak'
        ],
        answerIdx: 1,
        explain: 'EMI kapağı dış gürültünün içeri girmesini ve iç gürültünün dışarı yayılmasını azaltır.'
      },
      {
        q: 'Elektrik kesildiğinde yüklenen program nerede saklanır?',
        options: ['Kristal osilatörde', 'SPI Flash bellekte', 'USB konnektöründe'],
        answerIdx: 1,
        explain: 'Flash bellek kalıcıdır; güç kesilse de program kodunu ve ayarları korur.'
      }
    ],
    calcTemplateId: 'el4_lin_reg_heat'
  },

  'rc-car': {
    ad: 'RC Araba',
    diagramBlocks: [
      { id: 'rc_antenna', label: 'Anten', role: 'giris' },
      { id: 'rc_receiver_ic', label: 'Alıcı', role: 'islem' },
      { id: 'rc_mcu_ic', label: 'MCU', role: 'islem' },
      { id: 'rc_hbridge_ic', label: 'H-Köprü', role: 'guc' },
      { id: 'rc_motor_l', label: 'Motorlar', role: 'cikis' }
    ],
    steps: [
      {
        title: '1. Dış gövde ve şasi',
        body: 'Üst gövde kabuğu devreyi korur; alt şasi pilleri, motorları ve kartı taşır.',
        why: 'Mekanik yükün kart yerine şasiye binmesi lehim ve kablo arızalarını azaltır.',
        partId: 'rc_body_shell',
        explode: true
      },
      {
        title: '2. Radyo sinyalini yakalama',
        body: 'Alıcı anten havadaki zayıf radyo dalgasını alıcı çipe ulaştırır.',
        why: 'Yalnızca metal gövde dışında açıkta duran anten daha rahat sinyal yakalar.',
        partId: 'rc_antenna',
        explode: true
      },
      {
        title: '3. Komut çözme',
        body: 'Mikrodenetleyici alıcıdan gelen dijital veriyi sol ve sağ motor hızlarına dönüştürür.',
        why: 'Geçersiz paketleri eleyip bağlantı koparsa motorları durdurmak güvenli davranıştır.',
        partId: 'rc_control_board',
        explode: true
      },
      {
        title: '4. H-köprü ile güç sürme',
        body: 'H-köprü sürücü pilden gelen akımı istenen yönde motorlara aktarır.',
        why: 'İşlemci pinleri motorun ihtiyaç duyduğu akımı doğrudan veremez.',
        partId: 'rc_battery_pack',
        explode: true
      },
      {
        title: '5. Dişli kutusu ve tank dönüşü',
        body: 'Dişli kutusu motor devrini düşürüp torku artırır; sol ve sağ hız farkı dönüş sağlar.',
        why: 'Ayrı bir direksiyon servosu gerekmeden basit bir şasiyle yerinde dönüş yapılabilir.',
        partId: 'rc_drive_left',
        explode: true,
        signalPathIndex: 0
      }
    ],
    quizzes: [
      {
        q: 'Tank tipi iki motorlu RC araba nasıl dönüş yapar?',
        options: [
          'Yalnızca arka farları yakarak',
          'Sol ve sağ motorlara farklı hız veya yön vererek',
          'Anten boyunu uzatarak'
        ],
        answerIdx: 1,
        explain: 'Sol ve sağ tekerlekler farklı hızda veya ters yönde dönerek direksiyon işlevi görür.'
      },
      {
        q: 'Motor ile tekerlek arasına neden dişli kutusu konur?',
        options: [
          'Motor devrini düşürüp döndürme kuvvetini (torku) artırmak için',
          'Pil gerilimini yükseltmek için',
          'Radyo frekansını ayarlamak için'
        ],
        answerIdx: 0,
        explain: 'Küçük DC motorlar yüksek devirde ama düşük torkta döner; redüktör hareketi kullanılabilir kılar.'
      },
      {
        q: 'Mikrodenetleyici motoru doğrudan değil de neden H-köprü ile sürer?',
        options: [
          'H-köprü anten görevi gördüğü için',
          'İşlemci pinleri motor akımına dayanamayacağı ve yön değiştirme gerektiği için',
          'Pili şarj etmek için'
        ],
        answerIdx: 1,
        explain: 'H-köprü yüksek akımı pilden taşır ve motor uçlarındaki kutupları güvenle ters çevirir.'
      }
    ],
    calcTemplateId: 'el6_pwm_avg'
  },

  'rc-remote': {
    ad: 'RC Kumanda',
    diagramBlocks: [
      { id: 'rem_joy_left', label: 'Joystick', role: 'giris' },
      { id: 'rem_mcu_ic', label: 'ADC + MCU', role: 'islem' },
      { id: 'rem_tx_module', label: 'Verici', role: 'islem' },
      { id: 'rem_antenna', label: 'Anten', role: 'cikis' }
    ],
    steps: [
      {
        title: '1. Joystick mekaniği',
        body: 'Her joystick kolu bir gimbal mafsalı, merkezleme yayı ve iki potansiyometre içerir.',
        why: 'Yay parmak bırakıldığında kolu güvenli orta konuma geri toplar.',
        partId: 'rem_joy_left',
        explode: true
      },
      {
        title: '2. Analog gerilim üretimi',
        body: 'Kol hareket ettikçe potansiyometre orta ucundaki gerilim kademesiz değişir.',
        why: 'Bu yöntem yalnızca açık-kapalı tuşlara göre daha yumuşak hız kontrolü sağlar.',
        partId: 'rem_joy_right',
        explode: true
      },
      {
        title: '3. ADC ile sayısallaştırma',
        body: 'Mikrodenetleyici analog gerilimleri ADC birimiyle sayısal değerlere çevirir.',
        why: 'Sayısal veri paketlenip hata denetimi eklenerek radyo hattında daha güvenilir taşınır.',
        partId: 'rem_mcu_ic',
        explode: true
      },
      {
        title: '4. Radyo modülasyonu',
        body: 'Verici modül dijital paketleri yüksek frekanslı taşıyıcı dalgaya bindirir.',
        why: 'Aynı anda çalışan başka cihazlarla karışmaması için genelde adres/kanal bilgisi eklenir.',
        partId: 'rem_tx_module',
        explode: true
      },
      {
        title: '5. Havaya yayılım',
        body: 'Anten verici enerjisini elektromanyetik dalga olarak çevreye yayar.',
        why: 'Düşük güçlü kumanda elektronikleri genelde küçük pil grubuyla uzun süre çalışır.',
        partId: 'rem_antenna',
        explode: true,
        signalPathIndex: 0
      }
    ],
    quizzes: [
      {
        q: 'Joystick içindeki potansiyometrenin görevi nedir?',
        options: [
          'Radyo dalgası yaymak',
          'Mekanik eğimi değişken analog gerilime dönüştürmek',
          'Pilleri korumak'
        ],
        answerIdx: 1,
        explain: 'Ayarlı direnç gerilim bölücü gibi çalışarak kolun konumunu gerilimle ifade eder.'
      },
      {
        q: 'Kumandadaki ADC birimi ne işe yarar?',
        options: [
          'Analog gerilimi sayısal değere çevirir',
          'Anten boyunu ayarlar',
          'LED rengini değiştirir'
        ],
        answerIdx: 0,
        explain: 'Analog-dijital dönüştürücü (ADC), sürekli gerilim seviyesini işlemcinin okuyacağı sayıya çevirir.'
      },
      {
        q: 'Merkezleme yayının pratik faydası nedir?',
        options: [
          'Radyo menzilini artırmak',
          'El bırakıldığında kolu durma/orta konuma döndürmek',
          'Kasa ısısını düşürmek'
        ],
        answerIdx: 1,
        explain: 'Yay olmadan kullanıcı bıraksa bile komut takılı kalır ve araç durmaz.'
      }
    ],
    calcTemplateId: 'el5_adc_lsb'
  },

  'car-remote': {
    ad: 'Araba + Kumanda',
    diagramBlocks: [
      { id: 'rem_joy_left', label: 'Joystick', role: 'giris' },
      { id: 'rem_tx_module', label: 'Verici', role: 'islem' },
      { id: 'rem_antenna', label: 'Radyo Yolu', role: 'radio' },
      { id: 'rc_receiver_ic', label: 'Alıcı', role: 'islem' },
      { id: 'rc_hbridge_ic', label: 'H-Köprü', role: 'guc' },
      { id: 'rc_motor_l', label: 'Tekerlek', role: 'cikis' }
    ],
    steps: [
      {
        title: '1. Kumandada hareket algılama',
        body: 'Sol veya sağ joystick eğildiğinde potansiyometre gerilimi değişir.',
        why: 'Kullanıcı niyetinin ilk adımı mekanik hareketin elektrik işaretine dönüşmesidir.',
        partId: 'pair_remote',
        explode: false
      },
      {
        title: '2. Paketleme ve verici',
        body: 'Kumanda işlemcisi eksen değerlerini okuyup paketler ve radyo vericisine gönderir.',
        why: 'Kısa paketler daha sık gönderilir; gecikme düşük kalır.',
        partId: 'rem_tx_module',
        explode: false
      },
      {
        title: '3. Kablosuz radyo bağı',
        body: 'Sinyal kumanda anteninden aracın alıcı antenine havadan ulaşır.',
        why: 'Engeller, uzaklık ve parazit paket kaybına yol açabilir.',
        partId: 'rem_antenna',
        explode: false,
        signalPathIndex: 0
      },
      {
        title: '4. Alıcı ve güvenli duruş',
        body: 'Araç işlemcisi paketleri çözer; bağlantı kesilirse motorları durduracak şekilde davranabilir.',
        why: 'Failsafe mantığı kontrolsüz hareketi önlemeye yardımcı olur.',
        partId: 'rc_mcu_ic',
        explode: false
      },
      {
        title: '5. Güç katmanı ve hareket',
        body: 'H-köprü sürücü pilden yüksek akımı alarak sol ve sağ tekerlekleri istenen hızda döndürür.',
        why: 'Sinyal hattı ile güç hattı ayrı tutularak işlemci korunur.',
        partId: 'pair_car',
        explode: true
      }
    ],
    quizzes: [
      {
        q: 'Kumanda ile araç arasındaki bağlantı koparsa güvenli davranış hangisidir?',
        options: [
          'Motorları tam hız ileri çalıştırmak',
          'Güvenli duruş (failsafe) ile motorları durdurmak',
          'Sadece farları söndürmek'
        ],
        answerIdx: 1,
        explain: 'Failsafe mantığı bağlantı kesildiğinde motorları durdurarak kontrolsüz gidişi önler.'
      },
      {
        q: 'Araba + Kumanda sisteminde veri akışı hangi sıradadır?',
        options: [
          'Motor → Anten → Joystick',
          'Joystick → ADC → Verici → Radyo → Alıcı → H-Köprü → Motor',
          'Pil → LED → Potansiyometre'
        ],
        answerIdx: 1,
        explain: 'Komut mekanikten elektriğe, elektriğin radyo dalgasına ve yeniden mekaniğe dönüşmesiyle ilerler.'
      },
      {
        q: 'Yüksek paket kaybında kullanıcı ne hisseder?',
        options: [
          'Araç tepkilerinde kesiklik veya durma',
          'Tekerlek çapının büyümesi',
          'Pil kapasitesinin artması'
        ],
        answerIdx: 0,
        explain: 'Kayıp paketler güncel komutun geç ulaşmasına veya failsafe devreye girmesine yol açar.'
      }
    ],
    calcTemplateId: 'el6_motor_stall_p'
  },

  robot: {
    ad: 'Engelden Kaçan Robot',
    diagramBlocks: [
      { id: 'rob_ultrasonic', label: 'Ultrasonik', role: 'giris' },
      { id: 'rob_brain', label: 'ESP32 Beyin', role: 'islem' },
      { id: 'rob_driver', label: 'H-Köprü', role: 'guc' },
      { id: 'rob_wheel_l', label: 'Tekerlekler', role: 'cikis' }
    ],
    steps: [
      {
        title: '1. Algıla: ses dalgası gönderme',
        body: 'Ultrasonik sensör (HC-SR04 benzeri) genelde 40 kHz kısa bir ses darbesi yayar.',
        why: 'İnsan kulağının duymadığı bu frekans kısa mesafede yüzeylerden yankılanır.',
        partId: 'rob_ultrasonic',
        explode: true
      },
      {
        title: '2. Yankı süresini ölçme',
        body: 'Ses dalgası engelden dönünce ECHO darbesinin süresi gidiş-dönüş mesafesini verir.',
        why: 'Mesafe yaklaşık d = t · 343 / 2 formülüyle hesaplanır; 2’ye bölünmesi gidiş-dönüş içindir.',
        partId: 'rob_ultrasonic',
        explode: true
      },
      {
        title: '3. Karar: ESP32 kontrol kartı',
        body: 'ESP32 ölçülen mesafeyi eşik değerle karşılaştırır; engel yakınsa kaçış komutunu seçer.',
        why: 'Tam ESP32 yapısını görmek için kartın üstüne tıklayabilirsiniz.',
        partId: 'rob_brain',
        explode: true
      },
      {
        title: '4. Sürücü katmanı',
        body: 'H-köprü sürücü pilden gelen akımı ESP32’nin yön/PWM komutuna göre motorlara aktarır.',
        why: 'Mikrodenetleyici pinleri doğrudan motor sürmeye uygun değildir.',
        partId: 'rob_driver',
        explode: true
      },
      {
        title: '5. Hareket ve geri besleme',
        body: 'Tekerlekler dönüp robotun yönünü değiştirir; yeni sensör ölçümü döngüyü baştan başlatır.',
        why: 'Bu algıla → düşün → hareket et döngüsü temel otonom sistemlerin kalbidir.',
        partId: 'rob_wheel_l',
        explode: true,
        signalPathIndex: 0
      }
    ],
    quizzes: [
      {
        q: 'Ultrasonik mesafe hesabında t · 343 ifadesi neden 2’ye bölünür?',
        options: [
          'İki tekerlek olduğu için',
          'Ölçülen süre sesin engele gidip geri dönme toplam süresi olduğu için',
          'ESP32 çift çekirdekli olduğu için'
        ],
        answerIdx: 1,
        explain: 'Tek yönlü mesafe, gidiş-dönüş toplam mesafenin yarısıdır.'
      },
      {
        q: 'Engel eşik mesafesinin içine girince robot nasıl tepki verir?',
        options: [
          'Sensörü kapatıp hızlanır',
          'Motor yönlerini değiştirip engelden uzaklaşır',
          'Pili ters bağlar'
        ],
        answerIdx: 1,
        explain: 'Basit kaçış algoritması bir tekerleği geri diğerini ileri çevirerek yerinde döner.'
      },
      {
        q: 'Robotun arka denge tekerleğinin (caster) görevi nedir?',
        options: [
          'Sensör sinyali yaymak',
          'İki tahrik tekerleği varken şasinin devrilmesini önlemek',
          'Radyo bağlantısını kurmak'
        ],
        answerIdx: 1,
        explain: 'Serbest bilye veya tekerlek üçüncü destek noktası oluşturarak denge sağlar.'
      }
    ],
    calcTemplateId: 'el5_ultrasonic_dist'
  }
};
