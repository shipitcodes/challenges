//! Punto de entrada: lee el guion de tareas completo desde stdin, lo valida
//! y lo ejecuta sobre tu pool. El contrato exacto está en la guía de cada etapa.
//!
//! Este archivo es el *conductor*: interpreta los comandos del guion en orden.
//! El pool vive en `pool.rs` y no debería saber nada del formato del guion.

mod pool;

use std::io::{self, Read};

/// Valida todo el guion y, solo si es válido, lo ejecuta e imprime en stdout.
///
/// Si el guion es inválido, devuelve `Err("line N: <motivo>")` (o
/// `Err("empty script")`) sin haber impreso nada: `main` lo muestra en stderr
/// como `error: ...` y termina con código 1.
fn run(script: &str) -> Result<(), String> {
    let _ = script;
    Err("implementa el intérprete del guion y el pool de hilos (etapa workers-and-tasks)".to_string())
}

fn main() {
    let mut input = String::new();
    if let Err(error) = io::stdin().read_to_string(&mut input) {
        eprintln!("error: {error}");
        std::process::exit(1);
    }
    if let Err(message) = run(&input) {
        eprintln!("error: {message}");
        std::process::exit(1);
    }
}
