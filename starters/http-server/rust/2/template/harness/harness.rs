//! Arnés de pruebas de Shipcode para http-server. No lo modifiques.
//!
//! Uso (desde la raíz del proyecto, después del build):
//!
//!     ./.shipcode/harness ./.shipcode/server < escenario.txt
//!
//! Lee un escenario por stdin, crea un directorio temporal con los archivos del
//! escenario, arranca tu servidor con `--port N --directory DIR` en un puerto
//! libre de 127.0.0.1, espera a que acepte conexiones y ejecuta los comandos con
//! un cliente TCP propio. Imprime en stdout una transcripción de lo enviado y lo
//! recibido. Lo que tu servidor escribe en stdout y stderr se guarda en un
//! archivo y, al terminar, se copia al stderr del arnés (hasta 64 KiB). El
//! README documenta el lenguaje de escenarios y el formato de la transcripción.
//! Los arneses de C, Go, Python y Rust se comportan exactamente igual.

use std::collections::HashMap;
use std::fs;
use std::io::{self, ErrorKind, Read, Write};
use std::net::{Ipv4Addr, SocketAddr, SocketAddrV4, TcpListener, TcpStream};
use std::os::unix::process::{CommandExt, ExitStatusExt};
use std::path::PathBuf;
use std::process::{Child, Command as Process, ExitStatus, Stdio};
use std::sync::atomic::{AtomicI32, Ordering};
use std::thread::sleep;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const READ_DEADLINE_MS: u64 = 5000;
const WRITE_DEADLINE_MS: u64 = 5000;
const START_DEADLINE_MS: u64 = 10000;
const STOP_GRACE_MS: u64 = 2000;
const CONNECT_TIMEOUT_MS: u64 = 5000;
const MAX_REPEAT: usize = 1_000_000;
const MAX_DATA: usize = 8 * 1024 * 1024;
const MAX_SLEEP_MS: usize = 10_000;
const MAX_RECV: usize = 16 * 1024 * 1024;
const MAX_CONNECTIONS: usize = 64;
const MAX_LOG: u64 = 65536;
const READ_CHUNK: usize = 65536;
const SIGHUP: i32 = 1;
const SIGINT: i32 = 2;
const SIGKILL: i32 = 9;
const SIGTERM: i32 = 15;

extern "C" {
    fn kill(pid: i32, sig: i32) -> i32;
    fn signal(signum: i32, handler: usize) -> usize;
    fn _exit(status: i32) -> !;
}

static SERVER_GROUP: AtomicI32 = AtomicI32::new(0);

extern "C" fn interrupted(sig: i32) {
    let group = SERVER_GROUP.load(Ordering::SeqCst);
    unsafe {
        if group > 0 {
            kill(-group, SIGKILL);
        }
        _exit(128 + sig);
    }
}

/// Error del escenario o del servidor: se informa en stderr y se sale con 1.
struct Failure(String);

type Outcome<T> = Result<T, Failure>;

fn scenario_error(line: usize, detail: &str) -> Failure {
    Failure(format!("escenario, línea {line}: {detail}"))
}

// ---------------------------------------------------------------------------
// Lectura del escenario

#[derive(PartialEq)]
enum Kind {
    Word,
    Str,
}

struct Token {
    kind: Kind,
    value: Vec<u8>,
    repeat: usize,
}

enum Action {
    File(Vec<u8>, Vec<u8>),
    Start,
    Stop,
    Sleep(usize),
    Connect(String),
    Close(String),
    Send(String, Vec<u8>),
    Recv(String, Option<usize>),
}

fn is_hex(c: u8) -> bool {
    c.is_ascii_hexdigit()
}

fn hex_value(c: u8) -> u8 {
    match c {
        b'0'..=b'9' => c - b'0',
        b'A'..=b'F' => c - b'A' + 10,
        _ => c - b'a' + 10,
    }
}

