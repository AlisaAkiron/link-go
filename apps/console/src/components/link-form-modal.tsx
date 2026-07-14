import { type schema } from '@link-go/core'
import { Button, Fieldset, Group, Modal, Stack, Text, TextInput } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useForm } from '@tanstack/react-form'
import { useRouter } from '@tanstack/react-router'
import { useRef } from 'react'
import { z } from 'zod'
import { createLink, updateLink } from '#/server/links'

type Link = typeof schema.links.$inferSelect

// The form stores all fields as strings (defaultValues uses ''); this schema
// must match the form's value shape exactly so the validator input type aligns.
const formSchema = z.object({
  slug: z.string(),
  url: z.url('Enter a valid http(s) URL'),
  comment: z.string(),
  utm_source: z.string(),
  utm_medium: z.string(),
  utm_campaign: z.string(),
  utm_term: z.string(),
  utm_content: z.string(),
})

// Coerces empty strings to undefined at submit time.
const optionalText = z
  .string()
  .trim()
  .transform((s) => (s === '' ? undefined : s))

const submitSchema = z.object({
  slug: optionalText,
  url: z.url('Enter a valid http(s) URL'),
  comment: optionalText,
  utm_source: optionalText,
  utm_medium: optionalText,
  utm_campaign: optionalText,
  utm_term: optionalText,
  utm_content: optionalText,
})

const UTM_FIELDS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'] as const

function errorMessage(er: unknown): string {
  if (er && typeof er === 'object' && 'message' in er) {
    return String((er as { message: unknown }).message)
  }
  return String(er)
}

export function LinkFormModal({
  opened,
  onClose,
  link,
}: {
  opened: boolean
  onClose: () => void
  link?: Link
}) {
  return (
    <Modal opened={opened} onClose={onClose} title={link ? 'Edit link' : 'New link'} centered>
      {/* Modal unmounts its children on close, so the form re-seeds from the
          current row on every open — no stale drafts. */}
      <LinkForm link={link} onDone={onClose} />
    </Modal>
  )
}

function LinkForm({ link, onDone }: { link?: Link; onDone: () => void }) {
  const router = useRouter()
  const editing = Boolean(link)
  const formRef = useRef<HTMLFormElement>(null)

  const form = useForm({
    defaultValues: {
      slug: link?.slug ?? '',
      url: link?.url ?? '',
      comment: link?.comment ?? '',
      utm_source: link?.utm_source ?? '',
      utm_medium: link?.utm_medium ?? '',
      utm_campaign: link?.utm_campaign ?? '',
      utm_term: link?.utm_term ?? '',
      utm_content: link?.utm_content ?? '',
    },
    // Validate on change (keeps state live) but only *show* errors after a
    // field was blurred or a submit was attempted — no shouting mid-typing.
    validators: { onChange: formSchema },
    onSubmit: async ({ value }) => {
      const v = submitSchema.parse(value)
      try {
        if (editing && link) {
          const row = await updateLink({
            data: {
              id: link.id,
              slug: v.slug,
              url: v.url,
              comment: v.comment,
              utm_source: v.utm_source,
              utm_medium: v.utm_medium,
              utm_campaign: v.utm_campaign,
              utm_term: v.utm_term,
              utm_content: v.utm_content,
            },
          })
          notifications.show({ message: `Updated /${row?.slug ?? v.slug ?? ''}` })
        } else {
          const row = await createLink({
            data: {
              slug: v.slug,
              url: v.url,
              comment: v.comment,
              utm_source: v.utm_source,
              utm_medium: v.utm_medium,
              utm_campaign: v.utm_campaign,
              utm_term: v.utm_term,
              utm_content: v.utm_content,
            },
          })
          notifications.show({ message: `Created /${row?.slug ?? v.slug ?? ''}` })
        }
        onDone()
        await router.invalidate()
      } catch (error) {
        notifications.show({ color: 'red', message: (error as Error).message })
      }
    },
  })

  const showError = (meta: { isBlurred: boolean; errors: unknown[] }) =>
    meta.isBlurred || form.state.submissionAttempts > 0
      ? meta.errors.map(errorMessage).join(', ') || undefined
      : undefined

  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit().then(() => {
          // Focus the first invalid field after a rejected submit.
          formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
        })
      }}
    >
      <Stack gap="md">
        <Text size="sm" c="dimmed">
          {editing ? 'Update the destination or slug.' : 'Leave slug blank to auto-generate.'}
        </Text>
        <form.Field name="url">
          {(field) => (
            <TextInput
              label="Destination URL"
              withAsterisk
              type="url"
              name="url"
              spellCheck={false}
              placeholder="https://example.com/page"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(e) => field.handleChange(e.target.value)}
              error={showError(field.state.meta)}
            />
          )}
        </form.Field>
        <form.Field name="slug">
          {(field) => (
            <TextInput
              label="Slug (optional)"
              name="slug"
              spellCheck={false}
              placeholder="auto-generated"
              description="Letters, numbers, - and _ · max 64 characters"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(e) => field.handleChange(e.target.value)}
              error={showError(field.state.meta)}
            />
          )}
        </form.Field>
        <form.Field name="comment">
          {(field) => (
            <TextInput
              label="Note (optional)"
              name="comment"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(e) => field.handleChange(e.target.value)}
              error={showError(field.state.meta)}
            />
          )}
        </form.Field>
        <Fieldset legend="UTM parameters (optional)">
          <Stack gap="sm">
            {UTM_FIELDS.map((name) => (
              <form.Field key={name} name={name}>
                {(field) => (
                  <TextInput
                    label={name}
                    name={name}
                    spellCheck={false}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                    error={showError(field.state.meta)}
                  />
                )}
              </form.Field>
            ))}
          </Stack>
        </Fieldset>
        <Group justify="flex-end">
          <form.Subscribe selector={(s) => s.isSubmitting}>
            {(isSubmitting) => (
              <Button type="submit" loading={isSubmitting}>
                {editing ? 'Save' : 'Create'}
              </Button>
            )}
          </form.Subscribe>
        </Group>
      </Stack>
    </form>
  )
}
