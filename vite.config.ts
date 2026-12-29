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
      // 新版离线副本下好就接管；开着的页面由 src/utils/appUpdate.ts 挑不打扰的时候刷新。
      registerType: 'autoUpdate',
      injectRegister: false,
      workbox: {
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        skipWaiting: true,
        clientsClaim: true,
        // 打开页面先问服务器要最新的 index.html，3 秒没回应或离线才用存着的那份，
        // 所以每次打开都是最新版。index.html 不进预缓存，不然会先拿到上一版。
        globIgnores: ['**/index.html'],
        navigateFallback: null,
        runtimeCaching: [{
          urlPattern: ({ request }) => request.mode === 'navigate',
          handler: 'NetworkFirst',
          options: { cacheName: 'glimmer-pages', networkTimeoutSeconds: 3 },
        }],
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
