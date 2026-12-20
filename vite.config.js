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
          if (norm.includes('src/lessons/')) return 'lessons';
          if (id.includes('node_modules/@mediapipe/tasks-vision')) return 'mediapipe';
          if (id.includes('node_modules/qrcode-generator')) return 'qr';
          if (id.includes('node_modules/three/examples/jsm')) return 'three-addons';
          if (id.includes('node_modules/three')) return 'three-core';
          return undefined;
        }
      }
    }
  }
};
