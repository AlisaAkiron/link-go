import { type schema } from '@link-go/core'
import { MantineProvider } from '@mantine/core'
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { Profiler, act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import { LinksTable } from '#/components/links-table'

// The table and its modals call server functions whose module imports
// `cloudflare:workers`, which cannot resolve outside the worker runtime.
vi.mock('#/server/links', () => ({
  toggleLink: vi.fn(),
  createLink: vi.fn(),
  updateLink: vi.fn(),
  deleteLink: vi.fn(),
}))

type Link = typeof schema.links.$inferSelect

// jsdom lacks matchMedia; MantineProvider needs it to resolve `auto` scheme.
window.matchMedia = ((query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener: () => {},
  removeListener: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia

// jsdom also lacks ResizeObserver; Table.ScrollContainer's ScrollArea observes it.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
window.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver
;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true

const row = {
  id: '01977f00-0000-7000-8000-00000000000a',
  slug: 'hop',
  url: 'https://example.com/a',
  comment: null,
  enabled: true,
  created_at: 1_752_480_000,
  updated_at: 1_752_480_000,
  expires_at: null,
  utm_source: null,
  utm_medium: null,
  utm_campaign: null,
  utm_term: null,
  utm_content: null,
} as unknown as Link

// Unbounded re-rendering starves the microtask queue, so a hang here would
// also starve vitest's own timeout timer. The Profiler circuit-breaker
// unmounts the tree from inside the loop's own microtask queue instead,
// returning control to the test with `commits` as the verdict.
const COMMIT_BREAKER = 80

test('a filter keystroke settles instead of re-render looping', async () => {
  let commits = 0
  const container = document.body.appendChild(document.createElement('div'))
  const root = createRoot(container)

  const harness = (
    <MantineProvider>
      <Profiler
        id="links-table"
        onRender={() => {
          commits++
          if (commits === COMMIT_BREAKER) {
            queueMicrotask(() => root.unmount())
          }
        }}
      >
        <LinksTable links={[row]} clicks={{ hop: 3 }} total={1} appHost="alink.moe" />
      </Profiler>
    </MantineProvider>
  )

  const rootRoute = createRootRoute({ component: () => harness })
  const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: '/' })
  const detailRoute = createRoute({ getParentRoute: () => rootRoute, path: '/links/$id' })
  const router = createRouter({
    routeTree: rootRoute.addChildren([indexRoute, detailRoute]),
    history: createMemoryHistory(),
  })

  await act(async () => {
    root.render(<RouterProvider router={router as never} />)
  })

  const input = container.querySelector<HTMLInputElement>('input[type="search"]')
  expect(input).not.toBeNull()

  await act(async () => {
    const setValue = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value',
    )?.set
    setValue?.call(input, 'h')
    input?.dispatchEvent(new Event('input', { bubbles: true }))
  })

  expect(commits).toBeLessThan(COMMIT_BREAKER)
  expect(container.textContent).toContain('/hop')
  await act(async () => root.unmount())
})
