use std::{
    fs::{self, OpenOptions},
    io::{Read, Write},
    path::{Path, PathBuf},
};

use aes_gcm::{
    aead::{Aead, KeyInit, Payload},
    Aes256Gcm, Nonce,
};
use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use rand::{rngs::OsRng, RngCore};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use uuid::Uuid;
use zeroize::{Zeroize, Zeroizing};

const MAGIC: &[u8; 4] = b"OSIN";
const KEY_FOOTER_MAGIC: &[u8; 4] = b"OSK2";
const VERSION: u16 = 3;
const FLAGS_ENCRYPTED: u16 = 1;
const NONCE_LEN: usize = 12;
const TAG_LEN: usize = 16;
const HEADER_LEN: usize = 4 + 2 + 2 + NONCE_LEN;
pub const KEY_LEN: usize = 32;
pub const MAX_OSIN_BYTES: usize = 100 * 1024 * 1024;
pub const MAX_ATTACHMENT_BYTES: usize = 25 * 1024 * 1024;
const MAX_NODES: usize = 50_000;
const MAX_EDGES: usize = 200_000;
const MAX_NODE_DATA_BYTES: usize = 1024 * 1024;

#[derive(Debug, thiserror::Error)]
pub enum StorageError {
    #[error("invalid or unsupported .osin file")]
    InvalidFormat,
    #[error("file authentication failed")]
    Tampered,
    #[error("invalid graph payload")]
    InvalidPayload,
    #[error("file or attachment exceeds the supported size")]
    TooLarge,
    #[error("storage operation failed")]
    Io,
}

pub fn generate_project_key() -> [u8; KEY_LEN] {
    let mut key = [0u8; KEY_LEN];
    OsRng.fill_bytes(&mut key);
    key
}

fn build_project_footer(key: &[u8; KEY_LEN]) -> Vec<u8> {
    let mut footer = Vec::with_capacity(4 + 4 + KEY_LEN);
    footer.extend_from_slice(KEY_FOOTER_MAGIC);
    footer.extend_from_slice(&(KEY_LEN as u32).to_le_bytes());
    footer.extend_from_slice(key);
    footer
}

fn append_project_footer(file: &mut Vec<u8>, key: &[u8; KEY_LEN]) {
    file.extend_from_slice(&build_project_footer(key));
}

fn validate_osin_header(bytes: &[u8]) -> Result<(), StorageError> {
    if bytes.len() < HEADER_LEN {
        return Err(StorageError::InvalidFormat);
    }
    if &bytes[..4] != MAGIC {
        return Err(StorageError::InvalidFormat);
    }
    let version = u16::from_le_bytes([bytes[4], bytes[5]]);
    let flags = u16::from_le_bytes([bytes[6], bytes[7]]);
    if version != VERSION || flags != FLAGS_ENCRYPTED {
        return Err(StorageError::InvalidFormat);
    }
    Ok(())
}

fn inline_key_from_bytes(bytes: &[u8]) -> Result<[u8; KEY_LEN], StorageError> {
    const FOOTER_MIN_LEN: usize = 4 + 4 + KEY_LEN;
    if bytes.len() < HEADER_LEN + TAG_LEN + FOOTER_MIN_LEN {
        return Err(StorageError::Tampered);
    }
    let footer_start = bytes.len() - FOOTER_MIN_LEN;
    if &bytes[footer_start..footer_start + 4] != KEY_FOOTER_MAGIC {
        return Err(StorageError::Tampered);
    }
    let key_len = u32::from_le_bytes(
        bytes[footer_start + 4..footer_start + 8]
            .try_into()
            .map_err(|_| StorageError::Tampered)?,
    ) as usize;
    if key_len != KEY_LEN {
        return Err(StorageError::Tampered);
    }
    let key_start = footer_start + 8;
    let key_end = key_start + KEY_LEN;
    let key_bytes = bytes.get(key_start..key_end).ok_or(StorageError::Tampered)?;
    let mut key = [0u8; KEY_LEN];
    key.copy_from_slice(key_bytes);
    Ok(key)
}

