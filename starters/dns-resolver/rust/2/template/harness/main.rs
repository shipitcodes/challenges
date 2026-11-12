//! Arnés de pruebas de Shipcode para dns-resolver. No lo modifiques.
//!
//! Uso: .shipcode/harness PROGRAMA [ARGUMENTOS...] < escenario.txt
//!
//! El escenario llega por stdin. Las líneas que empiezan con `@` describen
//! servidores DNS falsos; las que empiezan con `#` son comentarios; todas las
//! demás se reenvían a tu programa por su stdin.
//!
//!   @server IP        declara un servidor falso con esa dirección IPv4
//!   @query HEX        regla del último servidor: aplica a un datagrama cuyos
//!                     bytes, a partir del tercero, son exactamente HEX
//!   @reply HEX        datagrama que responde la regla; sus dos primeros bytes
//!                     se sustituyen por los dos primeros bytes de la consulta
//!   @reply-raw HEX    datagrama que responde la regla, sin cambios
//!
//! Cada servidor escucha en 127.0.0.1 con un puerto UDP libre. Antes de las
//! líneas del escenario, tu programa recibe una línea `route IP 127.0.0.1:PUERTO`
//! por servidor, en el orden en que se declararon. Si un servidor tiene varias
//! reglas con el mismo HEX, la primera responde a la primera consulta, la
//! segunda a la segunda, y la última sigue respondiendo después. Una regla sin
//! `@reply` no responde. Un datagrama sin regla se ignora y se informa en stderr.
//!
//! El arnés sale con el código de tu programa. Si tu programa no termina en
//! 10 segundos, lo detiene y sale con 1. Con DNS_HARNESS_TRACE=1 informa en
//! stderr cada datagrama recibido.

use std::collections::HashMap;
use std::io::{self, Read, Write};
use std::net::UdpSocket;
use std::process::{self, Command, Stdio};
use std::thread;
use std::time::{Duration, Instant};

const DEADLINE_SECONDS: u64 = 10;

struct Reply {
    raw: bool,
    data: Vec<u8>,
}

struct Rule {
    query: Vec<u8>,
    replies: Vec<Reply>,
}

struct Server {
    ip: String,
    rules: Vec<Rule>,
}

fn log(message: &str) {
    let mut err = io::stderr().lock();
    let _ = err.write_all(message.as_bytes());
    let _ = err.flush();
}

fn fail(code: i32, message: &str) -> ! {
    log(&format!("error: harness: {message}\n"));
    process::exit(code);
}

fn hex_of(data: &[u8]) -> String {
    data.iter().map(|b| format!("{b:02x}")).collect()
}

fn parse_hex(text: &str, number: usize) -> Vec<u8> {
    let bytes = text.as_bytes();
    if bytes.len() % 2 != 0 || !bytes.iter().all(|c| c.is_ascii_hexdigit()) {
        fail(2, &format!("línea {number}: hexadecimal inválido"));
    }
    (0..bytes.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&text[i..i + 2], 16).unwrap())
        .collect()
}

fn valid_ip(text: &str) -> bool {
    let parts: Vec<&str> = text.split('.').collect();
    parts.len() == 4
        && parts.iter().all(|p| {
            !p.is_empty()
                && p.len() <= 3
                && p.bytes().all(|c| c.is_ascii_digit())
                && p.parse::<u32>().map(|n| n <= 255).unwrap_or(false)
        })
}

fn parse_scenario(text: &str) -> (Vec<Server>, Vec<String>) {
    let mut servers: Vec<Server> = Vec::new();
    let mut forwarded = Vec::new();
    let mut lines: Vec<&str> = text.split('\n').collect();
    if lines.last() == Some(&"") {
        lines.pop();
    }
    for (i, line) in lines.iter().enumerate() {
        let number = i + 1;
        if line.starts_with('#') {
            continue;
        }
        if !line.starts_with('@') {
            forwarded.push(line.to_string());
            continue;
        }
        let parts: Vec<&str> = line.split_whitespace().collect();
        let (directive, args) = (parts[0], &parts[1..]);
        if args.len() != 1 {
            fail(2, &format!("línea {number}: {directive} necesita un argumento"));
        }
        match directive {
            "@server" => {
                if !valid_ip(args[0]) {
                    fail(2, &format!("línea {number}: dirección IPv4 inválida: {}", args[0]));
                }
                if servers.iter().any(|s| s.ip == args[0]) {
                    fail(2, &format!("línea {number}: servidor repetido: {}", args[0]));
                }
                servers.push(Server { ip: args[0].to_string(), rules: Vec::new() });
            }
            "@query" => {
                let query = parse_hex(args[0], number);
                match servers.last_mut() {
                    Some(s) => s.rules.push(Rule { query, replies: Vec::new() }),
                    None => fail(2, &format!("línea {number}: @query antes de @server")),
                }
            }
            "@reply" | "@reply-raw" => {
                let data = parse_hex(args[0], number);
                if directive == "@reply" && data.len() < 2 {
                    fail(2, &format!("línea {number}: @reply necesita al menos 2 bytes"));
                }
                match servers.last_mut().and_then(|s| s.rules.last_mut()) {
                    Some(r) => r.replies.push(Reply { raw: directive == "@reply-raw", data }),
                    None => fail(2, &format!("línea {number}: {directive} antes de @query")),
                }
            }
            _ => fail(2, &format!("línea {number}: directiva desconocida: {directive}")),
        }
    }
    (servers, forwarded)
}

