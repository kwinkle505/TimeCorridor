const { defineConfig } = require('@vue/cli-service')
const { promisify } = require('node:util')
const { brotliCompress, gzip } = require('node:zlib')

const compress = { br: promisify(brotliCompress), gz: promisify(gzip) }
const precompressAssets = {
  apply(compiler) {
    compiler.hooks.thisCompilation.tap('PrecompressAssets', compilation => {
      const { Compilation, sources } = compiler.webpack
      compilation.hooks.processAssets.tapPromise({
        name: 'PrecompressAssets',
        stage: Compilation.PROCESS_ASSETS_STAGE_OPTIMIZE_TRANSFER
      }, async () => {
        await Promise.all(compilation.getAssets().filter(({ name }) => /\.(js|css)$/.test(name)).map(async ({ name, source }) => {
          const input = source.buffer()
          if (input.length < 1024) return
          await Promise.all(Object.entries(compress).map(async ([extension, encode]) => {
            const bytes = await encode(input)
            if (bytes.length < input.length) compilation.emitAsset(name + '.' + extension, new sources.RawSource(bytes))
          }))
        }))
      })
    })
  }
}

module.exports = defineConfig({
  outputDir: 'dist',
  assetsDir: 'static',
  publicPath: '/',
  devServer: {
    host: '0.0.0.0',
    port: 8080,
    open: true,
    historyApiFallback: true,
    proxy: {
      '/api': {
        target: process.env.VUE_APP_API_PROXY_TARGET || 'http://127.0.0.1:3001',
        changeOrigin: true
      }
    }
  },
  css: {
    loaderOptions: {
      less: {
        additionalData: `
          @import "~@/assets/styles/variables.less";
        `
      }
    }
  },
  configureWebpack: {
    plugins: process.env.NODE_ENV === 'production' ? [precompressAssets] : [],
    resolve: {
      alias: {
        '@': require('path').resolve(__dirname, 'src')
      }
    }
  },
  productionSourceMap: false
})
