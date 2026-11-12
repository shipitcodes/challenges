//! mygit: tu propia implementación de Git.
//!
//! El arnés (harness/run.sh) ejecuta el binario compilado como el comando
//! `mygit`, con los argumentos de la línea de comandos en `std::env::args()`.
//! Cada etapa agrega uno o más subcomandos; la guía de la etapa describe su
//! contrato exacto.
//!
//! La biblioteca estándar de Rust no trae zlib, SHA-1 ni hexadecimal. Para que
//! todos los lenguajes empiecen con las mismas piezas, este starter incluye
//! `zlib`, `sha1` y `hex` (equivalentes a la biblioteca estándar de Go y
//! Python). Úsalos; no son parte del reto.
mod hex;
mod sha1;
mod zlib;

use std::process;

/// Reporta un error con el formato del proyecto y termina con código 1.
fn fail(message: &str) -> ! {
    eprintln!("error: {message}");
    process::exit(1);
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let Some(command) = args.first() else {
        fail("implementa mygit: falta el comando");
    };
    fail(&format!("implementa el comando '{command}'"));
}
