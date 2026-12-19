# Legacy Tauri implementation

This directory is not part of the active application. The product workspace is `osint-core/`; its `crates/osint-storage` implementation is the sole authoritative `.osin` writer/reader used by the running UI.

Do not build, ship, or connect this legacy backend to the product workflow. Its independent `.osin` format and plaintext-oriented graph commands are retained temporarily only for historical reference. Remove or migrate it in a separate reviewed change after confirming no legacy user data must be imported.
