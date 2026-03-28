import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  define: {
    'process.env': {
      REACT_APP_NAKAMA_HOST: '127.0.0.1',
      REACT_APP_NAKAMA_PORT: '7350',
      REACT_APP_NAKAMA_USE_SSL: 'false',
      REACT_APP_NAKAMA_SERVER_KEY: 'defaultkey'
    }
  },
  esbuild: {
    loader: 'jsx',
    include: /src\/.*\.js$/,
    exclude: []
  },
  optimizeDeps: {
    esbuildOptions: {
      loader: {
        '.js': 'jsx'
      }
    }
  },
  server: {
    port: 3000
  }
})