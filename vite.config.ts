import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  base: './',
  server: {
    port: 5177,
    strictPort: true, // 与桌面启动脚本保持一致（避免端口漂移导致无法访问）
  },
  plugins: [
    react(),
    VitePWA({
      // 新版下好后不自己接管，由 src/utils/appUpdate.ts 挑不打扰的时候换上并刷新。
      registerType: 'prompt',
      injectRegister: false,
      workbox: {
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
      manifest: {
        name: 'Glimmer',
        short_name: 'Glimmer',
        description: 'A simple local-first diary app',
        theme_color: '#ffffff',
        icons: [
          {
            src: 'vite.svg',
            sizes: 'any',
            type: 'image/svg+xml'
          }
        ]
      }
    })
  ],
})
