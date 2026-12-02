import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

const ocular = new URL('./src/ocular.html', import.meta.url)

export default defineConfig({
  plugins: [{
    name: 'ocular-markup',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return html.includes('<!-- ocular -->')
          ? html.replace('<!-- ocular -->', readFileSync(ocular, 'utf8'))
          : html
      }
    }
  }],
  build: { rollupOptions: { input: ['index.html', 'mesa.html', 'ideas/index.html'] } }
})
