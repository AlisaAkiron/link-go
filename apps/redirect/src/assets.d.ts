// Files imported as Text modules (configured via `rules` in wrangler.jsonc, and
// via the text-loader plugin in vitest.config.ts). Their default export is the
// file contents as a string.
declare module '*.html' {
  const content: string
  export default content
}

declare module '*.svg' {
  const content: string
  export default content
}
