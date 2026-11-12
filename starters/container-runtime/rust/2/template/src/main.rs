// mycontainer: un runtime de contenedores mínimo para Linux.
//
// Uso: mycontainer run [OPCIONES] [--] COMANDO [ARG...]
//
// Las guías de cada etapa definen las opciones, lo que debe ver el proceso
// dentro del contenedor y los códigos de salida. Los errores del runtime van a
// stderr con el prefijo "error:" y terminan con código 125; stdout queda solo
// para la salida del comando del contenedor.
//
// Solo hay biblioteca estándar (no hay Cargo ni crates). Las llamadas al
// sistema que std no expone (clone, unshare, mount, pivot_root, prctl...) se
// declaran en un bloque `extern "C"`; glibc ya está enlazada.
use std::process::exit;

const USAGE: &str = "uso: mycontainer run [OPCIONES] [--] COMANDO [ARG...]";

fn run(args: &[String]) -> Result<(), String> {
    let _ = args;
    Err("implementa `mycontainer run` (empieza por la etapa clone-namespaces)".into())
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match args.first().map(String::as_str) {
        None => {
            eprintln!("error: falta el subcomando\n{USAGE}");
            exit(125);
        }
        Some("run") => {}
        Some(other) => {
            eprintln!("error: subcomando desconocido: {other}\n{USAGE}");
            exit(125);
        }
    }
    if let Err(message) = run(&args[1..]) {
        eprintln!("error: {message}");
        exit(1);
    }
}
