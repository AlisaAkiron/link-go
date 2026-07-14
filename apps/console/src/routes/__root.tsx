import {
  Anchor,
  Box,
  ColorSchemeScript,
  Container,
  Group,
  MantineProvider,
  Text,
  mantineHtmlProps,
} from '@mantine/core'
import mantineCss from '@mantine/core/styles.css?url'
import { Notifications } from '@mantine/notifications'
import notificationsCss from '@mantine/notifications/styles.css?url'
import { TanStackDevtools } from '@tanstack/react-devtools'
import { HeadContent, Link, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import { Link2 } from 'lucide-react'
import { ThemeToggle } from '#/components/theme-toggle'
import { COLOR_SCHEME_STORAGE_KEY, appColorSchemeManager } from '#/lib/color-scheme'
import { appCssVariablesResolver, appTheme } from '#/lib/mantine-theme'
import { getAppContext } from '#/server/app'
import appCss from '../styles.css?url'

const colorSchemeManager = appColorSchemeManager()

// Pre-Mantine builds stored 'system'; Mantine calls it 'auto'. Rewrite before
// ColorSchemeScript reads the key so existing preferences survive the swap.
const legacySchemeMigration = `try{if(localStorage.getItem('${COLOR_SCHEME_STORAGE_KEY}')==='system')localStorage.setItem('${COLOR_SCHEME_STORAGE_KEY}','auto')}catch(e){}`

const FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Manrope:wght@400;500;600;700;800&display=swap'

export const Route = createRootRoute({
  // loader runs server-side during SSR BEFORE render, so the gate never
  // flashes unauthenticated UI. In dev, the middleware resolves DEV_IDENTITY
  // synchronously (no network). The whole host is the authenticated shell.
  // Declared before head so TanStack Router's type inference feeds loaderData.
  loader: () => getAppContext(),
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Link GO Admin' },
      { name: 'theme-color', media: '(prefers-color-scheme: light)', content: '#ffffff' },
      { name: 'theme-color', media: '(prefers-color-scheme: dark)', content: '#1a1b1e' },
    ],
    links: [
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
      { rel: 'stylesheet', href: FONTS_HREF },
      { rel: 'stylesheet', href: mantineCss },
      { rel: 'stylesheet', href: notificationsCss },
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', type: 'image/svg+xml', href: '/logo.svg' },
      {
        rel: 'apple-touch-icon',
        sizes: '180x180',
        href: '/apple-touch-icon.png',
      },
      { rel: 'manifest', href: '/site.webmanifest' },
    ],
  }),
  shellComponent: RootDocument,
  component: AuthenticatedLayout,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" {...mantineHtmlProps}>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: legacySchemeMigration }} />
        <ColorSchemeScript defaultColorScheme="auto" localStorageKey={COLOR_SCHEME_STORAGE_KEY} />
      </head>
      <body>
        <MantineProvider
          theme={appTheme}
          defaultColorScheme="auto"
          colorSchemeManager={colorSchemeManager}
          cssVariablesResolver={appCssVariablesResolver}
        >
          {children}
          <Notifications />
        </MantineProvider>
        <Scripts />
        {/* @tanstack/devtools-vite strips this from production builds. */}
        <TanStackDevtools
          plugins={[{ name: 'TanStack Router', render: <TanStackRouterDevtoolsPanel /> }]}
        />
      </body>
    </html>
  )
}

function AuthenticatedLayout() {
  const { identity } = Route.useLoaderData()

  return (
    <>
      <Anchor href="#main-content" className="skip-link">
        Skip to content
      </Anchor>
      <Box
        component="header"
        style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}
      >
        <Container size={1152} py="sm">
          <Group justify="space-between">
            <Anchor
              component={Link}
              to="/"
              underline="never"
              fw={600}
              c="var(--mantine-color-text)"
            >
              <Group gap="xs">
                <Link2 size={20} aria-hidden style={{ color: 'var(--mantine-color-anchor)' }} />
                link-go admin
              </Group>
            </Anchor>
            <Group gap="sm">
              <Text size="sm" c="dimmed" visibleFrom="sm">
                {identity.email}
              </Text>
              <ThemeToggle />
            </Group>
          </Group>
        </Container>
      </Box>
      <Container component="main" id="main-content" size={1152} py="lg">
        <Outlet />
      </Container>
    </>
  )
}