pub fn read_inline_key_from_file(path: impl AsRef<Path>) -> Result<[u8; KEY_LEN], StorageError> {
    let bytes = fs::read(path.as_ref()).map_err(|_| StorageError::Io)?;
    validate_osin_header(&bytes)?;
    inline_key_from_bytes(&bytes)
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AttachmentRef {
    pub id: String,
    pub name: String,
    pub mime_type: String,
    pub size: u64,
    pub sha256: String,
    pub created_at: i64,
}

pub fn write_osin(
    path: impl AsRef<Path>,
    payload: &Value,
    key: &[u8; KEY_LEN],
) -> Result<(), StorageError> {
    validate_payload(payload, true)?;
    let plaintext =
        Zeroizing::new(serde_json::to_vec(payload).map_err(|_| StorageError::InvalidPayload)?);
    if plaintext.len() > MAX_OSIN_BYTES - HEADER_LEN - TAG_LEN {
        return Err(StorageError::TooLarge);
    }

    let mut nonce_value = [0u8; NONCE_LEN];
    OsRng.fill_bytes(&mut nonce_value);
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|_| StorageError::InvalidFormat)?;

    let mut header = [0u8; HEADER_LEN];
    header[0..4].copy_from_slice(MAGIC);
    header[4..6].copy_from_slice(&VERSION.to_le_bytes());
    header[6..8].copy_from_slice(&FLAGS_ENCRYPTED.to_le_bytes());
    header[8..].copy_from_slice(&nonce_value);

    let footer = build_project_footer(key);
    let mut aad = Vec::with_capacity(HEADER_LEN + footer.len());
    aad.extend_from_slice(&header);
    aad.extend_from_slice(&footer);
    let ciphertext = cipher
        .encrypt(
            Nonce::from_slice(&nonce_value),
            Payload {
                msg: plaintext.as_ref(),
                aad: &aad,
            },
        )
        .map_err(|_| StorageError::InvalidFormat)?;
    let mut file = Vec::with_capacity(HEADER_LEN + ciphertext.len() + footer.len());
    file.extend_from_slice(&header);
    file.extend_from_slice(&ciphertext);
    append_project_footer(&mut file, key);
    let mut ciphertext = ciphertext;
    ciphertext.zeroize();

    let path = path.as_ref();
    let parent = path.parent().ok_or(StorageError::Io)?;
    fs::create_dir_all(parent).map_err(|_| StorageError::Io)?;
    let temp_path = temporary_path(path);
    let write_result = (|| {
        let mut file_handle = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temp_path)
            .map_err(|_| StorageError::Io)?;
        file_handle.write_all(&file).map_err(|_| StorageError::Io)?;
        file_handle.sync_all().map_err(|_| StorageError::Io)?;
        fs::rename(&temp_path, path).map_err(|_| StorageError::Io)?;
        Ok(())
    })();

    file.zeroize();
    let _ = fs::remove_file(temp_path);
    nonce_value.zeroize();
    write_result
}

