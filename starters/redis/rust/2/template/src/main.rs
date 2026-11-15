// Servidor compatible con Redis. Este archivo es el punto de entrada de tu
// proyecto; puedes dividirlo en módulos (`mod nombre;` con src/nombre.rs).
//
// El arnés de pruebas lo arranca con las mismas opciones que redis-server:
//
//     .shipcode/app --port 21234 --dir /tmp/shipcode-redis.x/data --dbfilename dump.rdb
//
// Tu servidor debe escuchar en 127.0.0.1:<port>, hablar RESP con cada
// cliente y seguir en marcha hasta que lo detengan. La guía de cada etapa
// describe lo que debe responder.

/// Opciones de línea de comandos.
#[allow(dead_code)]
struct Config {
    port: u16,
    dir: String,        // carpeta del snapshot (etapa «Snapshots y reinicio»)
    dbfilename: String, // nombre del archivo de snapshot
    save: String,       // reglas «segundos cambios ...» (última etapa)
}

/// Lee pares --opción valor. Los valores por omisión son los de Redis.
fn parse_args(args: &[String]) -> Result<Config, String> {
    let mut config = Config {
        port: 6379,
        dir: ".".into(),
        dbfilename: "dump.rdb".into(),
        save: String::new(),
    };
    for pair in args.chunks(2) {
        let name = &pair[0];
        let value = pair.get(1).ok_or(format!("falta el valor de {name}"))?;
        match name.as_str() {
            "--port" => {
                config.port = match value.parse::<u16>() {
                    Ok(port) if port > 0 => port,
                    _ => return Err(format!("puerto inválido: {value}")),
                }
            }
            "--dir" => config.dir = value.clone(),
            "--dbfilename" => config.dbfilename = value.clone(),
            "--save" => config.save = value.clone(),
            _ => return Err(format!("opción desconocida: {name}")),
        }
    }
    Ok(config)
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let config = match parse_args(&args) {
        Ok(config) => config,
        Err(error) => {
            eprintln!("error: {error}");
            std::process::exit(1);
        }
    };
    eprintln!(
        "error: implementa el servidor: escucha en 127.0.0.1:{} y responde a PING (etapa 1)",
        config.port
    );
    std::process::exit(1);
}
