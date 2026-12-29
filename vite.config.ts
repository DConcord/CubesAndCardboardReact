import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Game art is served beside the deployed site. Locally, fetch it from whichever environment is in use
  const gameArt = {
    "^/\\d+\\.png$": { target: `https://${loadEnv(mode, "./src/env").VITE_API_URL}`, changeOrigin: true },
  }
  return {
  envDir: "./src/env",
  plugins: [
    react(),
  ],
  build: {
    // Vite 8 defaults to 2023 browsers; keep the wider range Vite 5 used so older phones still work
    target: ["es2020", "chrome87", "edge88", "firefox78", "safari14"],
  },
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
    port: 8080,
    proxy: gameArt
  },
  preview: {
    port: 8080,
    proxy: gameArt
  }
  }
})