pub fn read_osin(path: impl AsRef<Path>, key: &[u8; KEY_LEN]) -> Result<Value, StorageError> {
    let metadata = fs::metadata(path.as_ref()).map_err(|_| StorageError::Io)?;
    if metadata.len() as u128 > MAX_OSIN_BYTES as u128
        || metadata.len() < (HEADER_LEN + TAG_LEN) as u64
    {
        return Err(StorageError::InvalidFormat);
    }
    let mut bytes = Zeroizing::new(Vec::with_capacity(metadata.len() as usize));
    fs::File::open(path.as_ref())
        .and_then(|file| {
            file.take((MAX_OSIN_BYTES + 1) as u64)
                .read_to_end(&mut bytes)
        })
        .map_err(|_| StorageError::Io)?;
    if bytes.len() > MAX_OSIN_BYTES || bytes.len() < HEADER_LEN + TAG_LEN || &bytes[..4] != MAGIC {
        return Err(StorageError::InvalidFormat);
    }

    validate_osin_header(&bytes)?;

    let footer_len = 4 + 4 + KEY_LEN;
    if bytes.len() < HEADER_LEN + TAG_LEN {
        return Err(StorageError::InvalidFormat);
    }
    if bytes.len() < HEADER_LEN + TAG_LEN + footer_len {
        return Err(StorageError::Tampered);
    }
    let payload_end = bytes
        .len()
        .checked_sub(footer_len)
        .ok_or(StorageError::InvalidFormat)?;
    let inline_key = inline_key_from_bytes(&bytes)?;
    if *key != [0u8; KEY_LEN] && *key != inline_key {
        return Err(StorageError::Tampered);
    }
    if payload_end <= HEADER_LEN {
        return Err(StorageError::Tampered);
    }

    let footer = &bytes[payload_end..];
    let nonce = &bytes[8..HEADER_LEN];
    let cipher = Aes256Gcm::new_from_slice(&inline_key).map_err(|_| StorageError::InvalidFormat)?;
    let mut aad = Vec::with_capacity(HEADER_LEN + footer.len());
    aad.extend_from_slice(&bytes[..HEADER_LEN]);
    aad.extend_from_slice(footer);
    let plaintext = Zeroizing::new(
        cipher
            .decrypt(
                Nonce::from_slice(nonce),
                Payload {
                    msg: &bytes[HEADER_LEN..payload_end],
                    aad: &aad,
                },
            )
            .map_err(|_| StorageError::Tampered)?,
    );
    let payload: Value =
        serde_json::from_slice(plaintext.as_ref()).map_err(|_| StorageError::Tampered)?;
    validate_payload(&payload, true)?;
    Ok(payload)
}

pub fn validate_payload(
    payload: &Value,
    require_attachment_data: bool,
) -> Result<(), StorageError> {
    let obj = payload.as_object().ok_or(StorageError::InvalidPayload)?;
    if obj.get("version").and_then(Value::as_u64) != Some(3) {
        return Err(StorageError::InvalidPayload);
    }
    let name = obj
        .get("name")
        .and_then(Value::as_str)
        .ok_or(StorageError::InvalidPayload)?;
    if name.is_empty() || name.len() > 1024 {
        return Err(StorageError::InvalidPayload);
    }
    let nodes = obj
        .get("nodes")
        .and_then(Value::as_array)
        .ok_or(StorageError::InvalidPayload)?;
    let edges = obj
        .get("edges")
        .and_then(Value::as_array)
        .ok_or(StorageError::InvalidPayload)?;
    if nodes.len() > MAX_NODES || edges.len() > MAX_EDGES {
        return Err(StorageError::TooLarge);
    }

    let mut ids = std::collections::HashSet::with_capacity(nodes.len());
    for node in nodes {
        let node = node.as_object().ok_or(StorageError::InvalidPayload)?;
        let id = node
            .get("id")
            .and_then(Value::as_str)
            .ok_or(StorageError::InvalidPayload)?;
        let kind = node
            .get("type")
            .and_then(Value::as_str)
            .ok_or(StorageError::InvalidPayload)?;
        let x = node
            .get("x")
            .and_then(Value::as_f64)
            .ok_or(StorageError::InvalidPayload)?;
        let y = node
            .get("y")
            .and_then(Value::as_f64)
            .ok_or(StorageError::InvalidPayload)?;
        let data = node
            .get("data")
            .and_then(Value::as_str)
            .ok_or(StorageError::InvalidPayload)?;
        if id.is_empty()
            || id.len() > 128
            || kind.is_empty()
            || kind.len() > 64
            || data.len() > MAX_NODE_DATA_BYTES
            || !x.is_finite()
            || !y.is_finite()
            || x.abs() > 10_000_000.0
            || y.abs() > 10_000_000.0
            || !ids.insert(id.to_owned())
        {
            return Err(StorageError::InvalidPayload);
        }
        if let Some(att) = node.get("attachment") {
            validate_attachment(att, require_attachment_data)?;
        }
    }

    let mut edge_ids = std::collections::HashSet::with_capacity(edges.len());
    for edge in edges {
        let edge = edge.as_object().ok_or(StorageError::InvalidPayload)?;
        let id = edge
            .get("id")
            .and_then(Value::as_str)
            .ok_or(StorageError::InvalidPayload)?;
        let from = edge
            .get("from")
            .and_then(Value::as_str)
            .ok_or(StorageError::InvalidPayload)?;
        let to = edge
            .get("to")
            .and_then(Value::as_str)
            .ok_or(StorageError::InvalidPayload)?;
        if id.is_empty()
            || id.len() > 128
            || !edge_ids.insert(id.to_owned())
            || !ids.contains(from)
            || !ids.contains(to)
        {
            return Err(StorageError::InvalidPayload);
        }
        if let Some(label) = edge.get("label") {
            if label.as_str().is_none_or(|s| s.len() > 4096) {
                return Err(StorageError::InvalidPayload);
            }
        }
    }
    if let Some(view) = obj.get("view") {
        let view = view.as_object().ok_or(StorageError::InvalidPayload)?;
        for key in ["pan"] {
            if let Some(point) = view.get(key) {
                let point = point.as_object().ok_or(StorageError::InvalidPayload)?;
                for axis in ["x", "y"] {
                    let value = point
                        .get(axis)
                        .and_then(Value::as_f64)
                        .ok_or(StorageError::InvalidPayload)?;
                    if !value.is_finite() || value.abs() > 100_000_000.0 {
                        return Err(StorageError::InvalidPayload);
                    }
                }
            }
        }
        if let Some(scale) = view.get("scale") {
            let scale = scale.as_f64().ok_or(StorageError::InvalidPayload)?;
            if !scale.is_finite() || !(0.05..=20.0).contains(&scale) {
                return Err(StorageError::InvalidPayload);
            }
        }
    }
    Ok(())
}

