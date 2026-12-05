import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'קניות - משפחת סופר על',
        short_name: 'קניות - משפחת סופר על',
        lang: 'he',
        dir: 'rtl',
        id: '/',
        scope: '/',
        description: 'Shared family shopping list',
        theme_color: '#1f7a4d',
        background_color: '#f4f6f4',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Only cache the app shell; list data always comes live from the server.
        navigateFallbackDenylist: [/^\/auth/],
      },
    }),
  ],
})
