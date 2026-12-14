<p align="center"><img src="apps/web/public/favicon.svg" width="88" height="88" alt="Gole Photos logo"></p>

<h1 align="center">Gole Photos</h1>

<p align="center">An open-source, encrypted alternative to Google Photos.</p>

<p align="center">
  <img alt="TanStack Start" src="https://img.shields.io/badge/TanStack_Start-000000?style=flat-square&logo=reactquery&logoColor=FF4154">
  <img alt="React 19" src="https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white">
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_CSS_v4-0F172A?style=flat-square&logo=tailwindcss&logoColor=38BDF8">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white">
  <img alt="Sanity" src="https://img.shields.io/badge/Sanity-F03E2F?style=flat-square&logo=sanity&logoColor=white">
  <img alt="Mux Player" src="https://img.shields.io/badge/Mux_Player-FA50B5?style=flat-square&logo=mux&logoColor=white">
  <img alt="Material Symbols" src="https://img.shields.io/badge/Material_Symbols-4285F4?style=flat-square&logo=materialdesign&logoColor=white">
  <img alt="Better Auth" src="https://img.shields.io/badge/Better_Auth-000000?style=flat-square&logo=betterauth&logoColor=white">
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-1C1C1C?style=flat-square&logo=supabase&logoColor=3FCF8E">
  <img alt="WebCrypto" src="https://img.shields.io/badge/WebCrypto-AES--256--GCM-2F855A?style=flat-square">
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-blue?style=flat-square"></a>
</p>

