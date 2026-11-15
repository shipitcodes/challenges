//! Tu resolvedor DNS. Lee una sesión de comandos por stdin, una línea por
//! comando, y escribe los resultados en stdout. Consulta el README y la guía
//! de cada etapa para conocer el formato exacto de cada comando.

use std::io::{self, Read, Write};
use std::process;

/// Estado que se conserva entre líneas: rutas, servidores raíz, el reloj
/// simulado y la caché. Agrega aquí lo que necesites.
struct Session {
    out: Vec<String>,
}

impl Session {
    fn run(&mut self, line: &str) -> Result<(), String> {
        let fields: Vec<&str> = line.split_whitespace().collect();
        if fields.is_empty() || fields[0].starts_with('#') {
            return Ok(());
        }
        let (command, _args) = (fields[0], &fields[1..]);
        match command {
            "header" => Err("implementa el comando header (etapa 1)".to_string()),
            "query" | "route" | "ask" => Err(format!("implementa el comando {command} (etapa 2)")),
            "decode" => Err("implementa el comando decode (etapa 3)".to_string()),
            "root" | "resolve" => Err(format!("implementa el comando {command} (etapa 6)")),
            "now" => Err("implementa el comando now (etapa 8)".to_string()),
            _ => Err(format!("comando desconocido: {command}")),
        }
    }
}

fn flush(lines: &mut Vec<String>) {
    let mut stdout = io::stdout().lock();
    for line in lines.drain(..) {
        let _ = writeln!(stdout, "{line}");
    }
    let _ = stdout.flush();
}

fn main() {
    let mut input = String::new();
    if let Err(error) = io::stdin().read_to_string(&mut input) {
        eprintln!("error: {error}");
        process::exit(1);
    }
    let mut session = Session { out: Vec::new() };
    for line in input.split('\n') {
        if let Err(error) = session.run(line) {
            // Conserva la salida de las líneas anteriores antes de terminar.
            flush(&mut session.out);
            eprintln!("error: {error}");
            process::exit(1);
        }
    }
    flush(&mut session.out);
}
