//! zlib (RFC 1950) sobre DEFLATE (RFC 1951), solo con la biblioteca estándar.
//!
//! Este módulo NO es parte del reto: equivale a `compress/zlib` de Go y al
//! módulo `zlib` de Python, que Rust no trae en su biblioteca estándar. Úsalo
//! tal cual y no lo modifiques.
//!
//! - `compress` produce un flujo zlib válido con bloques DEFLATE sin
//!   compresión ("stored"). Git real lo lee sin problema; los archivos solo
//!   ocupan un poco más que con compresión real.
//! - `decompress` implementa el inflado completo: bloques stored, Huffman fijo
//!   y Huffman dinámico, y comprueba el Adler-32 final. Lee cualquier objeto
//!   que escriba git.
#![allow(dead_code)]

/// Comprime `data` en un flujo zlib (bloques stored, sin compresión).
pub fn compress(data: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(data.len() + data.len() / 65535 * 5 + 11);
    out.extend_from_slice(&[0x78, 0x01]);
    let mut chunks = data.chunks(65535).peekable();
    if chunks.peek().is_none() {
        out.extend_from_slice(&[0x01, 0x00, 0x00, 0xff, 0xff]);
    }
    while let Some(chunk) = chunks.next() {
        let last = chunks.peek().is_none();
        let len = chunk.len() as u16;
        out.push(if last { 0x01 } else { 0x00 });
        out.extend_from_slice(&len.to_le_bytes());
        out.extend_from_slice(&(!len).to_le_bytes());
        out.extend_from_slice(chunk);
    }
    out.extend_from_slice(&adler32(data).to_be_bytes());
    out
}

/// Descomprime un flujo zlib completo. Devuelve un error si los bytes no son
/// un flujo zlib válido o si el Adler-32 no coincide.
pub fn decompress(data: &[u8]) -> Result<Vec<u8>, String> {
    if data.len() < 6 {
        return Err("zlib: flujo demasiado corto".into());
    }
    let (cmf, flg) = (data[0], data[1]);
    if cmf & 0x0f != 8 || cmf >> 4 > 7 || ((cmf as u16) << 8 | flg as u16) % 31 != 0 {
        return Err("zlib: encabezado inválido".into());
    }
    if flg & 0x20 != 0 {
        return Err("zlib: diccionario predefinido no soportado".into());
    }
    let mut input = Bits { data, pos: 2, bit_buf: 0, bit_count: 0 };
    let mut out = Vec::new();
    loop {
        let last = input.bits(1)? == 1;
        match input.bits(2)? {
            0 => stored(&mut input, &mut out)?,
            1 => {
                let (lit, dist) = fixed_tables();
                codes(&mut input, &mut out, &lit, &dist)?;
            }
            2 => {
                let (lit, dist) = dynamic_tables(&mut input)?;
                codes(&mut input, &mut out, &lit, &dist)?;
            }
            _ => return Err("zlib: tipo de bloque inválido".into()),
        }
        if last {
            break;
        }
    }
    input.align();
    let end = input.pos;
    if data.len() < end + 4 {
        return Err("zlib: falta el Adler-32".into());
    }
    let expected = u32::from_be_bytes([data[end], data[end + 1], data[end + 2], data[end + 3]]);
    if expected != adler32(&out) {
        return Err("zlib: Adler-32 incorrecto".into());
    }
    Ok(out)
}

/// Suma de verificación Adler-32 (RFC 1950, sección 8.2).
pub fn adler32(data: &[u8]) -> u32 {
    let (mut a, mut b) = (1u32, 0u32);
    for chunk in data.chunks(5552) {
        for &byte in chunk {
            a += byte as u32;
            b += a;
        }
        a %= 65521;
        b %= 65521;
    }
    (b << 16) | a
}

struct Bits<'a> {
    data: &'a [u8],
    pos: usize,
    bit_buf: u32,
    bit_count: u32,
}

impl Bits<'_> {
    fn bits(&mut self, need: u32) -> Result<u32, String> {
        while self.bit_count < need {
            let byte = *self.data.get(self.pos).ok_or("zlib: flujo truncado")?;
            self.pos += 1;
            self.bit_buf |= (byte as u32) << self.bit_count;
            self.bit_count += 8;
        }
        let value = self.bit_buf & ((1u32 << need) - 1);
        self.bit_buf >>= need;
        self.bit_count -= need;
        Ok(value)
    }

    fn align(&mut self) {
        self.bit_buf = 0;
        self.bit_count = 0;
    }
}

