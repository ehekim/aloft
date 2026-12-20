/**
 * Aloft — Parça -> Ders Ters Bağlantı Haritası
 *
 * `lessons` chunk'ını açılışta yüklememek için küçük statik eşleme burada tutulur.
 */

export const PART_LESSON_MAP = Object.freeze({
  pcb_board: { lessonId: 'ders-0', lessonNo: 0, title: 'Elektriğin temeli', bridgeStepId: 'd0-b-pin' },
  usb_port: { lessonId: 'ders-0', lessonNo: 0, title: 'Elektriğin temeli', bridgeStepId: 'd0-b-usb' },
  usb_shell: { lessonId: 'ders-0', lessonNo: 0, title: 'Elektriğin temeli', bridgeStepId: 'd0-b-usb' },
  usb_tongue: { lessonId: 'ders-0', lessonNo: 0, title: 'Elektriğin temeli', bridgeStepId: 'd0-b-usb' },
  status_led: { lessonId: 'ders-0', lessonNo: 0, title: 'Elektriğin temeli', bridgeStepId: 'd0-b-pwr' },
  pwr_led: { lessonId: 'ders-0', lessonNo: 0, title: 'Elektriğin temeli', bridgeStepId: 'd0-b-pwr' },
  gpio2_led: { lessonId: 'ders-0', lessonNo: 0, title: 'Elektriğin temeli', bridgeStepId: 'd0-b-gpio2' },
  passive_smd: { lessonId: 'ders-0', lessonNo: 0, title: 'Elektriğin temeli', bridgeStepId: 'd0-b-passive' },
  pin_header_left: { lessonId: 'ders-0', lessonNo: 0, title: 'Elektriğin temeli', bridgeStepId: 'd0-b-pin' },
  pin_header_right: { lessonId: 'ders-0', lessonNo: 0, title: 'Elektriğin temeli', bridgeStepId: 'd0-b-pin' },

  main_module: { lessonId: 'ders-1', lessonNo: 1, title: 'Bilgisayar küçüldü', bridgeStepId: 'd1-b-module' },
  shield_can: { lessonId: 'ders-1', lessonNo: 1, title: 'Bilgisayar küçüldü', bridgeStepId: 'd1-b-shield' },
  esp32_soc: { lessonId: 'ders-1', lessonNo: 1, title: 'Bilgisayar küçüldü', bridgeStepId: 'd1-b-soc' },
  flash_chip: { lessonId: 'ders-1', lessonNo: 1, title: 'Bilgisayar küçüldü', bridgeStepId: 'd1-b-flash' },
  crystal_40mhz: { lessonId: 'ders-1', lessonNo: 1, title: 'Bilgisayar küçüldü', bridgeStepId: 'd1-b-crystal' },

  voltage_regulator: { lessonId: 'ders-2', lessonNo: 2, title: 'Güç ve haberleşme', bridgeStepId: 'd2-b-reg' },
  usb_uart: { lessonId: 'ders-2', lessonNo: 2, title: 'Güç ve haberleşme', bridgeStepId: 'd2-b-uart' },
  en_button: { lessonId: 'ders-2', lessonNo: 2, title: 'Güç ve haberleşme', bridgeStepId: 'd2-b-buttons' },
  boot_button: { lessonId: 'ders-2', lessonNo: 2, title: 'Güç ve haberleşme', bridgeStepId: 'd2-b-buttons' },
  pcb_antenna: { lessonId: 'ders-2', lessonNo: 2, title: 'Güç ve haberleşme', bridgeStepId: 'd2-b-antenna' }
});
