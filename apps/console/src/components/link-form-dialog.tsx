import { type schema } from '@link-go/core'
import { useForm } from '@tanstack/react-form'
import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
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

const UTM_FIELDS = [
  { name: 'utm_source', label: 'utm_source' },
  { name: 'utm_medium', label: 'utm_medium' },
  { name: 'utm_campaign', label: 'utm_campaign' },
  { name: 'utm_term', label: 'utm_term' },
  { name: 'utm_content', label: 'utm_content' },
] as const

function errorMessage(er: unknown): string {
  if (er && typeof er === 'object' && 'message' in er) {
    return String((er as { message: unknown }).message)
  }
  return String(er)
}

export function LinkFormDialog({ link, trigger }: { link?: Link; trigger: React.ReactElement }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const editing = Boolean(link)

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
    validators: { onChange: formSchema },
    onSubmit: async ({ value }) => {
      const v = submitSchema.parse(value)
      try {
        if (editing && link) {
          await updateLink({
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
          toast.success('Updated')
        } else {
          await createLink({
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
          toast.success('Created')
        }
        setOpen(false)
        form.reset()
        await router.invalidate()
      } catch (error) {
        toast.error((error as Error).message)
      }
    },
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit link' : 'New link'}</DialogTitle>
          <DialogDescription>
            {editing ? 'Update the destination or slug.' : 'Leave slug blank to auto-generate.'}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void form.handleSubmit()
          }}
          className="space-y-4"
        >
          <form.Field name="url">
            {(field) => (
              <div className="space-y-1.5">
                <Label htmlFor={field.name}>Destination URL</Label>
                <Input
                  id={field.name}
                  placeholder="https://example.com/page"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
                {field.state.meta.errors.length > 0 && (
                  <p className="text-sm text-destructive">
                    {field.state.meta.errors.map(errorMessage).join(', ')}
                  </p>
                )}
              </div>
            )}
          </form.Field>
          <form.Field name="slug">
            {(field) => (
              <div className="space-y-1.5">
                <Label htmlFor={field.name}>Slug (optional)</Label>
                <Input
                  id={field.name}
                  placeholder="auto-generated"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
              </div>
            )}
          </form.Field>
          <form.Field name="comment">
            {(field) => (
              <div className="space-y-1.5">
                <Label htmlFor={field.name}>Note (optional)</Label>
                <Input
                  id={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
              </div>
            )}
          </form.Field>
          <div className="space-y-3 rounded-md border border-border p-3">
            <p className="text-sm font-medium text-muted-foreground">UTM parameters (optional)</p>
            {UTM_FIELDS.map((f) => (
              <form.Field key={f.name} name={f.name}>
                {(field) => (
                  <div className="space-y-1.5">
                    <Label htmlFor={field.name}>{f.label}</Label>
                    <Input
                      id={field.name}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                    />
                  </div>
                )}
              </form.Field>
            ))}
          </div>
          <DialogFooter>
            <form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting] as const}>
              {([canSubmit, isSubmitting]) => {
                const idleLabel = editing ? 'Save' : 'Create'
                return (
                  <Button type="submit" disabled={!canSubmit}>
                    {isSubmitting ? 'Saving…' : idleLabel}
                  </Button>
                )
              }}
            </form.Subscribe>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
