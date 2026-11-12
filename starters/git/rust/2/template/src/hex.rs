//! Hexadecimal en minúsculas, solo con la biblioteca estándar.
//!
//! Este módulo NO es parte del reto: equivale a `encoding/hex` de Go y a
//! `bytes.hex()` / `bytes.fromhex()` de Python. Úsalo tal cual y no lo
//! modifiques.
#![allow(dead_code)]

/// Bytes → texto hexadecimal en minúsculas (dos caracteres por byte).
pub fn encode(bytes: &[u8]) -> String {
    const DIGITS: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for &byte in bytes {
        out.push(DIGITS[(byte >> 4) as usize] as char);
        out.push(DIGITS[(byte & 0x0f) as usize] as char);
    }
    out
}

/// Texto hexadecimal (mayúsculas o minúsculas) → bytes. `None` si la
/// longitud es impar o hay un carácter que no es hexadecimal.
pub fn decode(text: &str) -> Option<Vec<u8>> {
    let digits = text.as_bytes();
    if digits.len() % 2 != 0 {
        return None;
    }
    digits
        .chunks(2)
        .map(|pair| {
            let high = (pair[0] as char).to_digit(16)?;
            let low = (pair[1] as char).to_digit(16)?;
            Some((high * 16 + low) as u8)
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips() {
        assert_eq!(encode(&[0x00, 0x0a, 0xff]), "000aff");
        assert_eq!(decode("000aFF"), Some(vec![0x00, 0x0a, 0xff]));
        assert_eq!(decode("abc"), None);
        assert_eq!(decode("zz"), None);
    }
}
