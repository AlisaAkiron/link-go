// oxlint-disable-next-line import/no-nodejs-modules -- test config runs under Node, not the Worker
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'

// Mirror wrangler's `Text` module rule (wrangler.jsonc) so that `.html`/`.svg`
// imports resolve to their file contents as strings under vitest's Node env.
const textModules = {
  name: 'text-modules',
  enforce: 'pre' as const,
  load(id: string) {
    const [path] = id.split('?')
    if (path.endsWith('.html') || path.endsWith('.svg')) {
      return `export default ${JSON.stringify(readFileSync(path, 'utf8'))}`
    }
  },
}

export default defineConfig({
  plugins: [textModules],
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
})
