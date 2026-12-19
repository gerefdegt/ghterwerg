use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use argon2::{
    password_hash::SaltString, Algorithm, Argon2, Params, Version,
};
use rand::RngCore;
use sha2::{Digest, Sha512};
use zeroize::{Zeroize, Zeroizing};

use crate::error::AppError;

// Абсолютная защита невозможна. Данная реализация защищает от любопытных и от восстановления пароля без целевой атаки.
// Против реверс-инженера с IDA/Ghidra и физическим доступом защиты нет.

pub const SALT_LEN: usize = 16;
pub const NONCE_LEN: usize = 12;
pub const KEY_LEN: usize = 32;
pub const HMAC_LEN: usize = 64;

pub fn derive_key(password: &str, salt: &[u8; SALT_LEN]) -> Result<[u8; KEY_LEN], AppError> {
    let mut password_bytes = Zeroizing::new(password.as_bytes().to_vec());
    let salt_string = SaltString::encode_b64(salt).map_err(|err| {
        AppError::Crypto(format!("Ошибка генерации соли Argon2id: {err}"))
    })?;
    let params = Params::new(64 * 1024, 3, 1, Some(KEY_LEN)).map_err(|err| {
        AppError::Crypto(format!("Ошибка параметров Argon2id: {err}"))
    })?;

    let argon2 = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
    let mut key = [0u8; KEY_LEN];
    argon2
        .hash_password_into(password_bytes.as_ref(), salt_string.as_str().as_bytes(), &mut key)
        .map_err(|err| AppError::Crypto(format!("Ошибка KDF: {err}")))?;

    password_bytes.zeroize();
    Ok(key)
}

pub fn aes_encrypt(plaintext: &[u8], key: &[u8; KEY_LEN], nonce: &[u8; NONCE_LEN]) -> Result<Vec<u8>, AppError> {
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|err| AppError::Crypto(err.to_string()))?;
    let nonce = Nonce::from_slice(nonce);
    cipher
        .encrypt(nonce, plaintext)
        .map_err(|err| AppError::Crypto(format!("Ошибка шифрования: {err}")))
}

pub fn aes_decrypt(ciphertext: &[u8], key: &[u8; KEY_LEN], nonce: &[u8; NONCE_LEN]) -> Result<Vec<u8>, AppError> {
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|err| AppError::Crypto(err.to_string()))?;
    let nonce = Nonce::from_slice(nonce);
    cipher
        .decrypt(nonce, ciphertext)
        .map_err(|_| AppError::WrongPassword)
}

pub fn header_digest(key: &[u8; KEY_LEN], header: &[u8]) -> [u8; HMAC_LEN] {
    let mut hasher = Sha512::new();
    hasher.update(header);
    hasher.update(key);
    let digest = hasher.finalize();
    let mut out = [0u8; HMAC_LEN];
    out.copy_from_slice(&digest[..HMAC_LEN]);
    out
}

pub fn random_bytes<const N: usize>() -> [u8; N] {
    let mut out = [0u8; N];
    rand::thread_rng().fill_bytes(&mut out);
    out
}

pub fn secure_zeroize_vec(bytes: &mut Vec<u8>) {
    bytes.zeroize();
}

pub fn secure_zeroize_str(value: &mut str) {
    unsafe {
        value.as_bytes_mut().zeroize();
    }
}
