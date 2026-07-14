import { type TimePoint } from '@link-go/core'
import { Box, Group, Text, Tooltip } from '@mantine/core'

const DAY_MS = 86_400_000

function formatDay(bucketSeconds: number): string {
  const d = new Date(bucketSeconds * 1000)
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`
}

// Dependency-free daily-clicks bar chart. Fills in zero-click days so gaps read
// as gaps, not as missing bars. `days` sets the window width.
export function ClicksChart({ series, days = 30 }: { series: TimePoint[]; days?: number }) {
  const byBucket = new Map(series.map((p) => [Math.floor(p.bucket / 86_400) * 86_400, p.count]))
  const todayUtc = Math.floor(Date.now() / DAY_MS) * DAY_MS

  const bars = Array.from({ length: days }, (_, i) => {
    const dayStartMs = todayUtc - (days - 1 - i) * DAY_MS
    const bucketSeconds = dayStartMs / 1000
    return { bucketSeconds, count: byBucket.get(bucketSeconds) ?? 0 }
  })

  const max = Math.max(1, ...bars.map((b) => b.count))
  const totalWindow = bars.reduce((sum, b) => sum + b.count, 0)

  if (totalWindow === 0) {
    return (
      <Text c="dimmed" size="sm">
        No clicks recorded in the last {days} days.
      </Text>
    )
  }

  return (
    <Group gap={3} align="flex-end" h={120} wrap="nowrap" aria-hidden>
      {bars.map((b) => (
        <Tooltip
          key={b.bucketSeconds}
          label={`${formatDay(b.bucketSeconds)}: ${b.count} ${b.count === 1 ? 'click' : 'clicks'}`}
          withArrow
        >
          <Box
            style={{
              flex: 1,
              height: `${Math.max(2, (b.count / max) * 100)}%`,
              minWidth: 3,
              borderRadius: 'var(--mantine-radius-sm)',
              background:
                b.count === 0
                  ? 'var(--mantine-color-default-border)'
                  : 'var(--mantine-primary-color-filled)',
            }}
          />
        </Tooltip>
      ))}
    </Group>
  )
}