fn tokenize(text: &[u8], line: usize) -> Outcome<Vec<Token>> {
    let mut tokens = Vec::new();
    let (mut i, n) = (0, text.len());
    while i < n {
        let c = text[i];
        if c == b' ' || c == b'\t' {
            i += 1;
            continue;
        }
        if c == b'"' {
            i += 1;
            let mut value = Vec::new();
            let mut closed = false;
            while i < n {
                let c = text[i];
                if c == b'"' {
                    closed = true;
                    i += 1;
                    break;
                }
                if c == b'\\' {
                    if i + 1 >= n {
                        return Err(scenario_error(line, "escape inválido"));
                    }
                    match text[i + 1] {
                        b'n' => value.push(b'\n'),
                        b'r' => value.push(b'\r'),
                        b't' => value.push(b'\t'),
                        b'\\' => value.push(b'\\'),
                        b'"' => value.push(b'"'),
                        b'x' => {
                            if i + 3 >= n || !is_hex(text[i + 2]) || !is_hex(text[i + 3]) {
                                return Err(scenario_error(line, "escape inválido"));
                            }
                            value.push(hex_value(text[i + 2]) * 16 + hex_value(text[i + 3]));
                            i += 4;
                            continue;
                        }
                        _ => return Err(scenario_error(line, "escape inválido")),
                    }
                    i += 2;
                    continue;
                }
                value.push(c);
                i += 1;
            }
            if !closed {
                return Err(scenario_error(line, "cadena sin cerrar"));
            }
            let mut repeat = 1;
            if i < n && text[i] == b'*' {
                i += 1;
                let start = i;
                while i < n && text[i].is_ascii_digit() {
                    i += 1;
                }
                let digits = &text[start..i];
                if digits.is_empty() || digits.len() > 7 {
                    return Err(scenario_error(line, "repetición inválida"));
                }
                repeat = digits.iter().fold(0usize, |acc, d| acc * 10 + (d - b'0') as usize);
                if repeat < 1 || repeat > MAX_REPEAT {
                    return Err(scenario_error(line, "repetición inválida"));
                }
            }
            if i < n && text[i] != b' ' && text[i] != b'\t' {
                return Err(scenario_error(line, "argumentos inválidos"));
            }
            tokens.push(Token { kind: Kind::Str, value, repeat });
            continue;
        }
        let start = i;
        while i < n && text[i] != b' ' && text[i] != b'\t' && text[i] != b'"' {
            i += 1;
        }
        if i < n && text[i] == b'"' {
            return Err(scenario_error(line, "argumentos inválidos"));
        }
        tokens.push(Token { kind: Kind::Word, value: text[start..i].to_vec(), repeat: 1 });
    }
    Ok(tokens)
}

fn is_name(word: &[u8]) -> bool {
    !word.is_empty()
        && word.len() <= 16
        && word[0].is_ascii_lowercase()
        && word.iter().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
}

fn number(word: &[u8], low: usize, high: usize, line: usize) -> Outcome<usize> {
    if word.is_empty() || word.len() > 9 || !word.iter().all(|c| c.is_ascii_digit()) {
        return Err(scenario_error(line, "argumentos inválidos"));
    }
    let value = word.iter().fold(0usize, |acc, d| acc * 10 + (d - b'0') as usize);
    if value < low || value > high {
        return Err(scenario_error(line, "argumentos inválidos"));
    }
    Ok(value)
}

fn data_value(tokens: &[Token], line: usize) -> Outcome<Vec<u8>> {
    if tokens.is_empty() || tokens.iter().any(|t| t.kind != Kind::Str) {
        return Err(scenario_error(line, "argumentos inválidos"));
    }
    let total: usize = tokens.iter().map(|t| t.value.len() * t.repeat).sum();
    if total > MAX_DATA {
        return Err(scenario_error(line, "argumentos inválidos"));
    }
    let mut out = Vec::with_capacity(total);
    for t in tokens {
        for _ in 0..t.repeat {
            out.extend_from_slice(&t.value);
        }
    }
    Ok(out)
}

fn valid_path(path: &[u8]) -> bool {
    !path.is_empty()
        && !path.contains(&0)
        && path[0] != b'/'
        && path.split(|c| *c == b'/').all(|part| !part.is_empty() && part != b"." && part != b"..")
}

fn name_of(token: &Token, line: usize) -> Outcome<String> {
    if token.kind != Kind::Word {
        return Err(scenario_error(line, "argumentos inválidos"));
    }
    if !is_name(&token.value) {
        return Err(scenario_error(line, "nombre de conexión inválido"));
    }
    Ok(String::from_utf8_lossy(&token.value).into_owned())
}

