//! CRC-32 IEEE (polinomio reflejado 0xEDB88320, valor inicial 0xFFFFFFFF y
//! XOR final 0xFFFFFFFF). Es la misma suma que calculan zlib y `hash/crc32`
//! de Go (`ChecksumIEEE`). La biblioteca estándar de Rust no la incluye, así
//! que este starter la trae lista: no es parte del reto implementarla.
//!
//! Valor de comprobación: `checksum(b"123456789") == 0xCBF4_3926`.

const fn make_table() -> [u32; 256] {
    let mut table = [0u32; 256];
    let mut i = 0;
    while i < 256 {
        let mut c = i as u32;
        let mut bit = 0;
        while bit < 8 {
            c = if c & 1 != 0 { 0xEDB8_8320 ^ (c >> 1) } else { c >> 1 };
            bit += 1;
        }
        table[i] = c;
        i += 1;
    }
    table
}

static TABLE: [u32; 256] = make_table();

/// Devuelve la CRC-32 IEEE de `data`.
pub fn checksum(data: &[u8]) -> u32 {
    let mut crc = 0xFFFF_FFFFu32;
    for &byte in data {
        crc = TABLE[((crc ^ byte as u32) & 0xFF) as usize] ^ (crc >> 8);
    }
    crc ^ 0xFFFF_FFFF
}

#[cfg(test)]
mod tests {
    #[test]
    fn check_value() {
        assert_eq!(super::checksum(b"123456789"), 0xCBF4_3926);
        assert_eq!(super::checksum(b""), 0);
    }
}