fn stored(input: &mut Bits, out: &mut Vec<u8>) -> Result<(), String> {
    input.align();
    let p = input.pos;
    if input.data.len() < p + 4 {
        return Err("zlib: flujo truncado".into());
    }
    let len = u16::from_le_bytes([input.data[p], input.data[p + 1]]);
    let nlen = u16::from_le_bytes([input.data[p + 2], input.data[p + 3]]);
    if len != !nlen {
        return Err("zlib: longitud de bloque stored inválida".into());
    }
    let start = p + 4;
    let end = start + len as usize;
    if input.data.len() < end {
        return Err("zlib: flujo truncado".into());
    }
    out.extend_from_slice(&input.data[start..end]);
    input.pos = end;
    Ok(())
}

/// Código de Huffman canónico: cuántos códigos hay de cada longitud y los
/// símbolos ordenados por código.
struct Huffman {
    counts: [u16; 16],
    symbols: Vec<u16>,
}

impl Huffman {
    fn new(lengths: &[u8]) -> Result<Huffman, String> {
        let mut counts = [0u16; 16];
        for &len in lengths {
            counts[len as usize] += 1;
        }
        counts[0] = 0;
        let mut left: i32 = 1;
        for len in 1..16 {
            left = (left << 1) - counts[len] as i32;
            if left < 0 {
                return Err("zlib: código de Huffman sobresuscrito".into());
            }
        }
        let mut offsets = [0u16; 16];
        for len in 1..15 {
            offsets[len + 1] = offsets[len] + counts[len];
        }
        let mut symbols = vec![0u16; lengths.len()];
        for (symbol, &len) in lengths.iter().enumerate() {
            if len != 0 {
                symbols[offsets[len as usize] as usize] = symbol as u16;
                offsets[len as usize] += 1;
            }
        }
        Ok(Huffman { counts, symbols })
    }

    fn decode(&self, input: &mut Bits) -> Result<u16, String> {
        let (mut code, mut first, mut index) = (0i32, 0i32, 0i32);
        for len in 1..16 {
            code |= input.bits(1)? as i32;
            let count = self.counts[len] as i32;
            if code - first < count {
                return Ok(self.symbols[(index + code - first) as usize]);
            }
            index += count;
            first = (first + count) << 1;
            code <<= 1;
        }
        Err("zlib: código de Huffman inválido".into())
    }
}

const LENGTH_BASE: [u16; 29] = [
    3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115,
    131, 163, 195, 227, 258,
];
const LENGTH_EXTRA: [u8; 29] = [
    0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0,
];
const DIST_BASE: [u16; 30] = [
    1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537,
    2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577,
];
const DIST_EXTRA: [u8; 30] = [
    0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13,
    13,
];

fn codes(input: &mut Bits, out: &mut Vec<u8>, lit: &Huffman, dist: &Huffman) -> Result<(), String> {
    loop {
        let symbol = lit.decode(input)?;
        if symbol < 256 {
            out.push(symbol as u8);
        } else if symbol == 256 {
            return Ok(());
        } else {
            let index = (symbol - 257) as usize;
            if index >= 29 {
                return Err("zlib: longitud inválida".into());
            }
            let len = LENGTH_BASE[index] as usize + input.bits(LENGTH_EXTRA[index] as u32)? as usize;
            let dsym = dist.decode(input)? as usize;
            if dsym >= 30 {
                return Err("zlib: distancia inválida".into());
            }
            let distance = DIST_BASE[dsym] as usize + input.bits(DIST_EXTRA[dsym] as u32)? as usize;
            if distance > out.len() {
                return Err("zlib: distancia hacia atrás demasiado grande".into());
            }
            let start = out.len() - distance;
            for i in 0..len {
                let byte = out[start + i];
                out.push(byte);
            }
        }
    }
}