fn parse(script: &[u8]) -> Outcome<Vec<Action>> {
    let mut actions = Vec::new();
    for (index, raw) in script.split(|c| *c == b'\n').enumerate() {
        let line = index + 1;
        let raw = raw.strip_suffix(b"\r").unwrap_or(raw);
        let start = raw.iter().position(|c| *c != b' ' && *c != b'\t');
        let Some(start) = start else { continue };
        let end = raw.iter().rposition(|c| *c != b' ' && *c != b'\t').unwrap() + 1;
        let text = &raw[start..end];
        if text[0] == b'#' {
            continue;
        }
        let tokens = tokenize(text, line)?;
        if tokens[0].kind != Kind::Word {
            return Err(scenario_error(line, "comando desconocido"));
        }
        let args = &tokens[1..];
        let action = match tokens[0].value.as_slice() {
            b"start" | b"stop" => {
                if !args.is_empty() {
                    return Err(scenario_error(line, "argumentos inválidos"));
                }
                if tokens[0].value == b"start" {
                    Action::Start
                } else {
                    Action::Stop
                }
            }
            b"connect" | b"close" => {
                if args.len() != 1 {
                    return Err(scenario_error(line, "argumentos inválidos"));
                }
                let name = name_of(&args[0], line)?;
                if tokens[0].value == b"connect" {
                    Action::Connect(name)
                } else {
                    Action::Close(name)
                }
            }
            b"send" => {
                if args.len() < 2 || args[0].kind != Kind::Word {
                    return Err(scenario_error(line, "argumentos inválidos"));
                }
                let name = name_of(&args[0], line)?;
                Action::Send(name, data_value(&args[1..], line)?)
            }
            b"recv" => {
                if args.len() != 2 || args[0].kind != Kind::Word || args[1].kind != Kind::Word {
                    return Err(scenario_error(line, "argumentos inválidos"));
                }
                let name = name_of(&args[0], line)?;
                let count = if args[1].value == b"eof" {
                    None
                } else {
                    Some(number(&args[1].value, 1, MAX_RECV, line)?)
                };
                Action::Recv(name, count)
            }
            b"sleep" => {
                if args.len() != 1 || args[0].kind != Kind::Word {
                    return Err(scenario_error(line, "argumentos inválidos"));
                }
                Action::Sleep(number(&args[0].value, 0, MAX_SLEEP_MS, line)?)
            }
            b"file" => {
                if args.len() < 2 {
                    return Err(scenario_error(line, "argumentos inválidos"));
                }
                if args[0].repeat != 1 || !valid_path(&args[0].value) {
                    return Err(scenario_error(line, "ruta de archivo inválida"));
                }
                Action::File(args[0].value.clone(), data_value(&args[1..], line)?)
            }
            _ => return Err(scenario_error(line, "comando desconocido")),
        };
        actions.push(action);
    }
    Ok(actions)
}

// ---------------------------------------------------------------------------
// Transcripción

fn emit(out: &mut Vec<u8>, name: &str, arrow: &str, data: &[u8]) {
    if data.is_empty() {
        return;
    }
    let prefix = format!("{name} {arrow} ");
    let mut current: Vec<u8> = Vec::new();
    for &c in data {
        match c {
            b'\n' => {
                current.extend_from_slice(b"\\n");
                out.extend_from_slice(prefix.as_bytes());
                out.extend_from_slice(&current);
                out.push(b'\n');
                current.clear();
            }
            b'\r' => current.extend_from_slice(b"\\r"),
            b'\t' => current.extend_from_slice(b"\\t"),
            b'\\' => current.extend_from_slice(b"\\\\"),
            0x20..=0x7e => current.push(c),
            _ => current.extend_from_slice(format!("\\x{c:02x}").as_bytes()),
        }
    }
    if !current.is_empty() {
        out.extend_from_slice(prefix.as_bytes());
        out.extend_from_slice(&current);
        out.push(b'\n');
    }
}

struct Transcript {
    pending: Vec<u8>,
}

impl Transcript {
    fn line(&mut self, text: &str) {
        self.pending.extend_from_slice(text.as_bytes());
        self.pending.push(b'\n');
    }

    fn flush(&mut self) {
        let mut stdout = io::stdout().lock();
        let _ = stdout.write_all(&self.pending);
        let _ = stdout.flush();
        self.pending.clear();
    }
}

// ---------------------------------------------------------------------------
// Servidor

fn loopback(port: u16) -> SocketAddr {
    SocketAddr::V4(SocketAddrV4::new(Ipv4Addr::LOCALHOST, port))
}

