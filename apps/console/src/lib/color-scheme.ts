import { isMantineColorScheme, type MantineColorSchemeManager } from '@mantine/core'

// Pre-Mantine builds persisted 'light' | 'dark' | 'system' under this key.
// Keep the key so existing preferences survive, and map legacy 'system' to
// Mantine's 'auto'. A head script in __root.tsx rewrites the stored value
// before ColorSchemeScript reads it; this manager is the belt-and-braces for
// anything that slips through (e.g. another tab writing the old value).
export const COLOR_SCHEME_STORAGE_KEY = 'theme'

const normalize = (value: string | null) => (value === 'system' ? 'auto' : value)

export function appColorSchemeManager(): MantineColorSchemeManager {
  let handler: (event: StorageEvent) => void = () => {}

  return {
    get: (defaultValue) => {
      if (typeof window === 'undefined') {
        return defaultValue
      }
      try {
        const stored = normalize(window.localStorage.getItem(COLOR_SCHEME_STORAGE_KEY))
        return stored && isMantineColorScheme(stored) ? stored : defaultValue
      } catch {
        return defaultValue
      }
    },
    set: (value) => {
      try {
        window.localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, value)
      } catch {
        // storage unavailable (private mode etc.) — scheme still applies for the session
      }
    },
    subscribe: (onUpdate) => {
      handler = (event) => {
        if (event.storageArea === window.localStorage && event.key === COLOR_SCHEME_STORAGE_KEY) {
          const next = normalize(event.newValue)
          if (next && isMantineColorScheme(next)) {
            onUpdate(next)
          }
        }
      }
      window.addEventListener('storage', handler)
    },
    unsubscribe: () => {
      window.removeEventListener('storage', handler)
    },
    clear: () => {
      try {
        window.localStorage.removeItem(COLOR_SCHEME_STORAGE_KEY)
      } catch {
        // ignore
      }
    },
  }
}
