import { TanStackDevtools } from '@tanstack/react-devtools'
import { HeadContent, Link, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import { createServerFn } from '@tanstack/react-start'
import { Link2 } from 'lucide-react'
import { ThemeToggle } from '#/components/theme-toggle'
import { Toaster } from '#/components/ui/sonner'
import { ThemeProvider, themeInitScript } from '#/lib/theme'
import { accessAuthMiddleware } from '#/server/middleware/auth'
import appCss from '../styles.css?url'

// Gated like every console server fn; the middleware injects context.identity.
const getIdentity = createServerFn({ method: 'GET' })
  .middleware([accessAuthMiddleware])
  .handler(async ({ context }) => context.identity)

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Link GO Admin' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', type: 'image/svg+xml', href: '/logo.svg' },
      { rel: 'shortcut icon', href: '/favicon.ico' },
      {
        rel: 'apple-touch-icon',
        sizes: '180x180',
        href: '/apple-touch-icon.png',
      },
      { rel: 'manifest', href: '/site.webmanifest' },
    ],
  }),
  // loader runs server-side during SSR BEFORE render, so the gate never
  // flashes unauthenticated UI. In dev, getIdentity resolves to DEV_IDENTITY
  // synchronously (no network). The whole host is the authenticated shell.
  loader: async () => {
    const identity = await getIdentity()
    return { identity }
  },
  shellComponent: RootDocument,
  component: AuthenticatedLayout,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <ThemeProvider>
          {children}
          <Toaster />
        </ThemeProvider>
        <Scripts />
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
    <div className="min-h-dvh bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between p-4">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <Link2 className="h-5 w-5 text-primary" />
            link-go admin
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-muted-foreground sm:inline">{identity.email}</span>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl p-4 sm:p-6">
        <Outlet />
      </main>
    </div>
  )
}
