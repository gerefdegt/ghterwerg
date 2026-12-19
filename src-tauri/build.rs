use sha2::Digest;
use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};
use std::path::PathBuf;
use std::{fs, io};

fn sha256_digest(path: &std::path::Path) -> io::Result<String> {
  let bytes = fs::read(path)?;
  let mut hasher = sha2::Sha256::new();
  hasher.update(bytes);
  Ok(format!("{:x}", hasher.finalize()))
}

fn write_manifest(path: &std::path::Path, value: &str) -> io::Result<()> {
  fs::write(path, value)
}

fn main() {
  println!("cargo:rerun-if-changed=build.rs");

  let manifest_dir = std::env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR is set");
  let profile = std::env::var("PROFILE").expect("PROFILE is set");
  let target_dir = PathBuf::from(&manifest_dir).join("target").join(profile);

  let bin_name = if cfg!(windows) {
    "osint-graph.exe"
  } else {
    "osint-graph"
  };

  let exe_path = target_dir.join(bin_name);
  if exe_path.exists() {
    let hash = sha256_digest(&exe_path).unwrap_or_else(|_| "missing".to_string());
    let out_dir = std::env::var("OUT_DIR").expect("OUT_DIR is set");
    let manifest_path = PathBuf::from(out_dir).join("app_integrity.sha256");
    let _ = write_manifest(&manifest_path, &hash);
  } else {
    let out_dir = std::env::var("OUT_DIR").expect("OUT_DIR is set");
    let manifest_path = PathBuf::from(out_dir).join("app_integrity.sha256");
    let _ = write_manifest(&manifest_path, "missing");
  }

  let mut hasher = DefaultHasher::new();
  manifest_dir.hash(&mut hasher);
  let _ = hasher.finish();

  tauri_build::build();
}
