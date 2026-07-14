import { Alert, Button, Group, Paper, SimpleGrid, Stack, Text, Title } from '@mantine/core'
import { createFileRoute, getRouteApi } from '@tanstack/react-router'
import { CircleAlert, Plus } from 'lucide-react'
import { useState } from 'react'
import { LinkFormModal } from '#/components/link-form-modal'
import { LinksTable } from '#/components/links-table'
import { overviewStats } from '#/server/analytics'
import { listLinks } from '#/server/links'

const rootApi = getRouteApi('__root__')

export const Route = createFileRoute('/')({
  // loader before head so route type inference feeds loaderData.
  loader: async () => {
    // overviewStats owns its own availability + fail-soft handling, so the
    // dashboard renders even when Analytics Engine is unconfigured/unreachable.
    const [linksResult, stats] = await Promise.all([
      listLinks({ data: { size: 100 } }),
      overviewStats(),
    ])
    return { links: linksResult.links, total: linksResult.total, stats }
  },
  head: () => ({ meta: [{ title: 'Dashboard — Link GO Admin' }] }),
  component: AdminDashboard,
})

function Stat({ label, value, title }: { label: string; value: number | string; title?: string }) {
  return (
    <Paper withBorder radius="md" p="md">
      <Text size="sm" fw={500} c="dimmed">
        {label}
      </Text>
      <Text fz={30} fw={600} lh={1.3} truncate title={title}>
        {value}
      </Text>
    </Paper>
  )
}

function AdminDashboard() {
  const { links, total, stats } = Route.useLoaderData()
  const { appHost } = rootApi.useLoaderData()
  const [createOpen, setCreateOpen] = useState(false)

  const topSlug = stats.available
    ? (Object.entries(stats.perSlug).toSorted((a, b) => b[1] - a[1])[0]?.[0] ?? '—')
    : '—'

  return (
    <Stack gap="lg">
      <Group justify="space-between">
        <Title order={1} size="h2">
          Dashboard
        </Title>
        <Button leftSection={<Plus size={16} aria-hidden />} onClick={() => setCreateOpen(true)}>
          New link
        </Button>
      </Group>

      {!stats.available && (
        <Alert
          variant="light"
          color="yellow"
          icon={<CircleAlert size={18} aria-hidden />}
          title="Analytics unavailable"
        >
          Click counts are hidden — the Analytics Engine SQL API is not configured or unreachable.
          Link management still works normally.
        </Alert>
      )}

      <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }}>
        <Stat label="Total links" value={total} />
        <Stat label="Clicks (7d)" value={stats.available ? stats.total7 : '—'} />
        <Stat label="Clicks (30d)" value={stats.available ? stats.total30 : '—'} />
        <Stat
          label="Top link"
          value={topSlug === '—' ? '—' : `/${topSlug}`}
          title={topSlug === '—' ? undefined : `/${topSlug}`}
        />
      </SimpleGrid>

      <LinksTable links={links} clicks={stats.perSlug} total={total} appHost={appHost} />

      <LinkFormModal opened={createOpen} onClose={() => setCreateOpen(false)} />
    </Stack>
  )
}
