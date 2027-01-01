import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The build is one self-contained page, written to ../index.html so it can be opened directly.
const empty = new URL('./src/lib/empty.js', import.meta.url).pathname;
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  // jsPDF's optional HTML features are not used here
  resolve: { alias: { html2canvas: empty, canvg: empty, dompurify: empty } },
  build: { outDir: '..', emptyOutDir: false, chunkSizeWarningLimit: 2000 },
});