fn free_port() -> Outcome<u16> {
    let probe = TcpListener::bind(loopback(0)).map_err(|_| Failure("no se pudo elegir un puerto libre".into()))?;
    probe.local_addr().map(|a| a.port()).map_err(|_| Failure("no se pudo elegir un puerto libre".into()))
}

fn port_taken(port: u16) -> bool {
    TcpListener::bind(loopback(port)).is_err()
}

fn describe(status: ExitStatus) -> String {
    match status.signal() {
        Some(sig) => format!("señal {sig}"),
        None => format!("código {}", status.code().unwrap_or(0)),
    }
}

struct Server {
    command: Vec<String>,
    directory: PathBuf,
    log: PathBuf,
    port: u16,
    child: Option<Child>,
    starts: usize,
}

impl Server {
    fn running(&self) -> bool {
        self.child.is_some()
    }

    fn spawn(&mut self) -> Outcome<()> {
        // La salida del servidor va a un archivo, nunca a las tuberías del
        // arnés: un proceso que sobreviviera no las dejaría abiertas.
        let log_error = || Failure("no se pudo crear el registro del servidor".into());
        let log = fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&self.log)
            .map_err(|_| log_error())?;
        let log_copy = log.try_clone().map_err(|_| log_error())?;
        let child = Process::new(&self.command[0])
            .args(&self.command[1..])
            .arg("--port")
            .arg(self.port.to_string())
            .arg("--directory")
            .arg(&self.directory)
            .stdin(Stdio::null())
            .stdout(Stdio::from(log))
            .stderr(Stdio::from(log_copy))
            .process_group(0)
            .spawn()
            .map_err(|_| Failure("no se pudo iniciar el servidor: comando no encontrado o no ejecutable".into()))?;
        SERVER_GROUP.store(child.id() as i32, Ordering::SeqCst);
        self.child = Some(child);
        Ok(())
    }

    fn exited(&mut self) -> Option<ExitStatus> {
        self.child.as_mut().and_then(|child| child.try_wait().ok().flatten())
    }

    fn signal_group(&self, sig: i32) {
        if let Some(child) = &self.child {
            unsafe {
                kill(-(child.id() as i32), sig);
            }
        }
    }

    /// Termina también los procesos hijos que el servidor haya creado.
    fn forget(&mut self) {
        self.signal_group(SIGKILL);
        self.child = None;
        SERVER_GROUP.store(0, Ordering::SeqCst);
    }

    fn start(&mut self) -> Outcome<()> {
        if self.running() {
            return Err(Failure("el servidor ya está en marcha".into()));
        }
        let first = self.port == 0;
        if first {
            self.port = free_port()?;
        }
        self.starts += 1;
        let mut attempts = 0;
        self.spawn()?;
        let mut deadline = Instant::now() + Duration::from_millis(START_DEADLINE_MS);
        loop {
            if let Some(status) = self.exited() {
                self.forget();
                if first && attempts < 2 && port_taken(self.port) {
                    attempts += 1;
                    self.port = free_port()?;
                    self.spawn()?;
                    deadline = Instant::now() + Duration::from_millis(START_DEADLINE_MS);
                    continue;
                }
                let mut message = format!(
                    "el servidor terminó ({}) antes de aceptar conexiones en 127.0.0.1:{}",
                    describe(status),
                    self.port
                );
                if self.starts > 1 {
                    message.push_str("; si bind falló con «address already in use», activa SO_REUSEADDR antes de bind");
                }
                return Err(Failure(message));
            }
            if TcpStream::connect_timeout(&loopback(self.port), Duration::from_millis(500)).is_ok() {
                return Ok(());
            }
            if Instant::now() >= deadline {
                return Err(Failure(format!(
                    "el servidor no aceptó conexiones en 127.0.0.1:{} en {} ms",
                    self.port, START_DEADLINE_MS
                )));
            }
            sleep(Duration::from_millis(20));
        }
    }

    fn check_alive(&mut self) -> Outcome<()> {
        if !self.running() {
            return Ok(());
        }
        if let Some(status) = self.exited() {
            self.forget();
            return Err(Failure(format!("el servidor terminó inesperadamente ({})", describe(status))));
        }
        Ok(())
    }

    fn stop(&mut self) -> Outcome<()> {
        if !self.running() {
            return Err(Failure("el servidor no está en marcha".into()));
        }
        self.check_alive()?;
        self.signal_group(SIGTERM);
        let deadline = Instant::now() + Duration::from_millis(STOP_GRACE_MS);
        while self.exited().is_none() {
            if Instant::now() >= deadline {
                self.signal_group(SIGKILL);
                if let Some(child) = self.child.as_mut() {
                    let _ = child.wait();
                }
                break;
            }
            sleep(Duration::from_millis(10));
        }
        self.forget();
        Ok(())
    }

    fn kill(&mut self) {
        if self.running() {
            self.signal_group(SIGKILL);
            if let Some(child) = self.child.as_mut() {
                let _ = child.wait();
            }
            self.forget();
        }
    }
}

