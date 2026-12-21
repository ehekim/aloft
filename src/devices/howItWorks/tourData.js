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
        body: 'USB portu bilgisayardan veya adaptörden genelde 5 V alır.',
        why: 'Tek kablo hem enerji hem veri taşır.',
        partId: 'usb_port',
        explode: false
      },
      {
        title: '2. Gerilim düşürme',
        body: 'Regülatör 5 V girişi işlemcinin sevdiği 3,3 V düzeyine indirir.',
        why: 'Çip doğrudan 5 V gerilime dayanamaz.',
        partId: 'voltage_regulator',
        explode: true
      },
      {
        title: '3. Seri veri köprüsü',
        body: 'Köprü çipi USB mesajlarını kartın seri diline çevirir.',
        why: 'Ek cihaz gerekmeden kod yüklersin.',
        partId: 'usb_uart',
        explode: true
      },
      {
        title: '4. İşlemci ve bellek',
        body: 'Ana modül işlemci, bellek, kristal ve anteni tek kutuda tutar.',
        why: 'Metal kapak dış paraziti azaltır.',
        partId: 'main_module',
        explode: true
      },
      {
        title: '5. Durum ışığı',
        body: 'İşlemci pini küçük bir direnç üzerinden LED ışığını sürer.',
        why: 'Direnç olmazsa aşırı akım LED ışığını bozar.',
        partId: 'status_led',
        explode: true,
        signalPathIndex: 0
      }
    ],
    quizzes: [
      {
        q: 'Voltaj regülatörünün temel görevi nedir?',
        options: [
          'Radyo sinyalini güçlendirmek',
          '5 V girişi işlemci için 3,3 V düzeyine düşürmek',
          'Program kodunu kalıcı saklamak'
        ],
        answerIdx: 1,
        explain: 'Regülatör 5 V girişi 3,3 V düzeyine indirir.'
      },
      {
        q: 'Ana modüldeki metal kapak ne işe yarar?',
        options: [
          'Sadece kartı ağırlaştırmak',
          'Radyo devresini parazitten korumak',
          'Pin sayısını artırmak'
        ],
        answerIdx: 1,
        explain: 'Metal kapak dış ve iç paraziti azaltır.'
      },
      {
        q: 'Elektrik kesilince kod nerede saklanır?',
        options: ['Kristal osilatörde', 'Flash bellekte', 'USB soketinde'],
        answerIdx: 1,
        explain: 'Flash bellek kalıcıdır, enerji kesilse de bilgi durur.'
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
        body: 'Üst kapak devreyi korur; alt şasi tüm ağır parçaları taşır.',
        why: 'Yük devre kartına değil şasiye biner.',
        partId: 'rc_body_shell',
        explode: true
      },
      {
        title: '2. Radyo sinyalini yakalama',
        body: 'Alıcı anten havadaki zayıf sinyali alıcı çipe taşır.',
        why: 'Açıkta duran anten sinyali daha rahat yakalar.',
        partId: 'rc_antenna',
        explode: true
      },
      {
        title: '3. Komut çözme',
        body: 'İşlemci gelen veriyi sol ve sağ motor hızlarına çevirir.',
        why: 'Bağlantı koparsa motorları durdurmak güvenli olur.',
        partId: 'rc_control_board',
        explode: true
      },
      {
        title: '4. H-köprü ile sürme',
        body: 'Sürücü çip pil akımını istenen yönde motorlara verir.',
        why: 'İşlemci pinleri motoru doğrudan süremez.',
        partId: 'rc_battery_pack',
        explode: true
      },
      {
        title: '5. Dişli kutusu ve dönüş',
        body: 'Dişli kutusu hızı düşürüp çekişi artırır; hız farkı aracı döndürür.',
        why: 'Ayrı direksiyon parçasına gerek kalmaz.',
        partId: 'rc_drive_left',
        explode: true,
        signalPathIndex: 0
      }
    ],
    quizzes: [
      {
        q: 'İki motorlu RC araba nasıl döner?',
        options: [
          'Yalnızca farları yakarak',
          'Sol ve sağ motora farklı hız veya yön vererek',
          'Anteni uzatarak'
        ],
        answerIdx: 1,
        explain: 'İki yanın hız farkı direksiyon işlevi görür.'
      },
      {
        q: 'Motor ile tekerlek arasına neden dişli kutusu konur?',
        options: [
          'Hızı düşürüp çekiş gücünü artırmak için',
          'Pil gerilimini yükseltmek için',
          'Frekansı ayarlamak için'
        ],
        answerIdx: 0,
        explain: 'Küçük motor hızlı ama zayıf döner; dişli kutusu gücü dengeler.'
      },
      {
        q: 'İşlemci motoru neden H-köprü ile sürer?',
        options: [
          'Anten görevi gördüğü için',
          'Pinler motor akımını taşıyamadığı ve yön değiştiği için',
          'Pili şarj etmek için'
        ],
        answerIdx: 1,
        explain: 'Sürücü akımı pilden taşır ve yönü güvenle çevirir.'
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
        body: 'Her kolda mafsal, merkezleme yayı ve iki ayarlı direnç bulunur.',
        why: 'Parmağını bırakınca yay kolu ortaya toplar.',
        partId: 'rem_joy_left',
        explode: true
      },
      {
        title: '2. Gerilim üretimi',
        body: 'Kol hareket ettikçe orta uçtaki gerilim yumuşakça değişir.',
        why: 'Düz tuşa göre çok daha hassas hız verir.',
        partId: 'rem_joy_right',
        explode: true
      },
      {
        title: '3. Sayıya çevirme',
        body: 'İşlemci gerilimi ADC ile sayıya dönüştürür.',
        why: 'Sayısal paket gürültüye daha dayanıklıdır.',
        partId: 'rem_mcu_ic',
        explode: true
      },
      {
        title: '4. Dalgaya bindirme',
        body: 'Verici sayısal paketi hızlı taşıyıcı dalgaya işler.',
        why: 'Adres bilgisi başka cihazlarla karışmayı önler.',
        partId: 'rem_tx_module',
        explode: true
      },
      {
        title: '5. Havaya yayılım',
        body: 'Anten sinyali radyo dalgası olarak çevreye yayar.',
        why: 'Düşük güç sayesinde pil uzun süre dayanır.',
        partId: 'rem_antenna',
        explode: true,
        signalPathIndex: 0
      }
    ],
    quizzes: [
      {
        q: 'Joystick içindeki ayarlı direncin görevi nedir?',
        options: [
          'Radyo dalgası yaymak',
          'Kol eğimini değişken gerilime çevirmek',
          'Pilleri korumak'
        ],
        answerIdx: 1,
        explain: 'Kol hareket ettikçe çıkış gerilimi de değişir.'
      },
      {
        q: 'Kumandadaki ADC ne işe yarar?',
        options: [
          'Gerilimi sayıya çevirir',
          'Anten boyunu ayarlar',
          'LED rengini değiştirir'
        ],
        answerIdx: 0,
        explain: 'İşlemci sürekli gerilimi bu yolla sayı olarak okur.'
      },
      {
        q: 'Merkezleme yayı neden gerekir?',
        options: [
          'Menzili artırmak için',
          'El bırakılınca kolu durma konumuna çekmek için',
          'Kasa ısısını düşürmek için'
        ],
        answerIdx: 1,
        explain: 'Yay olmazsa komut takılı kalır ve araç durmaz.'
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
        title: '1. Hareketi algılama',
        body: 'Kolu ittiğinde içerideki ayarlı direncin gerilimi değişir.',
        why: 'İlk adım el hareketini elektrik işaretine çevirmektir.',
        partId: 'pair_remote',
        explode: false
      },
      {
        title: '2. Paketleme ve verici',
        body: 'İşlemci değerleri kısa pakete koyup vericiye yollar.',
        why: 'Kısa paket daha sık gider, gecikme azalır.',
        partId: 'rem_tx_module',
        explode: false
      },
      {
        title: '3. Kablosuz yol',
        body: 'Sinyal kumanda anteninden aracın antenine havadan ulaşır.',
        why: 'Engel ve mesafe paket kaybına yol açabilir.',
        partId: 'rem_antenna',
        explode: false,
        signalPathIndex: 0
      },
      {
        title: '4. Güvenli duruş',
        body: 'Araç işlemcisi paketi çözer; bağlantı koparsa motoru durdurur.',
        why: 'Araç kendi kendine kaçmasın diye bu koruma gerekir.',
        partId: 'rc_mcu_ic',
        explode: false
      },
      {
        title: '5. Güç ve hareket',
        body: 'Sürücü pilden aldığı akımla tekerlekleri istenen hızda döndürür.',
        why: 'Güç ve sinyal yolu ayrı tutulup işlemci korunur.',
        partId: 'pair_car',
        explode: true
      }
    ],
    quizzes: [
      {
        q: 'Bağlantı koparsa güvenli davranış hangisidir?',
        options: [
          'Motorları tam hız çalıştırmak',
          'Motorları güvenli duruşta kapatmak',
          'Yalnızca farları söndürmek'
        ],
        answerIdx: 1,
        explain: 'Bağlantı kesilince durmak kontrolsüz gidişi önler.'
      },
      {
        q: 'Veri akışı hangi sıradadır?',
        options: [
          'Motor → Anten → Joystick',
          'Joystick → İşlemci → Verici → Radyo → Alıcı → Sürücü → Motor',
          'Pil → LED → Direnç'
        ],
        answerIdx: 1,
        explain: 'El hareketi elektriğe, radyoya ve sonunda harekete çevrilir.'
      },
      {
        q: 'Paket kaybı artarsa ne hissedersin?',
        options: [
          'Araç tepkilerinde kesiklik veya durma',
          'Tekerleklerin büyümesi',
          'Pil kapasitesinin artması'
        ],
        answerIdx: 0,
        explain: 'Kayıp paket komutu geciktirir ya da aracı durdurur.'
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
        title: '1. Algıla: ses yolla',
        body: 'Ön sensör kulağın duymadığı kısa bir ses darbesi yayar.',
        why: 'Ses yakın yüzeylerden sekip geri döner.',
        partId: 'rob_ultrasonic',
        explode: true
      },
      {
        title: '2. Yankıyı ölç',
        body: 'Yankının gidiş-dönüş süresi mesafeyi bulmayı sağlar.',
        why: 'Gidiş-dönüş ölçüldüğü için süre ikiye bölünür.',
        partId: 'rob_ultrasonic',
        explode: true
      },
      {
        title: '3. Karar ver',
        body: 'ESP32 mesafeyi eşikle kıyaslar; yakınsa dönüş seçer.',
        why: 'Karta tıklayıp tam ESP32 modeline geçebilirsin.',
        partId: 'rob_brain',
        explode: true
      },
      {
        title: '4. Gücü aktar',
        body: 'Sürücü pil akımını komut yönüne göre motorlara verir.',
        why: 'İşlemci pinleri motoru doğrudan süremez.',
        partId: 'rob_driver',
        explode: true
      },
      {
        title: '5. Hareket ve döngü',
        body: 'Tekerlekler dönünce yeni ölçüm döngüyü yeniden başlatır.',
        why: 'Algıla, karar ver, hareket et döngüsü hep çalışır.',
        partId: 'rob_wheel_l',
        explode: true,
        signalPathIndex: 0
      }
    ],
    quizzes: [
      {
        q: 'Mesafe hesabında süre neden ikiye bölünür?',
        options: [
          'İki tekerlek olduğu için',
          'Ses gidip geri döndüğü için',
          'Çift çekirdek olduğu için'
        ],
        answerIdx: 1,
        explain: 'Tek yön mesafe, gidiş-dönüş yolunun yarısıdır.'
      },
      {
        q: 'Engel yaklaşınca robot ne yapar?',
        options: [
          'Sensörü kapatıp hızlanır',
          'Motor yönünü değiştirip döner',
          'Pili ters bağlar'
        ],
        answerIdx: 1,
        explain: 'Bir tekerlek geri, diğeri ileri dönünce yerinde döner.'
      },
      {
        q: 'Arka serbest tekerleğin görevi nedir?',
        options: [
          'Ses yaymak',
          'Gövdenin devrilmesini önlemek',
          'Radyo bağlantısı kurmak'
        ],
        answerIdx: 1,
        explain: 'Üçüncü destek noktası olarak denge sağlar.'
      }
    ],
    calcTemplateId: 'el5_ultrasonic_dist'
  }
};
