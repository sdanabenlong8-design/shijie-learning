import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { env } from 'node:process'

export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile()],
  preview: {
    host: '0.0.0.0',
    port: Number(env.PORT || 4173),
    strictPort: true,
    allowedHosts: true,
  },
  build: {
    target: 'es2019',
    cssCodeSplit: false,
    assetsInlineLimit: 100000000,
  },
})