fn validate_attachment(value: &Value, require_data: bool) -> Result<(), StorageError> {
    let att = value.as_object().ok_or(StorageError::InvalidPayload)?;
    let id = att
        .get("id")
        .and_then(Value::as_str)
        .ok_or(StorageError::InvalidPayload)?;
    let name = att
        .get("name")
        .and_then(Value::as_str)
        .ok_or(StorageError::InvalidPayload)?;
    let mime = att
        .get("mimeType")
        .and_then(Value::as_str)
        .ok_or(StorageError::InvalidPayload)?;
    let size = att
        .get("size")
        .and_then(Value::as_u64)
        .ok_or(StorageError::InvalidPayload)?;
    let hash = att
        .get("sha256")
        .and_then(Value::as_str)
        .ok_or(StorageError::InvalidPayload)?;
    if Uuid::parse_str(id).is_err()
        || name.is_empty()
        || name.len() > 1024
        || mime.len() > 256
        || !mime.split_once('/').is_some_and(|(kind, subtype)| {
            !kind.is_empty()
                && !subtype.is_empty()
                && kind
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'+')
                && subtype
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'+' | b'.'))
        })
        || size == 0
        || size > MAX_ATTACHMENT_BYTES as u64
        || hash.len() != 64
        || !hash.bytes().all(|b| b.is_ascii_hexdigit())
    {
        return Err(StorageError::InvalidPayload);
    }
    if require_data {
        let encoded = att
            .get("data")
            .and_then(Value::as_str)
            .ok_or(StorageError::InvalidPayload)?;
        if encoded.len() > MAX_ATTACHMENT_BYTES * 4 / 3 + 8 {
            return Err(StorageError::TooLarge);
        }
        let bytes = BASE64
            .decode(encoded)
            .map_err(|_| StorageError::InvalidPayload)?;
        if bytes.len() as u64 != size || hex::encode(Sha256::digest(&bytes)) != hash {
            return Err(StorageError::InvalidPayload);
        }
    }
    Ok(())
}

