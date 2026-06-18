// src/routes/links.$id.tsx
import { type TopRow } from '@link-go/core'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { Card, CardContent, CardHeader, CardTitle } from '#/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table'
import { linkAnalytics } from '#/server/analytics'
import { getLink } from '#/server/links'

export const Route = createFileRoute('/links/$id')({
  loader: async ({ params }) => {
    const link = await getLink({ data: { id: params.id } })
    if (!link) {
      throw notFound()
    }
    // Fail SOFT on analytics (AE token/provisioning), same rationale as the dashboard.
    let analytics: {
      total: number
      series: { bucket: number; count: number }[]
      referrers: TopRow[]
      countries: TopRow[]
      devices: TopRow[]
    } = { total: 0, series: [], referrers: [], countries: [], devices: [] }
    try {
      analytics = await linkAnalytics({ data: { slug: link.slug } })
    } catch (error) {
      // eslint-disable-next-line no-console -- deliberate fail-soft diagnostic for unavailable analytics
      console.error('linkAnalytics failed (analytics unavailable, showing empty):', error)
    }
    return { link, analytics }
  },
  component: LinkAnalyticsPage,
})

function TopTable({ title, rows }: { title: string; rows: TopRow[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Source</TableHead>
              <TableHead className="text-right">Clicks</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={2} className="text-center text-muted-foreground">
                  No data
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r) => (
                <TableRow key={r.label}>
                  <TableCell className="max-w-[24ch] truncate">{r.label}</TableCell>
                  <TableCell className="text-right">{r.count}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

function LinkAnalyticsPage() {
  const { link, analytics } = Route.useLoaderData()
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">/{link.slug}</h1>
        <a href={link.url} className="text-sm text-muted-foreground hover:underline">
          {link.url}
        </a>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Clicks (30d)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold">{analytics.total}</p>
          </CardContent>
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <TopTable title="Top referrers" rows={analytics.referrers} />
        <TopTable title="Top countries" rows={analytics.countries} />
        <TopTable title="Devices" rows={analytics.devices} />
      </div>
    </div>
  )
}
