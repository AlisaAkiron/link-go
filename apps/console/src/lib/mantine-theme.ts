import { createTheme, type CSSVariablesResolver, type MantineColorsTuple } from '@mantine/core'

// Hand-tuned 10-shade scale around the previous brand accent oklch(0.84 0.1 0)
// (pastel rose). Shade 4 ≈ the old light-mode primary, shade 5 ≈ the old
// dark-mode primary. Shades 8/2 are the text-safe ends (≥ 4.5:1 on their
// respective backgrounds) used for anchors.
const rose: MantineColorsTuple = [
  '#fff0f5',
  '#ffe0eb',
  '#fac8d9',
  '#f5adc5',
  '#f096b3',
  '#e77e9f',
  '#d9648a',
  '#bf4a70',
  '#a03457',
  '#7d2542',
]

export const appTheme = createTheme({
  colors: { rose },
  primaryColor: 'rose',
  // Pastel fills like the old theme: autoContrast puts dark text on the light
  // shade-4 fill instead of unreadable white-on-pastel.
  primaryShade: { light: 4, dark: 5 },
  autoContrast: true,
  fontFamily: 'Manrope, ui-sans-serif, system-ui, sans-serif',
  fontFamilyMonospace: "'JetBrains Mono', ui-monospace, monospace",
  headings: { fontFamily: 'Fraunces, Georgia, serif' },
  defaultRadius: 'md', // 0.5rem — matches the old --radius
  cursorType: 'pointer',
  respectReducedMotion: true,
})

// The pastel primary is fine as a FILL but fails contrast as TEXT
// (old theme shipped 1.67:1 links). Anchors and error text get
// scheme-appropriate dark/light shades instead.
export const appCssVariablesResolver: CSSVariablesResolver = () => ({
  variables: {},
  light: {
    '--mantine-color-anchor': 'var(--mantine-color-rose-8)',
    '--mantine-color-error': 'var(--mantine-color-red-9)',
  },
  dark: {
    '--mantine-color-anchor': 'var(--mantine-color-rose-2)',
    '--mantine-color-error': 'var(--mantine-color-red-4)',
  },
})
