//! Tu shell. Lee el README y la guía de la primera etapa antes de empezar.

/// Ejecuta el script línea por línea y devuelve el código con el que debe
/// terminar el shell (el estado del último comando).
fn run_script(_script: &str) -> i32 {
    eprintln!("error: implementa el shell: lee cada línea del script y ejecútala");
    1
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    match args.len() {
        2 => {
            // read_to_string cierra el archivo antes de volver: los hijos no lo heredan.
            let script = match std::fs::read_to_string(&args[1]) {
                Ok(text) => text,
                Err(error) => {
                    eprintln!("error: no se pudo leer {}: {error}", args[1]);
                    std::process::exit(127);
                }
            };
            std::process::exit(run_script(&script));
        }
        1 => {
            // Sin argumentos: modo manual. Lee comandos de stdin y escribe el
            // prompt "$ " en stderr solo si stdin es una terminal.
            eprintln!("error: implementa el modo interactivo: lee comandos de stdin");
            std::process::exit(1);
        }
        _ => {
            eprintln!("error: uso: {} [script]", args[0]);
            std::process::exit(2);
        }
    }
}
