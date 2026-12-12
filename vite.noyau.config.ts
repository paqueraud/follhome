// Compile src/noyau/ en un fichier unique pour Apps Script : apps-script/Noyau.gs.
// Usage : npm run script:noyau
import { defineConfig } from 'vite';

const ENTETE = `// FICHIER GÉNÉRÉ par « npm run script:noyau » à partir de src/noyau/. Ne pas modifier à la main.
// Noyau partagé avec l'application : lecture des onglets, confidentialité, dates, urgences.
`;

export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'apps-script',
    emptyOutDir: false,
    minify: false,
    target: 'es2020',
    lib: {
      entry: 'src/noyau/index.ts',
      name: 'Noyau',
      formats: ['iife'],
      fileName: () => 'Noyau.gs',
    },
    rollupOptions: {
      output: { banner: ENTETE },
    },
  },
});
