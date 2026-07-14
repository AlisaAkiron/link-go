import { Alert, Button, Center, Group, Loader, Stack, Text, Title } from '@mantine/core'
import { Link } from '@tanstack/react-router'
import { CircleAlert } from 'lucide-react'

export function RoutePending() {
  return (
    <Center py={80}>
      <Loader />
    </Center>
  )
}

export function RouteError({ error, reset }: { error: Error; reset?: () => void }) {
  return (
    <Alert
      variant="light"
      color="red"
      icon={<CircleAlert size={18} aria-hidden />}
      title="Something went wrong"
    >
      <Stack gap="sm" align="flex-start">
        <Text size="sm">{error.message || 'An unexpected error occurred.'}</Text>
        {reset && (
          <Button size="xs" variant="default" onClick={reset}>
            Try again
          </Button>
        )}
      </Stack>
    </Alert>
  )
}

export function RouteNotFound() {
  return (
    <Center py={80}>
      <Stack align="center" gap="sm">
        <Title order={1} size="h3">
          Link not found
        </Title>
        <Text c="dimmed">This short link doesn’t exist or was deleted.</Text>
        <Group>
          <Button component={Link} to="/" variant="light">
            Back to dashboard
          </Button>
        </Group>
      </Stack>
    </Center>
  )
}
