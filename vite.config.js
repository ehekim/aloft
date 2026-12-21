// Vite geliştirme, önizleme ve üretim chunk yapılandırması
export default {
  base: './',
  server: {
    port: 5173
  },
  preview: {
    port: 5190,
    strictPort: true
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, '/');
          const lessonMatch = norm.match(/src\/lessons\/data\/ders-(\d)\.json$/);
          if (lessonMatch) return `lesson-${lessonMatch[1]}`;
          const temelMatch = norm.match(/src\/lessons\/data\/temel-e(\d)\.json$/);
          if (temelMatch) return `lesson-e${temelMatch[1]}`;
          const elkMatch = norm.match(/src\/lessons\/data\/el-(\d)\.json$/);
          if (elkMatch) return `lesson-el-${elkMatch[1]}`;
          if (norm.includes('src/devices/shared/')) return 'device-shared';
          if (norm.includes('src/devices/howItWorks/')) return 'how-it-works';
          if (norm.includes('src/devices/esp32/')) return 'device-esp32';
          if (norm.includes('src/devices/rc-car/')) return 'device-rc-car';
          if (norm.includes('src/devices/rc-remote/')) return 'device-rc-remote';
          if (norm.includes('src/devices/car-remote/')) return 'device-car-remote';
          if (norm.includes('src/devices/robot/')) return 'device-robot';
          if (
            norm.includes('src/lessons/calc/') ||
            norm.includes('src/lessons/widgets/temel/calcPracticeWidget.js') ||
            norm.includes('src/lessons/widgets/temel/resistorColorWidget.js') ||
            norm.includes('src/lessons/widgets/temel/rcCurveWidget.js') ||
            norm.includes('src/lessons/widgets/temel/inductorSpikeWidget.js') ||
            norm.includes('src/lessons/widgets/waterOhmWidget.js')
          ) {
            return 'lessons-calc';
          }
          if (
            norm.includes('src/lessons/tracks/temelElektrikTrack.js') ||
            norm.includes('src/lessons/visuals/temelVisuals.js') ||
            norm.includes('src/lessons/visuals3d/temel3d.js') ||
            norm.includes('src/lessons/widgets/temel/')
          ) {
            return 'track-temel-elektrik';
          }
          if (
            norm.includes('src/lessons/tracks/elektronikTrack.js') ||
            norm.includes('src/lessons/visuals/elektronikVisuals.js') ||
            norm.includes('src/lessons/visuals3d/elektronik3d.js') ||
            norm.includes('src/lessons/widgets/elektronik/') ||
            norm.includes('src/lessons/widgets/')
          ) {
            return 'track-elektronik';
          }
          if (norm.includes('src/lessons/')) return 'lessons';
          if (id.includes('node_modules/qrcode-generator')) return 'qr';
          if (id.includes('node_modules/three/examples/jsm')) return 'three-addons';
          if (id.includes('node_modules/three')) return 'three-core';
          return undefined;
        }
      }
    }
  }
};
