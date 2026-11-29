import { defineConfig } from 'vite'

export default defineConfig({
  // Relative asset paths: the app is also loaded from local files
  // (file:// and the packaged .ehpk), not only from the dev server.
  base: './',
  server: {
    host: 'localhost',
    port: 5173,
  },
  // G2 WebView requires a single JS bundle — no code-splitting
  build: {
    outDir: 'dist',
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
})
