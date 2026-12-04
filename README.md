# Encript

A minimal, self-hosted vault that backs up photos and videos to [Sanity](https://www.sanity.io) assets, end-to-end encrypted. Files are encrypted in the browser before upload, so Sanity, the server and anyone holding an asset URL only ever see ciphertext.

Built with TanStack Start, React 19, Tailwind CSS v4, WebCrypto, Argon2id and Mux Player.

The interface follows a familiar photo-library layout: a timeline grouped by month and day, a date-based memories row, Favorites and Videos views, multi-select, and a full-screen viewer. It follows your system's light or dark theme.

## How it works

```
passphrase ─ Argon2id(salt) ─ root key ─┬─ HKDF "kek"  ─ unwraps master key (AES-256-GCM)
                                        └─ HKDF "auth" ─ sent to server, compared as SHA-256

master key ─ wraps a random key per file ─ encrypts:
  • 3 MiB chunks       → Sanity file assets
  • thumbnail (webp)   → Sanity file asset
  • metadata (name, type, size, dimensions) → Sanity document field
```

- **Zero knowledge.** The passphrase and every key derived for encryption stay in the browser. The server only receives an auth key, which is a separate HKDF output and cannot be used to decrypt anything.
- **Per-file keys.** Each file gets a random AES-256-GCM key, wrapped by the master key. Changing the passphrase later only needs one re-wrap.
- **Authenticated everything.** Every blob, key and metadata record uses AES-GCM with associated data bound to the item ID, chunk index and chunk count. Swapping, reordering, truncating or tampering fails to decrypt.
- **No plaintext metadata.** Assets are uploaded as `application/octet-stream` with random filenames. The real filename, type, dimensions, length and capture date are only inside the encrypted metadata.
- **Sorted by capture date.** The capture date comes from EXIF for photos and from the MP4/MOV header for videos, falling back to the file's modified time. Because the date is encrypted, the browser loads the whole library's metadata and sorts it locally. Thumbnails still load only as you scroll.
- **Non-extractable keys.** Unwrapped keys are `CryptoKey`s that JavaScript can use but never read out. By default they live in memory only, and the vault locks on reload, on Lock and after 15 minutes idle.
- **Remember this device (opt-in).** The master key is stored in IndexedDB as a non-extractable `CryptoKey`, with a 30-day rolling session cookie, so a personal computer stays unlocked. The key never goes into a cookie and never reaches the server. Lock removes it from the device.

## Security model

| Protected against | How |
| --- | --- |
| Someone who gets an asset URL | Sanity assets are [always public on the CDN](https://www.sanity.io/docs/content-lake/manage-assets), even in private datasets. Every byte is ciphertext. |
| Anyone querying a public dataset | Vault and item documents use dotted IDs (`encript.*`), which Sanity [never serves without a token](https://www.sanity.io/docs/content-lake/ids), even in public datasets. |
| Sanity, or a leaked read token | Documents hold only wrapped keys and sealed metadata. |
| Someone who finds your deployment | Every write needs a session from the passphrase-derived auth key. Setup needs `SETUP_TOKEN`. Login is rate limited. |
| CSRF, clickjacking, script injection | `Sec-Fetch-Site`/`Origin` checks on mutations, `SameSite=Strict` `__Host-` cookie, nonce-based CSP, `frame-ancestors 'none'`. |

Not protected against, by design:

- **A forgotten passphrase.** There is no recovery. Lose it and the files are gone.
- **A compromised browser or device** while the vault is unlocked.
- **Someone using your browser profile** while "Remember this device" is on. They can open the vault without the passphrase until you press Lock. Only use it on a computer that is yours alone.
- **Metadata visible to Sanity:** item count, upload times and approximate file size (chunk count).
- **Asset listing on a public dataset:** asset documents can't use dotted IDs, so on a public dataset anyone with the project ID and dataset name can list the encrypted blobs (URL, size, upload time) and download the ciphertext. They can't decrypt it or tell which blobs belong to the same image. A private dataset (Growth plan) hides the listing as well.
- **A malicious server operator** serving modified JavaScript. That is true of every web-delivered E2EE app, so self-host it.

See [SECURITY.md](SECURITY.md) for the format specification and how to report issues.

## Setup

### 1. Sanity

1. Create a project and a dataset at [sanity.io/manage](https://www.sanity.io/manage). On the Free plan the dataset is public, and that works. If you're on Growth, make it **private**.
2. Under **API → Tokens**, create a token with the **Editor** role.
3. Under **API → CORS origins**, add every origin the app runs on, such as `http://localhost:3000` and `https://vault.example.com`. **Allow credentials** is not needed. The browser downloads ciphertext straight from `cdn.sanity.io`, and the CDN only answers CORS for listed origins.

No Studio or schema deployment is needed. The app writes two document types, `encriptVault` and `encriptItem`, under dotted IDs (`encript.*`), which Sanity never exposes to unauthenticated queries.

### 2. Environment

```bash
cp .env.example .env
```

| Variable | Description |
| --- | --- |
| `SANITY_PROJECT_ID` | Project ID |
| `SANITY_DATASET` | Dataset name |
| `SANITY_API_VERSION` | Defaults to `2026-03-01` |
| `SANITY_API_TOKEN` | Editor token. Server only, never prefix with `VITE_`. |
| `SESSION_SECRET` | At least 32 random characters, used to sign session cookies |
| `SETUP_TOKEN` | At least 16 characters, needed once to create the vault |

Generate secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

### 3. Run

```bash
pnpm install
```

```bash
pnpm dev
```

Open `http://localhost:3000`, go to **Set up vault**, enter `SETUP_TOKEN` and choose a passphrase. After setup, `SETUP_TOKEN` can't create a second vault, so you can rotate or remove it.

### 4. Deploy

```bash
pnpm build
```

```bash
pnpm preview
```

To deploy, add the adapter for your host from the [TanStack Start hosting guide](https://tanstack.com/start/latest/docs/framework/react/guide/hosting) to `vite.config.ts`. Any Node 22+ host works, such as Vercel, Netlify, Railway or Fly. Uploads are sent in 3 MiB encrypted chunks, so they stay under serverless body limits like Vercel's 4.5 MB. Production must be served over HTTPS, because the session cookie uses the `__Host-` prefix.

The login rate limiter is in memory. On serverless platforms each instance has its own counter, so put the app behind your host's firewall or rate-limiting rules too.

## Videos and limits

- **Player.** Videos play in [Mux Player](https://github.com/muxinc/elements), with tracking and cookies off and no title or metadata passed in. Only the player is used. The Mux video service and `next-video` would need your plaintext video uploaded to their servers, which would defeat the encryption.

- **File size.** Files up to 2 GB are supported. Uploads stream in 3 MiB encrypted chunks, but playback decrypts the whole video in the browser first, so large videos take a moment to open.
- **Playback.** It depends on the browser's codecs. iPhone HEVC `.mov` files play in Safari but not in every Chromium build; they always download intact.
- **Free plan quotas.** The Sanity Free plan hard-caps asset storage and monthly bandwidth, and opening a video downloads all of it from the CDN. Check your limits under **Plan** in [sanity.io/manage](https://www.sanity.io/manage).

## Project structure

```
src/
├── components/
│   ├── auth/          setup and unlock forms
│   ├── layout/        app shell and brand
│   ├── ui/            shared primitives (button, input, field, dialog, notice, progress, spinner)
│   └── vault/         dropzone, upload list, gallery, viewer
├── hooks/             vault context, idle lock, items, uploads, decryption
├── lib/
│   ├── crypto/        browser crypto: KDF, key wrapping, sealing, encoding, AAD labels
│   ├── vault/         encrypt-and-upload and download-and-decrypt pipelines
│   └── protocol.ts    format constants and zod schemas shared by client and server
├── routes/            pages and the /api/blob upload route
├── server/            env, Sanity client, sessions, rate limiting, security headers, server functions
├── router.tsx
└── start.ts           global CSRF and security header middleware
```

## Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Dev server on port 3000 |
| `pnpm build` | Production build |
| `pnpm preview` | Preview the production build locally |
| `pnpm typecheck` | TypeScript check |

## License

[MIT](LICENSE)
