import { type TopRow } from '@link-go/core'
import { Alert, Anchor, Card, Group, SimpleGrid, Stack, Table, Text, Title } from '@mantine/core'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { CircleAlert, ExternalLink } from 'lucide-react'
import { ClicksChart } from '#/components/clicks-chart'
import { linkAnalytics } from '#/server/analytics'
import { getLink } from '#/server/links'

export const Route = createFileRoute('/links/$id')({
  // loader before head so head() receives a correctly-typed loaderData.
  loader: async ({ params }) => {
    const link = await getLink({ data: { id: params.id } })
    if (!link) {
      throw notFound()
    }
    // linkAnalytics owns its own availability + fail-soft handling.
    const analytics = await linkAnalytics({ data: { slug: link.slug } })
    return { link, analytics }
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData ? `/${loaderData.link.slug}` : 'Link'} — Link GO Admin` }],
  }),
  component: LinkAnalyticsPage,
})

function TopTable({ title, rows }: { title: string; rows: TopRow[] }) {
  return (
    <Card withBorder radius="md" padding="md">
      <Title order={2} size="h5" mb="sm">
        {title}
      </Title>
      <Table>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Source</Table.Th>
            <Table.Th className="num">Clicks</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.length === 0 ? (
            <Table.Tr>
              <Table.Td colSpan={2}>
                <Text c="dimmed" ta="center" py="xs">
                  No data
                </Text>
              </Table.Td>
            </Table.Tr>
          ) : (
            rows.map((r) => (
              <Table.Tr key={r.label}>
                <Table.Td>
                  <Text component="span" display="block" maw={220} truncate title={r.label}>
                    {r.label}
                  </Text>
                </Table.Td>
                <Table.Td className="num">{r.count}</Table.Td>
              </Table.Tr>
            ))
          )}
        </Table.Tbody>
      </Table>
    </Card>
  )
}

function LinkAnalyticsPage() {
  const { link, analytics } = Route.useLoaderData()
  return (
    <Stack gap="lg">
      <div>
        <Title order={1} size="h2">
          /{link.slug}
        </Title>
        <Anchor
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          size="sm"
          c="dimmed"
          style={{ wordBreak: 'break-all' }}
        >
          <Group component="span" gap={4} wrap="nowrap" display="inline-flex">
            {link.url}
            <ExternalLink size={13} aria-hidden style={{ flexShrink: 0 }} />
          </Group>
        </Anchor>
      </div>

      {!analytics.available && (
        <Alert
          variant="light"
          color="yellow"
          icon={<CircleAlert size={18} aria-hidden />}
          title="Analytics unavailable"
        >
          Click data is hidden — the Analytics Engine SQL API is not configured or unreachable.
        </Alert>
      )}

      <Card withBorder radius="md" padding="md">
        <Title order={2} size="h5" c="dimmed" fw={500}>
          Clicks (30d)
        </Title>
        <Text fz={30} fw={600} mb={analytics.available ? 'md' : 0}>
          {analytics.available ? analytics.total : '—'}
        </Text>
        {analytics.available && <ClicksChart series={analytics.series} days={30} />}
      </Card>

      <SimpleGrid cols={{ base: 1, lg: 3 }}>
        <TopTable title="Top referrers" rows={analytics.referrers} />
        <TopTable title="Top countries" rows={analytics.countries} />
        <TopTable title="Devices" rows={analytics.devices} />
      </SimpleGrid>
    </Stack>
  )
}
