import '@tanstack/react-start/server-only'
import { Pool, type PoolConfig } from 'pg'
import { env } from './env.server'

let pool: Pool | undefined

function ssl(): PoolConfig['ssl'] {
  const ca = env().DATABASE_CA_CERT
  return ca ? { ca: ca.replace(/\\n/g, '\n') } : { rejectUnauthorized: false }
}

export function db(): Pool {
  pool ??= new Pool({ connectionString: env().DATABASE_URL, ssl: ssl(), max: 5 })
  return pool
}
