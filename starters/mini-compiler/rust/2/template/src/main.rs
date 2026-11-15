// Punto de entrada del compilador de Mini.
// La primera línea de stdin es el modo (tokens, ast, symbols, types, check,
// bytecode, bytecode -O, run o run -O) y el resto es el código fuente.
use std::io::{self, Read, Write};

/// Lo que produce una ejecución: stdout, stderr y el código de salida.
struct Outcome {
    stdout: Vec<u8>,
    stderr: Vec<u8>,
    code: i32,
}

/// Compila (y, en los modos run, ejecuta) `source` según `mode`.
fn run(mode: &str, source: &[u8]) -> Outcome {
    let _ = source;
    Outcome {
        stdout: Vec::new(),
        stderr: format!("error: implementa el modo '{mode}' del compilador\n").into_bytes(),
        code: 1,
    }
}

fn main() {
    let mut input = Vec::new();
    if let Err(error) = io::stdin().read_to_end(&mut input) {
        eprintln!("error: no se pudo leer stdin: {error}");
        std::process::exit(1);
    }
    let (mode, source) = match input.iter().position(|&byte| byte == b'\n') {
        Some(end) => (&input[..end], &input[end + 1..]),
        None => (&input[..], &input[input.len()..]),
    };
    let mode = String::from_utf8_lossy(mode).into_owned();
    let outcome = run(&mode, source);
    let mut stdout = io::stdout().lock();
    let _ = stdout.write_all(&outcome.stdout);
    let _ = stdout.flush();
    let mut stderr = io::stderr().lock();
    let _ = stderr.write_all(&outcome.stderr);
    let _ = stderr.flush();
    std::process::exit(outcome.code);
}
