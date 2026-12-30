import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// base relativa: o mesmo build funciona em https://<usuario>.github.io/nossa-rotina/ e em qualquer subpasta (ex.: /v2/)
// a versão mostrada em Ajustes: o momento em que o app foi gerado (igual para quem está na mesma publicação)
const VERSAO = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }).replace(', ', ' ');

export default defineConfig({
  define: { 'import.meta.env.VITE_VERSAO': JSON.stringify(VERSAO) },
  build: {
    rollupOptions: {
      output: {
        // bibliotecas em arquivos separados: numa atualização do app o celular baixa só o que mudou
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('@firebase/firestore') || id.includes('firebase/firestore')) return 'firebase-banco';
          if (id.includes('@firebase/auth') || id.includes('firebase/auth')) return 'firebase-login';
          if (id.includes('@firebase/messaging') || id.includes('firebase/messaging') || id.includes('@firebase/installations')) return 'firebase-avisos';
          if (id.includes('@firebase') || id.includes('/firebase/')) return 'firebase-base';
          if (id.includes('react')) return 'react';
          if (id.includes('@fontsource')) return;
          return 'libs';
        }
      }
    }
  },
  base: './',
  plugins: [
    react(),
    VitePWA({
      // 'prompt' = a versão nova espera; quem decide a hora de entrar é src/atualizar.ts
      registerType: 'prompt',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Lar em Dia',
        short_name: 'Lar em Dia',
        description: 'Controle financeiro da família Diego & Eliane',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f2f3f7',
        theme_color: '#4f46e5',
        lang: 'pt-BR',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ],
        // segurar o ícone do app instalado mostra este atalho (dá para arrastar para a tela inicial)
        shortcuts: [{ name: 'Novo gasto', short_name: 'Novo gasto', url: './#lancar', icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }] }]
      },
      workbox: {
        // o Firestore tem cache offline próprio; aqui só o "casco" do app fica guardado
        navigateFallback: 'index.html',
        // avisos da agenda (push): public/push-sw.js
        importScripts: ['push-sw.js'],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}']
      }
    })
  ]
});
