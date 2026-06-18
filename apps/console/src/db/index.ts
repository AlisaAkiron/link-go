import { getDb as coreGetDb } from '@link-go/core'
import { env } from 'cloudflare:workers'

export { schema } from '@link-go/core'

export function getDb() {
  return coreGetDb(env.link_go_db)
}
