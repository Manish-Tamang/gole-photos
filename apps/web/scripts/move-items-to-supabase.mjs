import { readFileSync } from 'node:fs'
import pg from 'pg'

const env = process.env
for (const name of ['DATABASE_URL', 'SANITY_PROJECT_ID', 'SANITY_DATASET', 'SANITY_API_TOKEN']) {
  if (!env[name]) throw new Error(`Missing ${name}`)
}

const apiVersion = env.SANITY_API_VERSION || '2026-03-01'
const query = `*[_type == "encriptItem"]{
  "id": itemId, _createdAt, _updatedAt, key, meta, flags,
  "thumb": thumb._ref, "chunks": chunks[]._ref,
  "thumbUrl": thumb->url, "chunkUrls": chunks[]->url
}`
const response = await fetch(
  `https://${env.SANITY_PROJECT_ID}.api.sanity.io/v${apiVersion}/data/query/${env.SANITY_DATASET}?query=${encodeURIComponent(query)}&perspective=raw`,
  { headers: { Authorization: `Bearer ${env.SANITY_API_TOKEN}` } },
)
if (!response.ok) throw new Error(`Sanity query failed: ${response.status}`)
const items = (await response.json()).result

const urlFor = (assetId) => {
  const match = /^file-([a-f0-9]{40})-([a-z0-9]{1,16})$/.exec(assetId)
  if (!match) throw new Error(`Unexpected asset id ${assetId}`)
  return `https://cdn.sanity.io/files/${env.SANITY_PROJECT_ID}/${env.SANITY_DATASET}/${match[1]}.${match[2]}`
}

const broken = items.filter(
  (item) =>
    !item.id ||
    !item.key ||
    !item.meta ||
    !Array.isArray(item.chunks) ||
    item.chunks.length === 0 ||
    item.chunks.some((ref, index) => !ref || urlFor(ref) !== item.chunkUrls[index]) ||
    (item.thumb ? urlFor(item.thumb) !== item.thumbUrl : false),
)
if (broken.length) {
  console.error(`Stopping: ${broken.length} items have missing parts or URLs that don't match their asset ids`)
  console.error(broken.slice(0, 5).map((item) => item.id))
  process.exit(1)
}

const pool = new pg.Pool({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 4 })
await pool.query(readFileSync(new URL('../../../supabase/schema.sql', import.meta.url), 'utf8'))

const existing = new Map(
  (await pool.query('select id, updated_at from vault_items')).rows.map((row) => [row.id, row.updated_at.getTime()]),
)

let inserted = 0
let updated = 0
for (const item of items) {
  const known = existing.get(item.id)
  if (known === undefined) {
    await pool.query(
      `insert into vault_items (id, created_at, key, meta, flags, thumb, chunks)
       values ($1, $2, $3, $4, $5, $6, $7) on conflict (id) do nothing`,
      [item.id, item._createdAt, item.key, item.meta, item.flags ?? null, item.thumb ?? null, item.chunks],
    )
    inserted++
  } else if (Date.parse(item._updatedAt) > known) {
    await pool.query('update vault_items set flags = $2, updated_at = now() where id = $1', [item.id, item.flags ?? null])
    updated++
  }
}

const inSanity = new Set(items.map((item) => item.id))
const { rows } = await pool.query('select id from vault_items')
const onlyInSupabase = rows.filter((row) => !inSanity.has(row.id)).length
await pool.end()

console.log(
  JSON.stringify({ sanityItems: items.length, inserted, flagsUpdated: updated, supabaseRows: rows.length, onlyInSupabase }),
)
