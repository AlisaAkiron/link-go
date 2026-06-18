// oxlint-disable no-underscore-dangle
// Replaced at build time by the Vite `define` above with a boolean literal
// (`true` under `vite dev`, `false` under `vite build`). Declared so TypeScript
// is happy and there is never a ReferenceError at runtime.
declare const __ACCESS_DEV_BYPASS__: boolean

// Build-time client env (inlined by Vite). All optional — code must handle absence.
interface ImportMetaEnv {
  readonly VITE_APP_TITLE?: string
}
