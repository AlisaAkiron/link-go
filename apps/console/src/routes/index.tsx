import { createFileRoute } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { LinkFormDialog } from '#/components/link-form-dialog'
import { LinksTable } from '#/components/links-table'
import { Button } from '#/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '#/components/ui/card'
import { overviewStats } from '#/server/analytics'
import { listLinks } from '#/server/links'

export const Route = createFileRoute('/')({
  loader: async () => {
    const links = await listLinks()
    // Analytics reads hit the AE SQL API + require a token; in local dev (no
    // .dev.vars token) or before AE is provisioned they throw. Fail SOFT here so
    // the dashboard still renders with zeros — never fail-soft auth, only analytics.
    let stats: { total30: number; total7: number; perSlug: Record<string, number> } = {
      total30: 0,
      total7: 0,
      perSlug: {},
    }
    try {
      stats = await overviewStats()
    } catch (error) {
      // eslint-disable-next-line no-console -- deliberate fail-soft diagnostic for unavailable analytics
      console.error('overviewStats failed (analytics unavailable, showing zeros):', error)
    }
    return { links, stats }
  },
  component: AdminDashboard,
})

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-3xl font-semibold">{value}</p>
      </CardContent>
    </Card>
  )
}

function AdminDashboard() {
  const { links, stats } = Route.useLoaderData()
  const topSlug = Object.entries(stats.perSlug).toSorted((a, b) => b[1] - a[1])[0]?.[0] ?? '—'

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <LinkFormDialog
          trigger={
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              New link
            </Button>
          }
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total links" value={links.length} />
        <Stat label="Clicks (7d)" value={stats.total7} />
        <Stat label="Clicks (30d)" value={stats.total30} />
        <Stat label="Top link" value={topSlug === '—' ? '—' : `/${topSlug}`} />
      </div>

      <LinksTable links={links} clicks={stats.perSlug} />
    </div>
  )
}
