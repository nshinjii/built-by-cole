//! Password hashing and session tokens.
use rand::RngCore;
use scrypt::{Params, scrypt};

fn digest(password: &str, salt: &[u8]) -> [u8; 32] {
    let mut out = [0u8; 32];
    scrypt(password.as_bytes(), salt, &Params::new(14, 8, 1, 32).unwrap(), &mut out).unwrap();
    out
}

pub fn hash_password(password: &str) -> String {
    let mut salt = [0u8; 16];
    rand::rng().fill_bytes(&mut salt);
    format!("{}${}", hex::encode(salt), hex::encode(digest(password, &salt)))
}

pub fn check_password(password: &str, stored: &str) -> bool {
    let Some((salt, expected)) = stored.split_once('$') else { return false };
    let Ok(salt) = hex::decode(salt) else { return false };
    let actual = hex::encode(digest(password, &salt));
    // constant-time comparison
    actual.len() == expected.len() && actual.bytes().zip(expected.bytes()).fold(0u8, |acc, (a, b)| acc | (a ^ b)) == 0
}

pub fn new_token() -> String {
    let mut bytes = [0u8; 32];
    rand::rng().fill_bytes(&mut bytes);
    hex::encode(bytes)
}

pub fn valid_email(email: &str) -> bool {
    let parts: Vec<&str> = email.split('@').collect();
    if parts.len() != 2 {
        return false;
    }
    let (local, domain) = (parts[0], parts[1]);
    !local.is_empty() && domain.contains('.') && !domain.starts_with('.') && !domain.ends_with('.')
}
