import { defineConfig } from 'vite'

export default defineConfig({
  base: '/quadra/',
  test: {
    environment: 'jsdom',
  },
})
