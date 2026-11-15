// Trazador de rayos: lee una escena línea por línea desde stdin.
// Esta plantilla solo resuelve la entrada y salida; cada comando está por
// implementar. Consulta la guía de la etapa para el formato exacto.
use std::io::{self, Read, Write};

/// Ejecuta un comando. Añade a `out` lo que deba imprimirse; main() lo
/// escribe en stdout solo si toda la entrada es válida. Un `Err` se imprime
/// como "error: line N: <mensaje>".
fn execute(command: &str, args: &[&str], out: &mut String) -> Result<(), String> {
    let _ = (args, out);
    Err(format!("implementa el comando '{command}'"))
}

fn main() {
    let mut input = String::new();
    if let Err(error) = io::stdin().read_to_string(&mut input) {
        eprintln!("error: {error}");
        std::process::exit(1);
    }
    let mut out = String::new();
    let mut lines: Vec<&str> = input.split('\n').collect();
    if lines.last() == Some(&"") {
        lines.pop();
    }
    for (index, raw) in lines.iter().enumerate() {
        let line = raw.strip_suffix('\r').unwrap_or(raw);
        let tokens: Vec<&str> = line.split([' ', '\t']).filter(|t| !t.is_empty()).collect();
        if tokens.is_empty() || tokens[0].starts_with('#') {
            continue;
        }
        if let Err(message) = execute(tokens[0], &tokens[1..], &mut out) {
            eprintln!("error: line {}: {message}", index + 1);
            std::process::exit(1);
        }
    }
    io::stdout().write_all(out.as_bytes()).expect("stdout");
}
