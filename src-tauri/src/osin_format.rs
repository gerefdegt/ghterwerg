use std::fs;
use std::path::Path;

use serde::{Deserialize, Serialize};
use zeroize::Zeroize;

use crate::{
    crypto::{
        aes_decrypt, aes_encrypt, derive_key, header_digest, random_bytes, secure_zeroize_str,
        secure_zeroize_vec, HMAC_LEN, NONCE_LEN, SALT_LEN,
    },
    error::AppError,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GraphMeta {
    pub name: String,
    pub created: String,
    pub modified: String,
    pub author: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GraphNode {
    pub id: String,
    pub type_name: String,
    pub x: f64,
    pub y: f64,
    pub data: String,
    pub color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GraphEdge {
    pub id: String,
    pub from: String,
    pub to: String,
    pub label: String,
    pub state: String,
    pub bend: f64,
    pub kind: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Graph {
    pub meta: GraphMeta,
    pub nodes: Vec<GraphNode>,
    pub edges: Vec<GraphEdge>,
}

const MAGIC: &[u8; 4] = b"OSIN";
const VERSION: u16 = 1;
const FLAGS_ENCRYPTED: u16 = 0x01;

fn build_header(salt: &[u8; SALT_LEN], nonce: &[u8; NONCE_LEN]) -> [u8; 38] {
    let mut header = [0u8; 38];
    header[0..4].copy_from_slice(MAGIC);
    header[4..6].copy_from_slice(&VERSION.to_le_bytes());
    header[6..8].copy_from_slice(&FLAGS_ENCRYPTED.to_le_bytes());
    header[8..10].copy_from_slice(&(SALT_LEN as u16).to_le_bytes());
    header[10..26].copy_from_slice(salt);
    header[26..38].copy_from_slice(nonce);
    header
}

pub fn write_osin(path: &Path, graph: &Graph, password: &str) -> Result<(), AppError> {
    let mut password_copy = password.to_string();
    let mut salt = random_bytes::<SALT_LEN>();
    let mut nonce = random_bytes::<NONCE_LEN>();
    let mut key = derive_key(&password_copy, &salt)?;

    let payload = serde_json::to_vec(graph)?;
    let ciphertext = aes_encrypt(&payload, &key, &nonce)?;
    let header = build_header(&salt, &nonce);
    let mut hmac = header_digest(&key, &header);

    let mut file = Vec::with_capacity(38 + HMAC_LEN + ciphertext.len());
    file.extend_from_slice(&header);
    file.extend_from_slice(&hmac);
    file.extend_from_slice(&ciphertext);

    fs::write(path, &file)?;

    salt.zeroize();
    nonce.zeroize();
    key.zeroize();
    hmac.zeroize();
    password_copy.zeroize();
    secure_zeroize_vec(&mut file);
    secure_zeroize_str(&mut password_copy);
    Ok(())
}

pub fn read_osin(path: &Path, password: &str) -> Result<Graph, AppError> {
    let bytes = fs::read(path)?;
    if bytes.len() < 102 {
        return Err(AppError::NotOsin);
    }

    let magic = &bytes[0..4];
    if magic != MAGIC {
        return Err(AppError::NotOsin);
    }

    let version = u16::from_le_bytes([bytes[4], bytes[5]]);
    if version != VERSION {
        return Err(AppError::InvalidInput("Неподдерживаемая версия .osin".to_string()));
    }

    let flags = u16::from_le_bytes([bytes[6], bytes[7]]);
    let salt_len = u16::from_le_bytes([bytes[8], bytes[9]]) as usize;
    if flags != FLAGS_ENCRYPTED || salt_len != SALT_LEN {
        return Err(AppError::InvalidInput("Файл не в зашифрованном формате .osin".to_string()));
    }

    let mut salt = [0u8; SALT_LEN];
    let mut nonce = [0u8; NONCE_LEN];
    salt.copy_from_slice(&bytes[10..26]);
    nonce.copy_from_slice(&bytes[26..38]);

    let header = &bytes[0..38];
    let hmac_provided = &bytes[38..102];
    let ciphertext = &bytes[102..];

    let mut password_copy = password.to_string();
    let mut key = derive_key(&password_copy, &salt)?;
    let expected_hmac = header_digest(&key, header);
    if hmac_provided != expected_hmac {
        salt.zeroize();
        nonce.zeroize();
        key.zeroize();
        password_copy.zeroize();
        return Err(AppError::FileTampered);
    }

    let plaintext = aes_decrypt(ciphertext, &key, &nonce)?;
    let plaintext_str = String::from_utf8(plaintext).map_err(|err| AppError::Serialization(err.to_string()))?;
    let graph = serde_json::from_str::<Graph>(&plaintext_str)?;

    salt.zeroize();
    nonce.zeroize();
    key.zeroize();
    password_copy.zeroize();
    Ok(graph)
}