fn fixed_tables() -> (Huffman, Huffman) {
    let mut lengths = [0u8; 288];
    for (symbol, len) in lengths.iter_mut().enumerate() {
        *len = match symbol {
            0..=143 => 8,
            144..=255 => 9,
            256..=279 => 7,
            _ => 8,
        };
    }
    let lit = Huffman::new(&lengths).expect("tabla fija válida");
    let dist = Huffman::new(&[5u8; 30]).expect("tabla fija válida");
    (lit, dist)
}

fn dynamic_tables(input: &mut Bits) -> Result<(Huffman, Huffman), String> {
    const ORDER: [usize; 19] = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
    let nlen = input.bits(5)? as usize + 257;
    let ndist = input.bits(5)? as usize + 1;
    let ncode = input.bits(4)? as usize + 4;
    if nlen > 286 || ndist > 30 {
        return Err("zlib: demasiados códigos".into());
    }
    let mut code_lengths = [0u8; 19];
    for &slot in ORDER.iter().take(ncode) {
        code_lengths[slot] = input.bits(3)? as u8;
    }
    let lencode = Huffman::new(&code_lengths)?;
    let mut lengths = vec![0u8; nlen + ndist];
    let mut i = 0;
    while i < nlen + ndist {
        let symbol = lencode.decode(input)?;
        let (value, repeat) = match symbol {
            0..=15 => (symbol as u8, 1),
            16 => {
                if i == 0 {
                    return Err("zlib: repetición sin longitud previa".into());
                }
                (lengths[i - 1], 3 + input.bits(2)? as usize)
            }
            17 => (0, 3 + input.bits(3)? as usize),
            _ => (0, 11 + input.bits(7)? as usize),
        };
        if i + repeat > nlen + ndist {
            return Err("zlib: demasiadas longitudes".into());
        }
        for _ in 0..repeat {
            lengths[i] = value;
            i += 1;
        }
    }
    if lengths[256] == 0 {
        return Err("zlib: falta el código de fin de bloque".into());
    }
    Ok((Huffman::new(&lengths[..nlen])?, Huffman::new(&lengths[nlen..])?))
}

#[cfg(test)]
mod tests {
    use super::*;

    // Flujos producidos por zlib real (Python 3.12, `zlib.compress`).
    // b"hello world\n", nivel 6: un bloque Huffman fijo.
    const FIXED: [u8; 20] = [
        0x78, 0x9c, 0xcb, 0x48, 0xcd, 0xc9, 0xc9, 0x57, 0x28, 0xcf, 0x2f, 0xca, 0x49, 0xe1, 0x02,
        0x00, 0x1e, 0x72, 0x04, 0x67,
    ];

    #[test]
    fn inflates_fixed_huffman() {
        assert_eq!(decompress(&FIXED).unwrap(), b"hello world\n");
    }

    #[test]
    fn inflates_dynamic_huffman() {
        // 120 líneas "entry N: content-addressed storage\n", nivel 9.
        let expected: String = (1..=120)
            .map(|i| format!("entry {i}: content-addressed storage\n"))
            .collect();
        assert_eq!(decompress(DYNAMIC).unwrap(), expected.as_bytes());
    }

    #[test]
    fn round_trips_empty_small_and_multi_block_data() {
        let big: Vec<u8> = (0..200_000u32).map(|i| (i * 7 % 251) as u8).collect();
        for data in [&b""[..], &b"blob 0\0"[..], &big[..]] {
            let packed = compress(data);
            assert_eq!(packed[0], 0x78);
            assert_eq!(decompress(&packed).unwrap(), data);
        }
    }

    #[test]
    fn rejects_corrupt_streams() {
        assert!(decompress(b"this is not zlib").is_err());
        let mut bad = FIXED;
        bad[19] ^= 1;
        assert!(decompress(&bad).is_err());
        assert!(decompress(&FIXED[..12]).is_err());
    }

    #[test]
    fn adler32_matches_rfc_example() {
        assert_eq!(adler32(b"Wikipedia"), 0x11e6_0398);
    }

