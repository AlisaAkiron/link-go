import { Toaster as Sonner, type ToasterProps } from 'sonner'
import { useTheme } from '#/lib/theme'

export function Toaster(props: ToasterProps) {
  const { mode } = useTheme()
  return <Sonner theme={mode} className="toaster group" {...props} />
}
