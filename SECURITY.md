# Security

## Reporting a vulnerability

Please report vulnerabilities privately through [GitHub security advisories](../../security/advisories/new), not public issues. Include steps to reproduce and the impact you expect.

## Threat model

Gole Photos encrypts everything before it reaches Sanity, but the library key is held by your server. It is not end-to-end encrypted.

| Protected against | How |
| --- | --- |
| Someone who gets an asset URL | Sanity assets are always public on the CDN. Every byte is ciphertext. |
| Anyone querying a public dataset | Item records live in Supabase, not Sanity. The dataset only holds encrypted files and the legacy vault document, which uses a dotted ID (`encript.vault`) that Sanity never serves without a token. |
| Sanity, or a leaked Sanity token | Sanity holds only ciphertext blobs. Wrapped file keys and sealed metadata are in Supabase, and the library key is not in Sanity. |
| A leaked Supabase database alone | The library key is stored wrapped with `VAULT_KEY_SECRET`, which lives only in the server environment. |
| Other Google accounts | Only verified emails in `ALLOWED_EMAILS` can create an account or use a session, checked on every request. |
| CSRF, clickjacking, script injection | `Sec-Fetch-Site`/`Origin` checks on mutations, Better Auth origin checks, nonce-based CSP, `frame-ancestors 'none'`. |

Not protected against, by design:

- **Someone who controls your Google account** can sign in and open the library.
- **Someone with both your Supabase database and your server environment**, or with your running server, can decrypt everything.
- **Losing `VAULT_KEY_SECRET`.** The stored key can't be unwrapped without it. If the library came from a passphrase vault, the passphrase still recovers it: clear the `vault_key` row and sign in again.
- **Metadata visible to Sanity and Supabase:** item count, upload times and approximate size (chunk count).
- **Asset listing on a public dataset:** anyone with the project ID and dataset name can list and download the encrypted blobs, but not decrypt them.
- **A malicious server operator** serving modified JavaScript. Self-host it.

Uploads can go through a Cloudflare Worker (`workers/upload/`) instead of the server. It accepts only blobs with the encrypted format header and a valid ticket signed by the server, which expires after an hour. It holds a Sanity write token and a ticket key derived from `VAULT_KEY_SECRET`, never the secret itself, so it can store ciphertext but can't decrypt anything.

Video playback on the web goes through a same-origin service worker (`/stream-sw.js`). The page hands it the item's non-extractable file key, and it downloads and decrypts only the chunks the player asks for, keeping a few of them in memory. Nothing decrypted is written to disk or the HTTP cache.

## Format specification (v1)

The protocol labels, Sanity document IDs and storage names use the prefix `encript`, the project's original name. They are part of the stored format and stay the same so existing vaults keep working.

### Library key

The library key (AES-256) is generated once on the server and stored in the Supabase table `vault_key`, sealed with AES-256-GCM under `VAULT_KEY_SECRET` (AAD `gole-photos/vault-key/v1`). After Google sign-in, the browser fetches it from a session-gated server function and imports it as a non-extractable `CryptoKey`.

### Legacy passphrase vault

Libraries created before Google sign-in have a passphrase vault document. The passphrase is used once to move its master key into `vault_key`. The server checks the auth key against the stored verifier and checks that the key unwraps an existing file key before storing it.

| Step | Algorithm | Parameters |
| --- | --- | --- |
| Root key | Argon2id | 64 MiB memory, 3 iterations, parallelism 1, 16-byte random salt, 32-byte output |
| KEK | HKDF-SHA-256 | info `encript/v1/kek`, AES-256-GCM, non-extractable |
| Auth key | HKDF-SHA-256 | info `encript/v1/auth`, 32 bytes, sent to the server |

The passphrase is NFKC-normalized before derivation. The KDF parameters, salt and wrapped key are stored on the vault document and only returned to a signed-in, allowed account that still needs the one-time move. The server stores `SHA-256(authKey)` and compares it in constant time.

### Keys

| Key | Wrapped by | AAD |
| --- | --- | --- |
| Library key, legacy vaults only (AES-256) | Passphrase KEK | `encript/v1/vault` |
| File key (AES-256, one per item) | Library key | `encript/v1/key/{itemId}` |

Wrapping uses AES-256-GCM with a random 96-bit IV, stored as `{ iv, data }` in base64.

### Payloads

| Payload | Key | AAD | Stored as |
| --- | --- | --- | --- |
| Metadata JSON | File key | `encript/v1/meta/{itemId}` | `{ iv, data }` in the item's `vault_items` row |
| Thumbnail | File key | `encript/v1/thumb/{itemId}` | File asset |
| Chunk *i* of *n* | File key | `encript/v1/chunk/{itemId}/{i}/{n}` | File asset |
| Flags JSON (`favorite`, `archived`, `trashedAt`, `albums`) | File key | `encript/v1/flags/{itemId}` | Optional `{ iv, data }` in the item's `vault_items` row; absent means no flags. Clients keep fields they don't know. |

Binary blobs are `"ENC" 0x01 ‖ IV (12 bytes) ‖ ciphertext ‖ tag (16 bytes)`. Chunks hold at most 3 MiB of plaintext. The server rejects uploads without the magic prefix and anything over the maximum blob size.

### Server-side controls

- Google sign-in through Better Auth. Email and password sign-in is disabled. Sessions last 30 days and are stored in Supabase.
- `ALLOWED_EMAILS` is enforced when an account is created and again on every server function and upload.
- Every Supabase table has row-level security enabled with no policies, and the `anon` and `authenticated` roles have no access. Only the server's direct Postgres connection can read them.
- `Sec-Fetch-Site` / `Origin` CSRF validation on every non-GET request.
- The one-time passphrase move is rate limited to 5 attempts per 15 minutes per instance.
- Nonce-based Content-Security-Policy, HSTS, `nosniff`, `no-referrer`, `frame-ancestors 'none'`, COOP and CORP.
- Every server function validates input with zod. The Sanity token, Google secret and `VAULT_KEY_SECRET` never leave the server.