pub fn store_attachment(
    root: &Path,
    name: &str,
    mime_type: &str,
    bytes: &[u8],
) -> Result<AttachmentRef, StorageError> {
    if name.is_empty()
        || name.len() > 1024
        || mime_type.is_empty()
        || mime_type.len() > 256
        || bytes.is_empty()
    {
        return Err(StorageError::InvalidPayload);
    }
    if bytes.len() > MAX_ATTACHMENT_BYTES {
        return Err(StorageError::TooLarge);
    }
    let id = Uuid::new_v4().to_string();
    let dir = attachment_dir(root);
    fs::create_dir_all(&dir).map_err(|_| StorageError::Io)?;
    let path = dir.join(&id);
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
        .map_err(|_| StorageError::Io)?;
    file.write_all(bytes).map_err(|_| StorageError::Io)?;
    file.sync_all().map_err(|_| StorageError::Io)?;
    Ok(AttachmentRef {
        id,
        name: name.to_owned(),
        mime_type: mime_type.to_owned(),
        size: bytes.len() as u64,
        sha256: hex::encode(Sha256::digest(bytes)),
        created_at: chrono::Utc::now().timestamp_millis(),
    })
}

pub fn read_attachment(
    root: &Path,
    id: &str,
    expected_hash: &str,
) -> Result<Vec<u8>, StorageError> {
    if Uuid::parse_str(id).is_err() || expected_hash.len() != 64 {
        return Err(StorageError::InvalidPayload);
    }
    let path = attachment_dir(root).join(id);
    let metadata = fs::metadata(&path).map_err(|_| StorageError::Io)?;
    if metadata.len() == 0 || metadata.len() > MAX_ATTACHMENT_BYTES as u64 {
        return Err(StorageError::TooLarge);
    }
    let bytes = fs::read(path).map_err(|_| StorageError::Io)?;
    if hex::encode(Sha256::digest(&bytes)) != expected_hash {
        return Err(StorageError::InvalidPayload);
    }
    Ok(bytes)
}

fn attachment_dir(root: &Path) -> PathBuf {
    root.join("attachments")
}

