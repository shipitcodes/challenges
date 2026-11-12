// Punto de entrada de tu motor clave-valor.
//
// El arnés (harness/run.sh) ejecuta este programa como `kv <dir>`. Cada
// proceso es una sesión: abre (o crea) la base de datos en <dir>, lee
// comandos por stdin, uno por línea, y escribe sus respuestas por stdout.
// Los errores fatales van a stderr con el prefijo `error:` y código 1.

// CRC-32 lista para usar desde la etapa write-ahead-log: crc32::checksum(&bytes).
#[allow(dead_code)]
mod crc32;

use std::io::{self, BufRead, Write};

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let stdin = io::stdin();
    let mut input = stdin.lock();
    let mut out = io::BufWriter::new(io::stdout().lock());
    let result = run(&args, &mut input, &mut out);
    let _ = out.flush();
    if let Err(message) = result {
        eprintln!("error: {message}");
        std::process::exit(1);
    }
}

/// Atiende una sesión completa con los argumentos de la línea de comandos.
fn run(args: &[String], input: &mut dyn BufRead, out: &mut dyn Write) -> Result<(), String> {
    let _ = (args, input, out);
    Err("implementa la sesión de comandos de kv (etapa memory-store)".to_string())
}
