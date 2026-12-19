# Architecture

## Product boundary

This repository has one active product path and one legacy/experimental path.

- Active app: `osint-core/`
- Legacy/experimental code: `src-tauri/` and the provider crate `osint-core/crates/osint-osint/`

The active product is the Tauri + Rust workspace rooted in `osint-core/`:

- `osint-core/ui/` — frontend rendering, graph interactions, dialogs, attachments, export flows, and the browser-side state model
- `osint-core/crates/osint-app/` — Tauri bootstrap, command registration, and window lifecycle
- `osint-core/crates/osint-ui/` — native command layer for save/open, attachment handling, export, and file-selection operations
- `osint-core/crates/osint-storage/` — authoritative encrypted `.osin` container, format validation, checksum and integrity checks, and safe file IO
- `osint-core/crates/osint-core/` — shared domain logic and runtime model for the active graph workflow

The project intentionally does not make the provider stack part of the active release path. The provider crate remains as isolated legacy/experimental source only.

## Single-authoritative data flow

The active app follows a single data path:

1. The UI mutates in-memory graph state.
2. The UI calls safe Tauri commands exposed by `osint-ui`.
3. `osint-storage` performs schema validation, authenticated encryption, and atomic persistence for `.osin` files.
4. Recovery/autosave stores only graph metadata and references, never raw attachment bytes or plaintext secrets.

This is the authoritative architecture for the product. The frontend does not perform arbitrary filesystem writes or raw `.osin` serialization on its own.

## Security invariants

- `.osin` files use the v3 format with AES-256-GCM; the complete 20-byte header is authenticated as AAD.
- A random 32-byte application key is created in app-local data and held in zeroizing memory while used; no user password is requested or persisted.
- `.osin` files are bound to the local app key. Backing up or moving files to another installation requires securely preserving/transferring that key.
- File paths, attachments, and file tokens are treated as untrusted data and validated before use.
- The app uses a restricted Tauri capability surface and a hard CSP; global Tauri access is not exposed to frontend code.
- Legacy provider code is not wired into the active UI or IPC registry.

## Legacy and experimental zones

The legacy implementation remains separate from the active app and must not be treated as the official runtime path.

- `src-tauri/` is a historical implementation and is not the active product build.
- `osint-core/crates/osint-osint/` contains external enrichment logic and provider integrations, but it is intentionally not part of the active workspace members or app command surface.
- Python sidecars such as the GetContact or Truecaller lookup scripts are archive/legacy artifacts, not active runtime dependencies.

## Release posture

The active product is the workspace under `osint-core/` only. Any code outside that boundary is considered legacy, experimental, or migration-only until it is reintroduced intentionally and validated as part of the supported product path.