fn serve(socket: UdpSocket, server: Server, trace: bool) {
    let mut used: HashMap<Vec<u8>, usize> = HashMap::new();
    let mut buf = vec![0u8; 65535];
    loop {
        let (n, peer) = match socket.recv_from(&mut buf) {
            Ok(received) => received,
            Err(_) => return,
        };
        let data = &buf[..n];
        let matching: Vec<usize> = if data.len() >= 2 {
            (0..server.rules.len()).filter(|&i| server.rules[i].query == data[2..]).collect()
        } else {
            Vec::new()
        };
        if matching.is_empty() {
            log(&format!("harness: {} ignoró una consulta inesperada: {}\n", server.ip, hex_of(data)));
            continue;
        }
        let seen = used.entry(data[2..].to_vec()).or_insert(0);
        let index = matching[(*seen).min(matching.len() - 1)];
        *seen += 1;
        let rule = &server.rules[index];
        if trace {
            log(&format!(
                "harness: {} recibió {} -> regla {}, {} respuesta(s)\n",
                server.ip,
                hex_of(data),
                index + 1,
                rule.replies.len()
            ));
        }
        for reply in &rule.replies {
            let mut packet = reply.data.clone();
            if !reply.raw {
                packet[..2].copy_from_slice(&data[..2]);
            }
            let _ = socket.send_to(&packet, peer);
        }
    }
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.is_empty() {
        fail(2, "uso: .shipcode/harness PROGRAMA [ARGUMENTOS...]");
    }
    let mut input = Vec::new();
    if let Err(error) = io::stdin().read_to_end(&mut input) {
        fail(2, &format!("no se pudo leer el escenario: {error}"));
    }
    let text = match String::from_utf8(input) {
        Ok(text) => text,
        Err(_) => fail(2, "el escenario no es UTF-8"),
    };
    let (servers, forwarded) = parse_scenario(&text);
    let trace = matches!(std::env::var("DNS_HARNESS_TRACE"), Ok(v) if !v.is_empty() && v != "0");
    let mut routes = Vec::new();
    for server in servers {
        let socket = match UdpSocket::bind("127.0.0.1:0") {
            Ok(socket) => socket,
            Err(error) => fail(1, &format!("no se pudo abrir un puerto UDP en 127.0.0.1: {error}")),
        };
        let port = socket.local_addr().map(|a| a.port()).unwrap_or(0);
        routes.push(format!("route {} 127.0.0.1:{port}", server.ip));
        thread::spawn(move || serve(socket, server, trace));
    }
    let mut stdin = String::new();
    for line in routes.iter().chain(forwarded.iter()) {
        stdin.push_str(line);
        stdin.push('\n');
    }
    let mut child = match Command::new(&args[0])
        .args(&args[1..])
        .stdin(Stdio::piped())
        .stdout(Stdio::inherit())
        .stderr(Stdio::inherit())
        .spawn()
    {
        Ok(child) => child,
        Err(error) => fail(1, &format!("no se pudo iniciar {}: {error}", args[0])),
    };
    let mut pipe = child.stdin.take().expect("stdin");
    thread::spawn(move || {
        let _ = pipe.write_all(stdin.as_bytes());
    });
    let limit = Instant::now() + Duration::from_secs(DEADLINE_SECONDS);
    loop {
        match child.try_wait() {
            Ok(Some(status)) => {
                if let Some(code) = status.code() {
                    process::exit(code);
                }
                #[cfg(unix)]
                {
                    use std::os::unix::process::ExitStatusExt;
                    if let Some(signal) = status.signal() {
                        fail(1, &format!("tu programa terminó por la señal {signal}"));
                    }
                }
                fail(1, "tu programa terminó sin código de salida");
            }
            Ok(None) => {
                if Instant::now() >= limit {
                    let _ = child.kill();
                    let _ = child.wait();
                    fail(1, &format!("tu programa no terminó en {DEADLINE_SECONDS} segundos"));
                }
                thread::sleep(Duration::from_millis(5));
            }
            Err(error) => fail(1, &format!("no se pudo esperar a tu programa: {error}")),
        }
    }
}