Photos and videos are encrypted in your browser before upload and stored as ciphertext in [Sanity](https://www.sanity.io) assets. The item records (wrapped keys and sealed metadata) live in Supabase. You sign in with Google, and only the email addresses you allow can open the library.

<p align="center">
  <img src="docs/screenshots/desktop-photos.webp" alt="Web app: memories row and the timeline grouped by day">
</p>
<p align="center">
  <img src="docs/screenshots/desktop-storage.webp" alt="Web app: manage storage, with photos, videos and bin sizes">
</p>
<p align="center"><sub>Photos are blurred for privacy.</sub></p>

## Features

- **100 GB free.** Sanity's Free plan includes 100 GB of asset storage and 100 GB of bandwidth a month, with no card needed. Only encrypted files go to Sanity and item records live in Supabase, so the library uses no Sanity documents and the 10,000-document limit doesn't apply.
- **Google sign-in, no passphrase.** [Better Auth](https://www.better-auth.com) with Google, limited to an email allowlist. Sessions and the library key live in [Supabase](https://supabase.com).
- **Encrypted at rest.** A random AES-256-GCM key per file, wrapped by a library key. Sanity and anyone with an asset URL only see random bytes.
- **Photos and videos.** Up to 2 GB per file, uploaded in 3 MiB encrypted chunks, played with Mux Player (tracking off).
- **Familiar library.** Justified-rows timeline by capture date (EXIF, MP4 headers, or the file name for WhatsApp-style files), memories, favorites, videos, albums, archive, a bin, recently added, a storage view sorted by size, multi-select and a full-screen viewer. The web and Android apps share the same encrypted flags, so changes show up on both.
- **Light and dark.** Follows your system theme.

## Project structure

```
apps/
  web/          TanStack Start app: UI, server functions and the /api routes
  android/      Native Kotlin and Jetpack Compose app
workers/
  upload/       Cloudflare Worker that takes encrypted uploads (optional)
supabase/       Database schema
docs/           Screenshots for this README
```

## Quick start

1. **Sanity.** Create a project and dataset at [sanity.io/manage](https://www.sanity.io/manage). Add an **Editor** API token, and add every origin the app runs on (e.g. `http://localhost:3000`) under **API → CORS origins**.
2. **Supabase.** Create a project, run [`supabase/schema.sql`](supabase/schema.sql) in the SQL editor, and copy the Postgres connection string from **Connect**.
3. **Google.** In Google Cloud, create an OAuth client (web application) with the redirect URI `http://localhost:3000/api/auth/callback/google`, plus one for each deployed origin.
4. Configure and run:

```bash
cp apps/web/.env.example apps/web/.env
```

```bash
pnpm install && pnpm dev
```

| Variable | Description |
| --- | --- |
| `SANITY_PROJECT_ID` | Project ID |
| `SANITY_DATASET` | Dataset name |
| `SANITY_API_VERSION` | Defaults to `2026-03-01` |
| `SANITY_API_TOKEN` | Editor token, server only |
| `DATABASE_URL` | Supabase Postgres connection string (the pooler one, without `sslmode`) |
| `DATABASE_CA_CERT` | Optional. Supabase's CA certificate (PEM, `\n` for line breaks) to verify TLS. Without it the connection is encrypted but not verified. |
| `BETTER_AUTH_URL` | The app's origin, e.g. `http://localhost:3000` |
| `BETTER_AUTH_SECRET` | 32+ random characters for signing sessions |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth client |
| `ALLOWED_EMAILS` | Comma-separated Google accounts that may sign in |
| `VAULT_KEY_SECRET` | 32 random bytes as base64url. Wraps the library key. **Back it up: lose it and the library can't be opened.** |

Generate each secret with `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.

Upgrading a library that keeps its item records in Sanity documents? Run `node --env-file=apps/web/.env apps/web/scripts/move-items-to-supabase.mjs` once before deploying. It copies the records and checks them, never deletes anything in Sanity, and is safe to run again. Run it once more after the deploy to pick up anything changed in between.

The first sign-in creates the library key. If the library was made with an older passphrase version, you enter that passphrase once and the key moves to Supabase.

## Deploy

The app builds with [Nitro](https://nitro.build), so it runs on Vercel, Netlify, Railway, Fly or any Node 22+ server. On Vercel:

1. Import the repo and set **Root Directory** to `apps/web`. The detected framework preset (Vite) is fine: Nitro writes Vercel's build output itself.
2. Add every variable from `apps/web/.env.example`. Use Supabase's **pooler** connection string for `DATABASE_URL`, because Vercel can't reach the IPv6-only direct host. Set `BETTER_AUTH_URL` to the production URL.
3. Add the production origin to Sanity's CORS origins, and `https://<your-domain>/api/auth/callback/google` to the Google OAuth client.

Uploads go in 3 MiB encrypted chunks, which stay under Vercel's 4.5 MB request limit. The login rate limiter is in memory, so each serverless instance counts on its own.

### Upload Worker (optional)

Every upload byte sent to a Vercel function counts as Fast Origin Transfer, which the Hobby plan caps at 10 GB. `workers/upload/` is a Cloudflare Worker that takes encrypted chunks straight from the clients and forwards them to Sanity, so only a small signed ticket request reaches the server. Without it, uploads go through `/api/blob` as before.

```bash
cd workers/upload
npx wrangler deploy
npx wrangler secret put SANITY_PROJECT_ID
npx wrangler secret put SANITY_DATASET
npx wrangler secret put SANITY_TOKEN
npx wrangler secret put TICKET_KEY
```

`TICKET_KEY` is HMAC-SHA256 of `gole-photos/upload-ticket/v1` keyed with the decoded `VAULT_KEY_SECRET`, as base64url, so the Worker never sees the vault secret. Set `UPLOAD_URL` on the server to the Worker URL, and add your site to `ALLOWED_ORIGINS` in `workers/upload/wrangler.toml`.

## Android app

A native Kotlin and Jetpack Compose app lives in [`apps/android/`](apps/android). The release APK is about 1.6 MB. It signs in with Google through the system account picker and decrypts on the phone with the same format as the web app. It backs up the camera folder (and any folders you choose) automatically in the background, and adds albums, archive, a bin, a storage view and a date scrubber.

<p align="center">
  <img src="docs/screenshots/photos.jpg" width="260" alt="Photos tab: the timeline grouped by day">
  &nbsp;&nbsp;
  <img src="docs/screenshots/collections.jpg" width="260" alt="Collections tab: favorites, videos, archive, bin and storage use">
</p>

<p align="center"><sub>Photos are blurred for privacy.</sub></p>

1. In the same Google Cloud project as the web client, create an **Android** OAuth client with package `com.manishtamang.golephotos` and your signing key's SHA-1.
2. Build with JDK 17 and the Android SDK: `cd apps/android && ./gradlew assembleRelease`. Put your signing details in `apps/android/keystore.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`).
3. Install the APK, enter your server's address and sign in. The phone has to reach the server, so use the deployed HTTPS URL.

## Security

Every key, metadata record and chunk is authenticated with AES-GCM and bound to its item, so swapping, reordering or tampering fails to decrypt. Asset URLs are public on Sanity's CDN but only ever serve ciphertext.

The library key is stored in Supabase, wrapped with `VAULT_KEY_SECRET`. Your server can therefore decrypt the library, so this is not end-to-end encrypted: protect your Google account, your Supabase project and your server's environment. The full format and threat model are in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE). Icons are [Material Symbols](https://fonts.google.com/icons) by Google, under the Apache License 2.0.