// ---------------------------------------------------------------------------
// Conexiones

struct Connection {
    stream: TcpStream,
    pending: Vec<u8>,
    eof: bool,
}

fn timed_out(error: &io::Error) -> bool {
    matches!(error.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut)
}

fn write_file(directory: &PathBuf, path: &[u8], data: &[u8]) -> Outcome<()> {
    use std::os::unix::ffi::OsStrExt;
    let target = directory.join(std::ffi::OsStr::from_bytes(path));
    let error = || Failure(format!("no se pudo escribir el archivo {}", String::from_utf8_lossy(path)));
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|_| error())?;
    }
    fs::write(&target, data).map_err(|_| error())
}

fn run(actions: &[Action], server: &mut Server, out: &mut Transcript) -> Outcome<()> {
    let mut connections: HashMap<String, Connection> = HashMap::new();
    for action in actions {
        match action {
            Action::File(path, data) => write_file(&server.directory, path, data)?,
            Action::Start => {
                server.start()?;
                out.line("server start");
            }
            Action::Stop => {
                server.stop()?;
                out.line("server stop");
            }
            Action::Sleep(ms) => sleep(Duration::from_millis(*ms as u64)),
            Action::Connect(name) => {
                if connections.contains_key(name) {
                    return Err(Failure(format!("{name}: la conexión ya está abierta")));
                }
                if connections.len() >= MAX_CONNECTIONS {
                    return Err(Failure(format!("{name}: demasiadas conexiones abiertas")));
                }
                if server.port == 0 {
                    return Err(Failure("el servidor no está en marcha".into()));
                }
                let stream =
                    TcpStream::connect_timeout(&loopback(server.port), Duration::from_millis(CONNECT_TIMEOUT_MS))
                        .map_err(|_| Failure(format!("{name}: no se pudo conectar a 127.0.0.1:{}", server.port)))?;
                let _ = stream.set_nodelay(true);
                connections.insert(name.clone(), Connection { stream, pending: Vec::new(), eof: false });
                out.line(&format!("{name} connect"));
            }
            Action::Close(name) => {
                if connections.remove(name).is_none() {
                    return Err(Failure(format!("{name}: la conexión no está abierta")));
                }
                out.line(&format!("{name} close"));
            }
            Action::Send(name, data) => {
                let conn = connections
                    .get_mut(name)
                    .ok_or_else(|| Failure(format!("{name}: la conexión no está abierta")))?;
                emit(&mut out.pending, name, ">", data);
                let _ = conn.stream.set_write_timeout(Some(Duration::from_millis(WRITE_DEADLINE_MS)));
                if let Err(error) = conn.stream.write_all(data) {
                    if timed_out(&error) {
                        out.line(&format!("{name} timeout"));
                        return Err(Failure(format!(
                            "{name}: se agotó el tiempo de espera ({WRITE_DEADLINE_MS} ms) al enviar"
                        )));
                    }
                    // El servidor ya cerró: la siguiente lectura lo mostrará como eof.
                }
            }
            Action::Recv(name, count) => {
                let conn = connections
                    .get_mut(name)
                    .ok_or_else(|| Failure(format!("{name}: la conexión no está abierta")))?;
                receive(conn, name, *count, out)?;
            }
        }
    }
    connections.clear();
    server.check_alive()
}

