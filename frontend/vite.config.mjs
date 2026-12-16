import { fileURLToPath } from 'node:url'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { brotliCompress, gzip } from 'node:zlib'
import vue from '@vitejs/plugin-vue'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'
import { defineConfig, loadEnv } from 'vite'

const compress = { br: promisify(brotliCompress), gz: promisify(gzip) }
const sourceDirectory = fileURLToPath(new URL('./src', import.meta.url))

function precompressAssets() {
  return {
    name: 'precompress-assets',
    apply: 'build',
    async writeBundle(output, bundle) {
      await Promise.all(Object.keys(bundle).map(async fileName => {
        if (!/\.(js|css)$/.test(fileName)) return
        const filePath = join(output.dir, fileName)
        const input = await readFile(filePath)
        if (input.length < 1024) return

        await Promise.all(Object.entries(compress).map(async ([extension, encode]) => {
          const bytes = await encode(input)
          if (bytes.length < input.length) {
            await writeFile(filePath + '.' + extension, bytes)
          }
        }))
      }))
    }
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['VITE_', 'VUE_APP_'])
  return {
    plugins: [
      vue(),
      Components({ dirs: [], dts: false, resolvers: [ElementPlusResolver()] }),
      precompressAssets()
    ],
    resolve: { alias: { '@': sourceDirectory } },
    define: {
      'import.meta.env.VUE_APP_API_URL': JSON.stringify(env.VUE_APP_API_URL || '')
    },
    server: {
      fs: { allow: [fileURLToPath(new URL('./', import.meta.url)), fileURLToPath(new URL('../shared', import.meta.url))] },
      host: '0.0.0.0',
      port: 8080,
      proxy: {
        '/api': {
          target: env.VITE_API_PROXY_TARGET || env.VUE_APP_API_PROXY_TARGET || 'http://127.0.0.1:3001',
          changeOrigin: true
        }
      }
    },
    css: {
      preprocessorOptions: {
        less: { additionalData: '@import "@/assets/styles/variables.less";\n' }
      }
    },
    build: {
      assetsDir: 'static',
      rolldownOptions: {
        output: {
          hashCharacters: 'hex',
          entryFileNames: 'static/js/[name].[hash:8].js',
          chunkFileNames: 'static/js/[name].[hash:8].js',
          assetFileNames: 'static/[name].[hash:8][extname]'
        }
      }
    }
  }
})
