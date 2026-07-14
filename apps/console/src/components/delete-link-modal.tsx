import { Button, Group, Modal, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { deleteLink } from '#/server/links'

export function DeleteLinkModal({
  opened,
  target,
  onClose,
}: {
  opened: boolean
  target: { id: string; slug: string } | null
  onClose: () => void
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  return (
    <Modal
      opened={opened && target !== null}
      onClose={onClose}
      title={`Delete /${target?.slug ?? ''}?`}
      centered
      closeOnClickOutside={!busy}
      closeOnEscape={!busy}
      withCloseButton={!busy}
    >
      <Stack gap="md">
        <Text size="sm" c="dimmed">
          This permanently removes the short link. Anyone opening it afterwards gets a 404.
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            color="red"
            loading={busy}
            onClick={async () => {
              if (!target) {
                return
              }
              setBusy(true)
              try {
                await deleteLink({ data: { id: target.id } })
                notifications.show({ message: `Deleted /${target.slug}` })
                onClose()
                await router.invalidate()
              } catch (error) {
                notifications.show({ color: 'red', message: (error as Error).message })
              } finally {
                setBusy(false)
              }
            }}
          >
            Delete
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
