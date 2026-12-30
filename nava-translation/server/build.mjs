import { build } from 'vite'
await build()
await build({
  ssr: { noExternal: ['lucide-react'] },
  build: {
    ssr: 'src/render.jsx',
    outDir: 'ssr-build',
    rolldownOptions: {
      onwarn(warning, warn) {
        if (
          warning.code === 'MODULE_LEVEL_DIRECTIVE' &&
          warning.message.includes('use client') &&
          warning.message.includes('lucide-react')
        )
          return
        warn(warning)
      },
    },
  },
})
