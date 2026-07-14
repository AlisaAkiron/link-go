import { Anchor, type AnchorProps } from '@mantine/core'
import { createLink, type LinkComponent } from '@tanstack/react-router'
import { type Ref } from 'react'

// Mantine's polymorphic `component` prop drops TanStack Router's typed-link
// generics (to/params). createLink() wraps the styled Anchor so `to`/`params`
// stay fully type-checked. See TanStack Router "createLink" docs.
// React 19: ref is a normal prop, no forwardRef needed.
type MantineAnchorProps = Omit<AnchorProps, 'href'> & {
  className?: string
  ref?: Ref<HTMLAnchorElement>
}

function BaseAnchor({ ref, ...props }: MantineAnchorProps) {
  return <Anchor ref={ref} {...props} />
}

const CreatedLink = createLink(BaseAnchor)

export const RouterAnchor: LinkComponent<typeof BaseAnchor> = (props) => (
  <CreatedLink preload="intent" {...props} />
)
