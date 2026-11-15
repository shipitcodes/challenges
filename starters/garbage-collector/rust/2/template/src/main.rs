// Gestor de memoria para una VM de juguete.
//
// La entrada estándar trae un programa completo, una instrucción por línea
// (`heap 64`, `new r0 pi`, `walk`, ...). Las guías de cada etapa definen la
// sintaxis, el heap y la salida exacta. Esta plantilla solo lee la entrada.
use std::io::{self, Read};

fn run(_program: &str) -> Result<String, String> {
    // Primero valida el programa completo; después reserva el heap y ejecuta.
    Err("implementa el gestor de memoria (empieza por la etapa heap-allocation)".to_string())
}

fn main() {
    let mut program = String::new();
    if io::stdin().read_to_string(&mut program).is_err() {
        eprintln!("error: line 1: la entrada no es texto válido");
        std::process::exit(1);
    }
    match run(&program) {
        Ok(output) => print!("{output}"),
        Err(message) => {
            eprintln!("error: {message}");
            std::process::exit(1);
        }
    }
}
