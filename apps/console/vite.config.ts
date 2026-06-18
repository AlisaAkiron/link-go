import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { devtools } from '@tanstack/devtools-vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ command }) => ({
  resolve: { tsconfigPaths: true },
  // true for `vite dev` (serve), false for `vite build`. Consumed by
  // src/lib/access.ts. Use a define (literal substitution) — NOT
  // import.meta.env.DEV, which is unreliable in the server-function bundle.
  define: { __ACCESS_DEV_BYPASS__: JSON.stringify(command === 'serve') },
  plugins: [
    devtools(),
    cloudflare({
      viteEnvironment: { name: 'ssr' },
      // Shared local state: point at the repo-root .wrangler/state so that the
      // console's local D1/KV writes are visible to `apps/redirect` dev server,
      // which uses `wrangler dev --persist-to ../../.wrangler/state`.
      persistState: { path: '../../.wrangler/state' },
    }),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
}))
