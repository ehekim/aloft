/**
 * Aloft — Parça -> Ders Ters Bağlantı Haritası
 *
 * `lessons` chunk'ını açılışta yüklememek için küçük statik eşleme burada tutulur.
 */

export const PART_LESSON_MAP = Object.freeze({
  pcb_board: { lessonId: 'ders-0', lessonNo: 0, title: 'Elektriğin temeli', bridgeStepId: 'd0-o-pin' },
  usb_port: { lessonId: 'ders-0', lessonNo: 0, title: 'Elektriğin temeli', bridgeStepId: 'd0-o-usb' },
  usb_shell: { lessonId: 'ders-0', lessonNo: 0, title: 'Elektriğin temeli', bridgeStepId: 'd0-o-usb' },
  usb_tongue: { lessonId: 'ders-0', lessonNo: 0, title: 'Elektriğin temeli', bridgeStepId: 'd0-o-usb' },
  status_led: { lessonId: 'ders-0', lessonNo: 0, title: 'Elektriğin temeli', bridgeStepId: 'd0-o-pwr' },
  pwr_led: { lessonId: 'ders-0', lessonNo: 0, title: 'Elektriğin temeli', bridgeStepId: 'd0-o-pwr' },
  gpio2_led: { lessonId: 'ders-0', lessonNo: 0, title: 'Elektriğin temeli', bridgeStepId: 'd0-o-gpio2' },
  passive_smd: { lessonId: 'ders-0', lessonNo: 0, title: 'Elektriğin temeli', bridgeStepId: 'd0-o-passive' },
  pin_header_left: { lessonId: 'ders-0', lessonNo: 0, title: 'Elektriğin temeli', bridgeStepId: 'd0-o-pin' },
  pin_header_right: { lessonId: 'ders-0', lessonNo: 0, title: 'Elektriğin temeli', bridgeStepId: 'd0-o-pin' },

  main_module: { lessonId: 'ders-1', lessonNo: 1, title: 'Bilgisayar küçüldü', bridgeStepId: 'd1-o-module' },
  shield_can: { lessonId: 'ders-1', lessonNo: 1, title: 'Bilgisayar küçüldü', bridgeStepId: 'd1-o-shield' },
  esp32_soc: { lessonId: 'ders-1', lessonNo: 1, title: 'Bilgisayar küçüldü', bridgeStepId: 'd1-o-soc' },
  flash_chip: { lessonId: 'ders-1', lessonNo: 1, title: 'Bilgisayar küçüldü', bridgeStepId: 'd1-o-flash' },
  crystal_40mhz: { lessonId: 'ders-1', lessonNo: 1, title: 'Bilgisayar küçüldü', bridgeStepId: 'd1-o-crystal' },

  voltage_regulator: { lessonId: 'ders-2', lessonNo: 2, title: 'Güç ve haberleşme', bridgeStepId: 'd2-o-reg' },
  usb_uart: { lessonId: 'ders-2', lessonNo: 2, title: 'Güç ve haberleşme', bridgeStepId: 'd2-o-uart' },
  en_button: { lessonId: 'ders-2', lessonNo: 2, title: 'Güç ve haberleşme', bridgeStepId: 'd2-o-buttons' },
  boot_button: { lessonId: 'ders-2', lessonNo: 2, title: 'Güç ve haberleşme', bridgeStepId: 'd2-o-buttons' },
  pcb_antenna: { lessonId: 'ders-2', lessonNo: 2, title: 'Güç ve haberleşme', bridgeStepId: 'd2-o-antenna' }
});
