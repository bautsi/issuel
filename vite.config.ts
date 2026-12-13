import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  envDir: mode === 'desktop' ? false : undefined,
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'issuel-license-notices',
      apply: 'build',
      generateBundle() {
        for (const fileName of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) {
          this.emitFile({
            type: 'asset',
            fileName,
            source: readFileSync(new URL(fileName, import.meta.url)),
          })
        }
      },
    },
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/api': `http://127.0.0.1:${process.env.PORT ?? 3000}` },
  },
  build: {
    outDir: 'dist/client',
    license: { fileName: 'THIRD_PARTY_DEPENDENCY_LICENSES.md' },
    rolldownOptions: {
      output: {
        postBanner:
          '/*! Licenses: /LICENSE, /THIRD_PARTY_NOTICES.md, /THIRD_PARTY_DEPENDENCY_LICENSES.md */',
        strictExecutionOrder: true,
        codeSplitting: {
          groups: [
            {
              name: 'vendor',
              test: /[\\/]node_modules[\\/]/,
              entriesAware: true,
              maxSize: 350_000,
            },
          ],
        },
      },
    },
  },
}))
