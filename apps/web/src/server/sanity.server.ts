import '@tanstack/react-start/server-only'
import { createClient, type SanityClient } from '@sanity/client'
import { env } from './env.server'

let client: SanityClient | undefined

export function sanity(): SanityClient {
  if (client) return client
  const config = env()
  client = createClient({
    projectId: config.SANITY_PROJECT_ID,
    dataset: config.SANITY_DATASET,
    apiVersion: config.SANITY_API_VERSION,
    token: config.SANITY_API_TOKEN,
    useCdn: false,
    perspective: 'raw',
  })
  return client
}

export const VAULT_ID = 'encript.vault'
export const VAULT_TYPE = 'encriptVault'
export const ITEM_TYPE = 'encriptItem'
export const itemDocumentId = (id: string) => `encript.item.${id}`