    const DYNAMIC: &[u8] = &[
        0x78, 0xda, 0x8d, 0xd7, 0xbb, 0x69, 0xc4, 0x40, 0x18, 0x85, 0xd1, 0xdc, 0x55, 0xa8, 0x01, 0xc3,
        0xbc, 0x1f, 0xee, 0x66, 0x59, 0x09, 0x67, 0x5a, 0xd0, 0x2a, 0x71, 0xf7, 0x06, 0x17, 0xe0, 0x39,
        0xf9, 0x8d, 0x0e, 0x62, 0xf4, 0x7f, 0xc7, 0x79, 0x5f, 0x3f, 0x5b, 0xfc, 0xda, 0x9e, 0xaf, 0xf3,
        0x3e, 0xce, 0xfb, 0xf3, 0xb1, 0xef, 0xd7, 0xf1, 0x7e, 0x1f, 0xfb, 0xf6, 0xbe, 0x5f, 0xd7, 0xe3,
        0xfb, 0xf8, 0x38, 0xfe, 0x26, 0x69, 0x3d, 0xc9, 0xeb, 0x49, 0x59, 0x4f, 0xea, 0x7a, 0xd2, 0xd6,
        0x93, 0xbe, 0x9e, 0x8c, 0xf5, 0x64, 0xae, 0x27, 0x31, 0xc0, 0x06, 0x7c, 0x23, 0x00, 0x47, 0x10,
        0x8e, 0x40, 0x1c, 0xc1, 0x38, 0x02, 0x72, 0x04, 0xe5, 0x08, 0xcc, 0x11, 0x9c, 0x13, 0x38, 0x27,
        0xf9, 0x8e, 0xc1, 0x39, 0x81, 0x73, 0x02, 0xe7, 0x04, 0xce, 0x09, 0x9c, 0x13, 0x38, 0x27, 0x70,
        0x4e, 0xe0, 0x9c, 0xc1, 0x39, 0x83, 0x73, 0x96, 0x07, 0x03, 0x9c, 0x33, 0x38, 0x67, 0x70, 0xce,
        0xe0, 0x9c, 0xc1, 0x39, 0x83, 0x73, 0x06, 0xe7, 0x02, 0xce, 0x05, 0x9c, 0x0b, 0x38, 0x17, 0x79,
        0x99, 0xc1, 0xb9, 0x80, 0x73, 0x01, 0xe7, 0x02, 0xce, 0x05, 0x9c, 0x0b, 0x38, 0x57, 0x70, 0xae,
        0xe0, 0x5c, 0xc1, 0xb9, 0x82, 0x73, 0x95, 0x5f, 0x20, 0x38, 0x57, 0x70, 0xae, 0xe0, 0x5c, 0xc1,
        0xb9, 0x82, 0x73, 0x03, 0xe7, 0x06, 0xce, 0x0d, 0x9c, 0x1b, 0x38, 0x37, 0x70, 0x6e, 0x72, 0x6b,
        0x80, 0x73, 0x03, 0xe7, 0x06, 0xce, 0x0d, 0x9c, 0x3b, 0x38, 0x77, 0x70, 0xee, 0xe0, 0xdc, 0xc1,
        0xb9, 0x83, 0x73, 0x07, 0xe7, 0x2e, 0x47, 0x1d, 0x38, 0x77, 0x70, 0xee, 0xe0, 0x3c, 0xc0, 0x79,
        0x80, 0xf3, 0x00, 0xe7, 0x01, 0xce, 0x03, 0x9c, 0x07, 0x38, 0x0f, 0x70, 0x1e, 0x72, 0x3d, 0x83,
        0xf3, 0x00, 0xe7, 0x09, 0xce, 0x13, 0x9c, 0x27, 0x38, 0x4f, 0x70, 0x9e, 0xe0, 0x3c, 0xc1, 0x79,
        0x82, 0xf3, 0x04, 0xe7, 0x29, 0x99, 0x42, 0x9d, 0x22, 0xa1, 0x12, 0xa4, 0x54, 0x82, 0xa4, 0x4a,
        0x90, 0x56, 0x09, 0x12, 0x2b, 0x41, 0x6a, 0x25, 0x48, 0xae, 0x04, 0xe9, 0x95, 0x20, 0xc1, 0x12,
        0x44, 0xdc, 0xd2, 0x50, 0xc4, 0x29, 0x0e, 0xa9, 0x0e, 0x29, 0x0f, 0xa9, 0x0f, 0x29, 0x10, 0xa9,
        0x10, 0x29, 0x11, 0xa5, 0x11, 0xe3, 0xff, 0x91, 0xf8, 0x0b, 0xef, 0x2f, 0x1f, 0x8a,
    ];
}
