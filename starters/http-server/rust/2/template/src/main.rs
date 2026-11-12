//! Tu servidor HTTP/1.1. Este archivo es tuyo: impleméntalo etapa por etapa.
//!
//! El arnés lo arranca así (también puedes hacerlo tú para probar con curl):
//!
//!     ./.shipcode/server --port 8080 --directory ./public
//!
//! Usa solo la biblioteca estándar (`std::net`, `std::io`, `std::thread`,
//! `std::fs`...). No uses crates: el sandbox de pruebas no tiene internet y el
//! objetivo es escribir tú el protocolo.

use std::process::exit;

struct Options {
    port: u16,
    directory: String,
}

fn parse_options() -> Option<Options> {
    let mut port = None;
    let mut directory = None;
    let mut args = std::env::args().skip(1);
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--port" => port = args.next()?.parse::<u16>().ok(),
            "--directory" => directory = args.next(),
            _ => return None,
        }
    }
    Some(Options { port: port?, directory: directory? })
}

fn main() {
    let Some(options) = parse_options() else {
        eprintln!("error: uso: server --port N --directory DIR");
        exit(2);
    };
    let _ = &options.directory;
    // Etapa 1: escucha en 127.0.0.1:options.port, acepta conexiones en un
    // ciclo y responde a cada petición. Consulta la guía de la etapa.
    eprintln!("error: implementa el servidor HTTP: escucha en 127.0.0.1:{}", options.port);
    exit(1);
}