fn temporary_path(path: &Path) -> PathBuf {
    let suffix = Uuid::new_v4();
    path.with_extension(format!("osin-tmp-{suffix}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn fixture() -> Value {
        let attachment_bytes = b"attachment-sensitive-payload";
        json!({
            "version": 3,
            "name": "case",
            "nodes": [
                                {"id":"n1","type":"person","x":10.0,"y":20.0,"data":"sensitive-test-name",
                                 "attachment":{"id":Uuid::new_v4().to_string(),"name":"proof.txt","mimeType":"text/plain",
                                    "size":attachment_bytes.len(),"sha256":hex::encode(Sha256::digest(attachment_bytes)),
                                    "createdAt":chrono::Utc::now().timestamp_millis(),"data":BASE64.encode(attachment_bytes)}},
                {"id":"n2","type":"note","x":30.0,"y":40.0,"data":"note"}
            ],
            "edges": [{"id":"e1","from":"n1","to":"n2","state":"default","label":"knows","bend":1.0}],
            "view": {"pan":{"x":1.0,"y":2.0},"scale":1.0}
        })
    }

    fn temp_file() -> PathBuf {
        tempfile::Builder::new()
            .prefix("osint-storage-test-")
            .suffix(".osin")
            .tempfile()
            .unwrap()
            .into_temp_path()
            .keep()
            .unwrap()
    }

    const TEST_KEY: [u8; KEY_LEN] = [42; KEY_LEN];

    #[test]
    fn encrypted_round_trip_preserves_graph_and_hides_plaintext() {
        let path = temp_file();
        let payload = fixture();
        write_osin(&path, &payload, &TEST_KEY).unwrap();
        let bytes = fs::read(&path).unwrap();
        assert!(bytes.starts_with(MAGIC));
        assert_eq!(u16::from_le_bytes([bytes[4], bytes[5]]), 3);
        assert_eq!(u16::from_le_bytes([bytes[6], bytes[7]]), FLAGS_ENCRYPTED);
        assert_eq!(HEADER_LEN, 20);
        assert!(!bytes
            .windows(b"sensitive-test-name".len())
            .any(|w| w == b"sensitive-test-name"));
        assert!(!bytes
            .windows(b"attachment-sensitive-payload".len())
            .any(|w| w == b"attachment-sensitive-payload"));
        assert_eq!(read_osin(&path, &TEST_KEY).unwrap(), payload);
        let _ = fs::remove_file(path);
    }

    #[test]
    fn save_as_embeds_key_and_opens_without_password() {
        let dir = std::env::temp_dir().join(format!("osint-embedded-{}.tmp", Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("case.osin");
        let payload = fixture();
        let project_key = generate_project_key();
        write_osin(&path, &payload, &project_key).unwrap();
        assert_eq!(read_inline_key_from_file(&path).unwrap(), project_key);
        assert_eq!(read_osin(&path, &[0u8; KEY_LEN]).unwrap(), payload);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn save_over_existing_keeps_same_key() {
        let dir = std::env::temp_dir().join(format!("osint-resave-{}.tmp", Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("case.osin");
        let key = generate_project_key();
        let first = fixture();
        write_osin(&path, &first, &key).unwrap();
        let embedded_key = read_inline_key_from_file(&path).unwrap();
        let mut updated = fixture();
        updated["name"] = json!("updated case");
        write_osin(&path, &updated, &embedded_key).unwrap();
        assert_eq!(read_inline_key_from_file(&path).unwrap(), embedded_key);
        assert_eq!(read_osin(&path, &[0u8; KEY_LEN]).unwrap(), updated);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn two_projects_have_different_keys() {
        let dir = std::env::temp_dir().join(format!("osint-projects-{}.tmp", Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        let first_path = dir.join("first.osin");
        let second_path = dir.join("second.osin");
        let first_key = generate_project_key();
        let second_key = generate_project_key();
        write_osin(&first_path, &fixture(), &first_key).unwrap();
        write_osin(&second_path, &fixture(), &second_key).unwrap();
        assert_ne!(
            read_inline_key_from_file(&first_path).unwrap(),
            read_inline_key_from_file(&second_path).unwrap()
        );
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn tampered_osin_fails_to_open() {
        let dir = std::env::temp_dir().join(format!("osint-tamper-{}.tmp", Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("tampered.osin");
        let key = generate_project_key();
        write_osin(&path, &fixture(), &key).unwrap();
        let mut bytes = fs::read(&path).unwrap();
        bytes[HEADER_LEN] ^= 1;
        fs::write(&path, bytes).unwrap();
        assert!(matches!(
            read_osin(&path, &[0u8; KEY_LEN]),
            Err(StorageError::Tampered)
        ));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn tampered_footer_fails_to_open() {
        let dir = std::env::temp_dir().join(format!("osint-footer-tamper-{}.tmp", Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("tampered-footer.osin");
        let key = generate_project_key();
        write_osin(&path, &fixture(), &key).unwrap();
        let mut bytes = fs::read(&path).unwrap();
        let footer_start = bytes.len() - (4 + 4 + KEY_LEN);
        bytes[footer_start + 8] ^= 1;
        fs::write(&path, bytes).unwrap();
        assert!(matches!(
            read_osin(&path, &[0u8; KEY_LEN]),
            Err(StorageError::Tampered)
        ));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn modified_key_in_footer_breaks_decryption() {
        let dir = std::env::temp_dir().join(format!("osint-footer-key-{}.tmp", Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("modified-key.osin");
        let key = generate_project_key();
        write_osin(&path, &fixture(), &key).unwrap();
        let mut bytes = fs::read(&path).unwrap();
        let footer_start = bytes.len() - (4 + 4 + KEY_LEN);
        let key_start = footer_start + 8;
        bytes[key_start] ^= 0xFF;
        fs::write(&path, bytes).unwrap();
        assert!(matches!(
            read_osin(&path, &[0u8; KEY_LEN]),
            Err(StorageError::Tampered)
        ));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn tampered_footer_magic_is_tampered() {
        let dir = std::env::temp_dir().join(format!("osint-footer-magic-{}.tmp", Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("bad-magic.osin");
        let key = generate_project_key();
        write_osin(&path, &fixture(), &key).unwrap();
        let mut bytes = fs::read(&path).unwrap();
        let footer_start = bytes.len() - (4 + 4 + KEY_LEN);
        bytes[footer_start] ^= 0xFF;
        fs::write(&path, &bytes).unwrap();
        assert!(matches!(
            read_osin(&path, &[0u8; KEY_LEN]),
            Err(StorageError::Tampered)
        ));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn foreign_file_with_magic_like_bytes_is_invalid_format() {
        let dir = std::env::temp_dir().join(format!("osint-foreign-footer-{}.tmp", Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("foreign.osin");
        let mut bytes = vec![0u8; HEADER_LEN + TAG_LEN + 4 + 4 + KEY_LEN];
        bytes[..4].copy_from_slice(b"NOPE");
        bytes[4..6].copy_from_slice(&VERSION.to_le_bytes());
        bytes[6..8].copy_from_slice(&FLAGS_ENCRYPTED.to_le_bytes());
        bytes[8..HEADER_LEN].fill(0xA5);
        let footer_start = bytes.len() - (4 + 4 + KEY_LEN);
        bytes[footer_start..footer_start + 4].copy_from_slice(KEY_FOOTER_MAGIC);
        bytes[footer_start + 4..footer_start + 8].copy_from_slice(&(KEY_LEN as u32).to_le_bytes());
        bytes[footer_start + 8..].fill(0x5A);
        fs::write(&path, &bytes).unwrap();
        assert!(matches!(
            read_osin(&path, &[0u8; KEY_LEN]),
            Err(StorageError::InvalidFormat)
        ));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn truncated_ciphertext_is_tampered() {
        let dir = std::env::temp_dir().join(format!("osint-truncated-ciphertext-{}.tmp", Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("truncated-ciphertext.osin");
        let key = generate_project_key();
        write_osin(&path, &fixture(), &key).unwrap();
        let mut bytes = fs::read(&path).unwrap();
        let footer_start = bytes.len() - (4 + 4 + KEY_LEN);
        bytes.truncate(footer_start + 1);
        fs::write(&path, &bytes).unwrap();
        assert!(matches!(
            read_osin(&path, &[0u8; KEY_LEN]),
            Err(StorageError::Tampered)
        ));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn tampered_footer_length_is_tampered() {
        let dir = std::env::temp_dir().join(format!("osint-footer-length-{}.tmp", Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("bad-length.osin");
        let key = generate_project_key();
        write_osin(&path, &fixture(), &key).unwrap();
        let mut bytes = fs::read(&path).unwrap();
        let footer_start = bytes.len() - (4 + 4 + KEY_LEN);
        bytes[footer_start + 4] = 0;
        bytes[footer_start + 5] = 0;
        bytes[footer_start + 6] = 0;
        bytes[footer_start + 7] = 0;
        fs::write(&path, &bytes).unwrap();
        assert!(matches!(
            read_osin(&path, &[0u8; KEY_LEN]),
            Err(StorageError::Tampered)
        ));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn truncated_footer_is_tampered() {
        let dir = std::env::temp_dir().join(format!("osint-truncated-footer-{}.tmp", Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("truncated-footer.osin");
        let key = generate_project_key();
        write_osin(&path, &fixture(), &key).unwrap();
        let mut bytes = fs::read(&path).unwrap();
        bytes.truncate(bytes.len() - 1);
        fs::write(&path, &bytes).unwrap();
        assert!(matches!(
            read_osin(&path, &[0u8; KEY_LEN]),
            Err(StorageError::Tampered)
        ));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn save_does_not_create_key_sidecar() {
        let dir = std::env::temp_dir().join(format!("osint-no-sidecar-{}.tmp", Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("case.osin");
        write_osin(&path, &fixture(), &generate_project_key()).unwrap();
        assert!(path.exists());
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 1);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn save_with_key_opens_with_embedded_key() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("embedded.osin");
        let payload = fixture();
        write_osin(&path, &payload, &TEST_KEY).unwrap();
        assert_eq!(read_osin(&path, &[0u8; KEY_LEN]).unwrap(), payload);
    }

    #[test]
    fn wrong_key_is_authentication_failure() {
        let path = temp_file();
        write_osin(&path, &fixture(), &TEST_KEY).unwrap();
        assert!(matches!(
            read_osin(&path, &[7; KEY_LEN]),
            Err(StorageError::Tampered)
        ));
        let _ = fs::remove_file(path);
    }

    #[test]
    fn saving_twice_atomically_replaces_the_existing_container() {
        let path = temp_file();
        let first = fixture();
        write_osin(&path, &first, &TEST_KEY).unwrap();
        let mut second = fixture();
        second["name"] = json!("updated case");
        write_osin(&path, &second, &TEST_KEY).unwrap();
        assert_eq!(read_osin(&path, &TEST_KEY).unwrap(), second);
        let _ = fs::remove_file(path);
    }

    #[test]
    fn tampered_ciphertext_is_rejected() {
        let path = temp_file();
        write_osin(&path, &fixture(), &TEST_KEY).unwrap();
        let mut bytes = fs::read(&path).unwrap();
        let last = bytes.len() - 1;
        bytes[last] ^= 1;
        fs::write(&path, bytes).unwrap();
        assert!(matches!(
            read_osin(&path, &TEST_KEY),
            Err(StorageError::Tampered)
        ));
        let _ = fs::remove_file(path);
    }

    #[test]
    fn empty_truncated_bad_magic_and_unsupported_version_are_rejected() {
        let path = temp_file();
        fs::write(&path, []).unwrap();
        assert!(matches!(
            read_osin(&path, &TEST_KEY),
            Err(StorageError::InvalidFormat)
        ));
        fs::write(&path, b"OSIN\x01").unwrap();
        assert!(matches!(
            read_osin(&path, &TEST_KEY),
            Err(StorageError::InvalidFormat)
        ));
        let mut invalid = vec![0u8; HEADER_LEN + TAG_LEN];
        invalid[0..4].copy_from_slice(MAGIC);
        invalid[4..6].copy_from_slice(&99u16.to_le_bytes());
        fs::write(&path, &invalid).unwrap();
        assert!(matches!(
            read_osin(&path, &TEST_KEY),
            Err(StorageError::InvalidFormat)
        ));
        invalid[4..6].copy_from_slice(&VERSION.to_le_bytes());
        invalid[6..8].copy_from_slice(&0u16.to_le_bytes());
        fs::write(&path, invalid).unwrap();
        assert!(matches!(
            read_osin(&path, &TEST_KEY),
            Err(StorageError::InvalidFormat)
        ));
        let _ = fs::remove_file(path);
    }

    #[test]
    fn attachment_store_round_trip_checks_hash_and_safe_id() {
        let root = std::env::temp_dir().join(format!("osint-attachment-test-{}", Uuid::new_v4()));
        let bytes = b"attachment-bytes";
        let att = store_attachment(&root, "evidence.txt", "text/plain", bytes).unwrap();
        assert_eq!(read_attachment(&root, &att.id, &att.sha256).unwrap(), bytes);
        assert!(read_attachment(&root, "..\\outside", &att.sha256).is_err());
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn graph_validator_rejects_invalid_coordinates_and_broken_edge_references() {
        let mut payload = fixture();
        payload["nodes"][0]["x"] = json!(f64::NAN);
        assert!(matches!(
            validate_payload(&payload, true),
            Err(StorageError::InvalidPayload)
        ));

        let mut payload = fixture();
        payload["edges"][0]["to"] = json!("missing-node");
        assert!(matches!(
            validate_payload(&payload, true),
            Err(StorageError::InvalidPayload)
        ));
    }
}
