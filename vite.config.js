import { rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from "@tailwindcss/vite"

// Without the key the contact form has no Turnstile widget and the Worker rejects every message.
const requireTurnstileKey = {
  name: 'require-turnstile-key',
  apply: 'build',
  configResolved({ env, root, build }) {
    if (env.VITE_TURNSTILE_SITE_KEY?.trim()) return
    // an old bundle left here could still be deployed after this failure
    rmSync(resolve(root, build.outDir), { recursive: true, force: true })
    throw new Error('VITE_TURNSTILE_SITE_KEY is missing or empty. Set it in .env or the shell, then build again.')
  },
}

export default defineConfig({
  plugins: [requireTurnstileKey, react(), tailwindcss()],
  server: {
    proxy: {
      "/api": "http://localhost:3000",
    },
    watch: {
      ignored: ['**/.env', '**/.env.*', '**/server.js'],
    },
  },
  optimizeDeps: {
    include: [
      'three',
      '@react-three/fiber',
      '@react-three/drei',
      'framer-motion',
      'react',
      'react-dom',
      'react/jsx-runtime',
      'cobe',
      'maath',
      'react-responsive',
      'lucide-react',
    ],
  },
  build: {
    // fingerprinted output gets its own folder so public/_headers can cache it for a year; public/assets is not fingerprinted
    assetsDir: 'assets/hashed',
    rollupOptions: {
      output: {
        manualChunks: {
          'three-vendor': ['three', '@react-three/fiber', '@react-three/drei', 'maath'],
          'motion-vendor': ['framer-motion'],
          'react-vendor': ['react', 'react-dom'],
        },
      },
    },
  },
})