fn receive(conn: &mut Connection, name: &str, count: Option<usize>, out: &mut Transcript) -> Outcome<()> {
    let deadline = Instant::now() + Duration::from_millis(READ_DEADLINE_MS);
    let mut chunk = vec![0u8; READ_CHUNK];
    loop {
        if let Some(count) = count {
            if conn.pending.len() >= count {
                emit(&mut out.pending, name, "<", &conn.pending[..count]);
                conn.pending.drain(..count);
                return Ok(());
            }
        }
        if conn.eof {
            emit(&mut out.pending, name, "<", &conn.pending);
            conn.pending.clear();
            out.line(&format!("{name} eof"));
            return Ok(());
        }
        let now = Instant::now();
        if now >= deadline {
            let got = conn.pending.len();
            emit(&mut out.pending, name, "<", &conn.pending);
            conn.pending.clear();
            out.line(&format!("{name} timeout"));
            return Err(Failure(match count {
                None => format!(
                    "{name}: se agotó el tiempo de espera ({READ_DEADLINE_MS} ms) esperando el cierre de la conexión (llegaron {got} bytes)"
                ),
                Some(count) => format!(
                    "{name}: se agotó el tiempo de espera ({READ_DEADLINE_MS} ms): se esperaban {count} bytes y llegaron {got}"
                ),
            }));
        }
        let _ = conn.stream.set_read_timeout(Some(deadline - now));
        match conn.stream.read(&mut chunk) {
            Ok(0) => conn.eof = true,
            Ok(n) => conn.pending.extend_from_slice(&chunk[..n]),
            Err(error) if timed_out(&error) || error.kind() == ErrorKind::Interrupted => {}
            Err(_) => conn.eof = true,
        }
    }
}

// ---------------------------------------------------------------------------

/// Copia a stderr lo que escribió el servidor, como máximo MAX_LOG bytes.
fn dump_log(path: &PathBuf) {
    let Ok(file) = fs::File::open(path) else { return };
    let size = file.metadata().map(|m| m.len()).unwrap_or(0);
    let mut data = Vec::new();
    let _ = file.take(MAX_LOG).read_to_end(&mut data);
    let mut stderr = io::stderr().lock();
    let _ = stderr.write_all(&data);
    if data.last().is_some_and(|c| *c != b'\n') {
        let _ = stderr.write_all(b"\n");
    }
    if size > MAX_LOG {
        let _ = writeln!(stderr, "[registro del servidor truncado: se omitieron {} bytes]", size - MAX_LOG);
    }
    let _ = stderr.flush();
}

fn temporary_root() -> Option<PathBuf> {
    let base = std::env::temp_dir();
    for attempt in 0..100u32 {
        let nanos = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.subsec_nanos()).unwrap_or(0);
        let name = format!("shipcode-http.{}{:08x}{attempt}", std::process::id(), nanos);
        let path = base.join(name);
        if fs::create_dir(&path).is_ok() {
            return Some(path);
        }
    }
    None
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.is_empty() {
        eprintln!("error: uso: harness <comando del servidor> [argumentos...]");
        std::process::exit(2);
    }
    let mut script = Vec::new();
    if io::stdin().read_to_end(&mut script).is_err() {
        eprintln!("error: no se pudo leer el escenario");
        std::process::exit(1);
    }
    let actions = match parse(&script) {
        Ok(actions) => actions,
        Err(Failure(message)) => {
            eprintln!("error: {message}");
            std::process::exit(1);
        }
    };
    let root = match temporary_root() {
        Some(root) if fs::create_dir(root.join("www")).is_ok() => root,
        other => {
            if let Some(root) = other {
                let _ = fs::remove_dir_all(root);
            }
            eprintln!("error: no se pudo crear el directorio temporal");
            std::process::exit(1);
        }
    };
    unsafe {
        signal(SIGINT, interrupted as usize);
        signal(SIGTERM, interrupted as usize);
        signal(SIGHUP, interrupted as usize);
    }
    let mut server = Server {
        command: args,
        directory: root.join("www"),
        log: root.join("server.log"),
        port: 0,
        child: None,
        starts: 0,
    };
    let mut out = Transcript { pending: Vec::new() };
    let mut errors = Vec::new();
    if let Err(Failure(message)) = run(&actions, &mut server, &mut out) {
        errors.push(message);
        if server.running() {
            if let Err(Failure(extra)) = server.check_alive() {
                errors.push(extra);
            }
        }
    }
    out.flush();
    server.kill();
    dump_log(&server.log);
    for message in &errors {
        eprintln!("error: {message}");
    }
    let _ = fs::remove_dir_all(&root);
    std::process::exit(if errors.is_empty() { 0 } else { 1 });
}
