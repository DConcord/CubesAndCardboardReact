import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  envDir: "./src/env",
  plugins: [
    react(),
  ],
  css: {
    preprocessorOptions: {
      scss: {
        // Bootstrap 5 still relies on Sass features that Sass 3 will remove, so stay on Sass 1
        quietDeps: true,
        silenceDeprecations: ["import"],
      },
    },
  },
  server: {
    port: 8080
  },
  preview: {
    port: 8080
  }
})
