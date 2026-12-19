# Final release audit

## Scope and verification status

This audit covers the active product path only: the Tauri app rooted in `osint-core/`.

We verified the following with fresh commands:

- `cargo test --workspace` from `osint-core/`
- `cargo clippy --workspace --all-targets -- -D warnings` from `osint-core/`
- `cargo build --workspace` from `osint-core/`
- `cargo run -p osint-app --manifest-path .\osint-core\Cargo.toml` (smoke launch)

The user explicitly required that no manual GUI or end-to-end validation be claimed as complete by the agent. This audit therefore distinguishes between code-level verification and manual UI checks that must be performed by a human later.

## Verified status of the active app

### Product boundary

- The active workspace is `osint-core/`.
- The active Rust workspace members are limited to:
  - `crates/osint-app`
  - `crates/osint-core`
  - `crates/osint-storage`
  - `crates/osint-ui`
- The provider crate `osint-core/crates/osint-osint/` is not part of the active member list and is not registered in the active Tauri command graph.
- The root `src-tauri/` implementation remains a legacy/experimental path and is not the active product build.

### Security posture

- `.osin` persistence is handled by the Rust storage layer, not by frontend filesystem API calls.
- The active `save/open` path uses the v3 `.osin` container with AES-256-GCM and a random 32-byte app-local key; the complete header is authenticated as AAD.
- No user password prompt or password parameter remains in the active `.osin` UI/command flow. v2 files are intentionally incompatible.
- file paths, attachment metadata, and graph snapshots are validated before use.
- The frontend is not writing sensitive files directly.
- The Tauri config restricts access and does not expose the global Tauri object to the web layer.
- The CSP is locked down and production devtools are disabled.

### UI safety review

The active UI contains multiple dynamic DOM insertions, but the high-risk user-controlled values are handled through safe DOM APIs or sanitized text assignment. The remaining `innerHTML` uses static templates, generated labels or object literals, and does not insert untrusted `.osin` content directly into raw HTML strings in the active runtime path.

This is not a substitute for a full browser XSS suite, but it is the current code-level state after the active release hardening pass.

## What is intentionally out of scope for the active product

The following are kept outside the active product path and must not be treated as supported runtime functionality:

- provider runtime / enrichment stack
- Python sidecars for GetContact / Truecaller
- Abstract API integration code
- legacy `src-tauri/` workflow

These remain exploratory, historical, or migration-only artifacts unless they are intentionally reintroduced and validated as part of the supported release path.

## Honest release assessment

### Current status: release-ready for code-level verification, not for manual GUI sign-off

The active workspace is currently in a strong state for code-level review:

- workspace builds cleanly
- tests pass
- clippy passes at warning-free level
- app starts successfully in smoke mode
- provider runtime is removed from the active product path
- the active `.osin` save/open flow is Rust-owned and encrypted

However, the following remain unverified by the agent and must be confirmed later by the human operator:

- end-to-end save/open with real graph data
- end-to-end attachment import and recovery
- wrong-key / malformed-file UX (the active app key is implicit; no password prompt exists)
- export workflows in the app UI
- visual interaction and manual usability testing
- installer/package signing and clean-machine install validation

## Final verdict

The active codebase is now aligned with the requirement to have a single authoritative product path and to keep provider/runtime code out of the active app.

The verified state is:

- provider-free active product path
- encrypted persistence in the active storage layer
- active workspace build/test/clippy clean
- honest documentation of remaining manual verification gaps

This does not claim a full manual UI acceptance sign-off. It only confirms the code-level release posture and the intentional separation of legacy/provider code from the active app.
