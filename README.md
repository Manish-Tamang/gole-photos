<p align="center"><img src="public/favicon.svg" width="88" height="88" alt="Gole Photos logo"></p>

<h1 align="center">Gole Photos</h1>

<p align="center">An open-source, end-to-end encrypted alternative to Google Photos.</p>

<p align="center">
  <img alt="TanStack Start" src="https://img.shields.io/badge/TanStack_Start-000000?style=flat-square&logo=reactquery&logoColor=FF4154">
  <img alt="React 19" src="https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white">
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_CSS_v4-0F172A?style=flat-square&logo=tailwindcss&logoColor=38BDF8">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white">
  <img alt="Sanity" src="https://img.shields.io/badge/Sanity-F03E2F?style=flat-square&logo=sanity&logoColor=white">
  <img alt="Mux Player" src="https://img.shields.io/badge/Mux_Player-FA50B5?style=flat-square&logo=mux&logoColor=white">
  <img alt="Material Symbols" src="https://img.shields.io/badge/Material_Symbols-4285F4?style=flat-square&logo=materialdesign&logoColor=white">
  <img alt="WebCrypto" src="https://img.shields.io/badge/WebCrypto-AES--256--GCM-2F855A?style=flat-square">
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-blue?style=flat-square"></a>
</p>

Photos and videos are encrypted in your browser before upload and stored as ciphertext in [Sanity](https://www.sanity.io) assets. Sanity, the server and anyone with an asset URL only ever see random bytes.

## Features

- **100 GB free.** Sanity's Free plan includes 100 GB of asset storage and 100 GB of bandwidth a month, with no card needed. Each photo or video uses one of its 10,000 documents.
- **End-to-end encrypted.** Argon2id passphrase, a random AES-256-GCM key per file, nothing readable leaves the browser.
- **Photos and videos.** Up to 2 GB per file, uploaded in 3 MiB encrypted chunks, played with Mux Player (tracking off).
- **Familiar library.** Justified-rows timeline by capture date (EXIF and MP4 headers), memories, favorites, videos, multi-select and a full-screen viewer.
- **Remember this device.** Optional, for a computer that's yours alone. The key stays in the browser as a non-extractable `CryptoKey`.
- **Light and dark.** Follows your system theme.

## Quick start

1. Create a project and dataset at [sanity.io/manage](https://www.sanity.io/manage). The Free plan's public dataset works; on Growth, make it private.
2. Add an **Editor** API token, and add every origin the app runs on (e.g. `http://localhost:3000`) under **API → CORS origins**.
3. Configure and run:

```bash
cp .env.example .env
```

```bash
pnpm install && pnpm dev
```

4. Open `http://localhost:3000/setup`, enter `SETUP_TOKEN` and choose a passphrase. There is no recovery if you lose it.

| Variable | Description |
| --- | --- |
| `SANITY_PROJECT_ID` | Project ID |
| `SANITY_DATASET` | Dataset name |
| `SANITY_API_VERSION` | Defaults to `2026-03-01` |
| `SANITY_API_TOKEN` | Editor token, server only |
| `SESSION_SECRET` | 32+ random characters for signing cookies |
| `SETUP_TOKEN` | 16+ characters, used once to create the vault |

Generate secrets with `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.

## Deploy

Add your host's adapter from the [TanStack Start hosting guide](https://tanstack.com/start/latest/docs/framework/react/guide/hosting) to `vite.config.ts`, then `pnpm build`. Serve over HTTPS and add the production origin to Sanity's CORS origins.

## Security

Keys, metadata and every chunk are authenticated with AES-GCM and bound to their item, so swapping, reordering or tampering fails to decrypt. On a public dataset, anyone can list the encrypted blobs and their sizes, but not read them. A forgotten passphrase or a compromised unlocked device can't be protected against.

The full format and threat model are in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE). Icons are [Material Symbols](https://fonts.google.com/icons) by Google, under the Apache License 2.0.
