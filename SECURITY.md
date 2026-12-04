# Security

## Reporting a vulnerability

Please report vulnerabilities privately through [GitHub security advisories](../../security/advisories/new), not public issues. Include steps to reproduce and the impact you expect.

## Threat model

| Protected against | How |
| --- | --- |
| Someone who gets an asset URL | Sanity assets are always public on the CDN. Every byte is ciphertext. |
| Anyone querying a public dataset | Vault and item documents use dotted IDs (`encript.*`), which Sanity never serves without a token. |
| Sanity, or a leaked read token | Documents hold only wrapped keys and sealed metadata. |
| Someone who finds your deployment | Every write needs a session from the passphrase-derived auth key. Setup needs `SETUP_TOKEN`. Login is rate limited. |
| CSRF, clickjacking, script injection | `Sec-Fetch-Site`/`Origin` checks, `SameSite=Strict` `__Host-` cookie, nonce-based CSP, `frame-ancestors 'none'`. |

Not protected against, by design:

- **A forgotten passphrase.** There is no recovery.
- **A compromised browser or device** while the vault is unlocked.
- **Someone using your browser profile** while "Remember this device" is on, until you press Lock.
- **Metadata visible to Sanity:** item count, upload times and approximate size (chunk count).
- **Asset listing on a public dataset:** asset documents can't use dotted IDs, so anyone with the project ID and dataset name can list and download the encrypted blobs. They can't decrypt them or tell which blobs belong together. A private dataset (Growth plan) hides the listing.
- **A malicious server operator** serving modified JavaScript, as with every web-delivered E2EE app. Self-host it.

## Format specification (v1)

The protocol labels, Sanity document IDs and storage names use the prefix `encript`, the project's original name. They are part of the stored format and stay the same so existing vaults keep working.

### Key derivation

| Step | Algorithm | Parameters |
| --- | --- | --- |
| Root key | Argon2id | 64 MiB memory, 3 iterations, parallelism 1, 16-byte random salt, 32-byte output |
| KEK | HKDF-SHA-256 | info `encript/v1/kek`, AES-256-GCM, non-extractable |
| Auth key | HKDF-SHA-256 | info `encript/v1/auth`, 32 bytes, sent to the server |

The passphrase is NFKC-normalized before derivation. The KDF parameters and salt are stored on the vault document and returned before login, as in other zero-knowledge designs. The server stores `SHA-256(authKey)` and compares it in constant time.

### Keys

| Key | Wrapped by | AAD |
| --- | --- | --- |
| Master key (AES-256) | KEK | `encript/v1/vault` |
| File key (AES-256, one per item) | Master key | `encript/v1/key/{itemId}` |

Wrapping uses AES-256-GCM with a random 96-bit IV, stored as `{ iv, data }` in base64.

### Payloads

| Payload | Key | AAD | Stored as |
| --- | --- | --- | --- |
| Metadata JSON | File key | `encript/v1/meta/{itemId}` | `{ iv, data }` on the item document |
| Thumbnail | File key | `encript/v1/thumb/{itemId}` | File asset |
| Chunk *i* of *n* | File key | `encript/v1/chunk/{itemId}/{i}/{n}` | File asset |
| Flags JSON (`favorite`) | File key | `encript/v1/flags/{itemId}` | Optional `{ iv, data }` on the item document; absent means no flags |

Binary blobs are `"ENC" 0x01 ‖ IV (12 bytes) ‖ ciphertext ‖ tag (16 bytes)`. Chunks hold at most 3 MiB of plaintext. The server rejects uploads without the magic prefix and anything over the maximum blob size.

### Remembered devices

With "Remember this device", the unwrapped master key is stored in IndexedDB as a non-extractable `CryptoKey`, tagged with the vault salt. Page scripts can use it to decrypt but cannot export its bytes. On load, the key is used only if its salt matches the vault and the server session can be resumed. Lock, an expired session or a salt mismatch deletes it.

### Server-side controls

- Signed `HttpOnly`, `Secure`, `SameSite=Strict`, `__Host-` session cookie. It lasts 12 hours, or 30 days (rolling) when "Remember this device" is on.
- `Sec-Fetch-Site` / `Origin` CSRF validation on every non-GET request.
- Per-IP rate limiting on setup and unlock: 5 attempts per 15 minutes per instance. The client IP comes from `X-Forwarded-For`, which a client can spoof unless the app runs behind a proxy that overwrites it. Most managed hosts do; on a bare server, put one in front.
- Nonce-based Content-Security-Policy, HSTS, `nosniff`, `no-referrer`, `frame-ancestors 'none'`, COOP and CORP.
- Every server function validates input with zod. The Sanity token never leaves the server.
