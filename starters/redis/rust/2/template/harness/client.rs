// Cliente de pruebas de Shipcode para el proyecto redis. No lo modifiques:
// las pruebas dependen de él. Es infraestructura de pruebas, no parte de tu
// solución.
//
// Uso: client <directorio-de-trabajo> <registro-de-puertos> <comando del servidor...>
//
// Lee un escenario por stdin, arranca tu servidor con
// --port <libre> --dir <trabajo>/data --dbfilename dump.rdb, abre las
// conexiones que pide el escenario y escribe en stdout la transcripción de lo
// que cada conexión envió (NOMBRE>) y recibió (NOMBRE<). El formato del
// escenario y de la transcripción está en el README y en la guía de la etapa 1.
// Los tres tracks (Go, Rust, Python) traen un cliente equivalente.

use std::collections::hash_map::RandomState;
use std::collections::HashMap;
use std::hash::{BuildHasher, Hasher};
use std::ffi::{OsStr, OsString};
use std::fs;
use std::io::{self, Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::os::unix::ffi::{OsStrExt, OsStringExt};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::thread;
use std::time::{Duration, Instant, SystemTime};

const REPLY_TIMEOUT_MS: u64 = 3000;
const STARTUP_TIMEOUT: Duration = Duration::from_secs(10);
const MAX_LINE: usize = 64 * 1024;
const INCOMPLETE: i64 = -1;
const INVALID: i64 = -2;
const FIRST_PORT: u16 = 20000;
const PORT_COUNT: u64 = 10000;
const STALE_LOCK: Duration = Duration::from_secs(120);

/// Termina con un mensaje en stderr y el código indicado.
struct Failure {
    code: i32,
    message: String,
}

type Outcome<T> = Result<T, Failure>;

fn fail<T>(code: i32, message: String) -> Outcome<T> {
    Err(Failure { code, message })
}

// ------------------------------------------------------------------ escenario

#[derive(Default)]
struct Step {
    kind: String,
    names: Vec<String>,
    words: Vec<Vec<u8>>,
    text: Vec<u8>,
    count: usize,
    low: i64,
    high: i64,
    millis: u64,
}

fn is_space(b: u8) -> bool {
    b == b' ' || b == b'\t'
}

fn trim(line: &[u8]) -> &[u8] {
    let mut start = 0;
    let mut end = line.len();
    while start < end && is_space(line[start]) {
        start += 1;
    }
    while end > start && is_space(line[end - 1]) {
        end -= 1;
    }
    &line[start..end]
}

/// Separa palabras simples y "entre comillas" con escapes \\ \" \r \n \t \xHH.
/// Devuelve también dónde empieza cada palabra.
fn split_words(line_no: usize, text: &[u8]) -> Outcome<(Vec<Vec<u8>>, Vec<usize>)> {
    let mut words = Vec::new();
    let mut starts = Vec::new();
    let mut i = 0;
    loop {
        while i < text.len() && is_space(text[i]) {
            i += 1;
        }
        if i >= text.len() {
            return Ok((words, starts));
        }
        starts.push(i);
        if text[i] != b'"' {
            let mut j = i;
            while j < text.len() && !is_space(text[j]) {
                j += 1;
            }
            words.push(text[i..j].to_vec());
            i = j;
            continue;
        }
        let mut word = Vec::new();
        let mut j = i + 1;
        let mut closed = false;
        while j < text.len() {
            let c = text[j];
            if c == b'"' {
                closed = true;
                j += 1;
                break;
            }
            if c != b'\\' {
                word.push(c);
                j += 1;
                continue;
            }
            if j + 1 >= text.len() {
                break;
            }
            match text[j + 1] {
                b'\\' => word.push(b'\\'),
                b'"' => word.push(b'"'),
                b'r' => word.push(b'\r'),
                b'n' => word.push(b'\n'),
                b't' => word.push(b'\t'),
                b'x' => {
                    if j + 3 >= text.len() {
                        return fail(2, format!("error: escenario, línea {line_no}: escape \\x incompleto / incomplete \\x escape"));
                    }
                    let digits = std::str::from_utf8(&text[j + 2..j + 4]).unwrap_or("");
                    match u8::from_str_radix(digits, 16) {
                        Ok(value) if digits.bytes().all(|d| d.is_ascii_hexdigit()) => word.push(value),
                        _ => return fail(2, format!("error: escenario, línea {line_no}: escape \\x inválido / invalid \\x escape")),
                    }
                    j += 2;
                }
                other => {
                    return fail(2, format!("error: escenario, línea {line_no}: escape desconocido \\{} / unknown escape", other as char));
                }
            }
            j += 2;
        }
        if !closed {
            return fail(2, format!("error: escenario, línea {line_no}: falta cerrar las comillas / unterminated quote"));
        }
        if j < text.len() && !is_space(text[j]) {
            return fail(2, format!("error: escenario, línea {line_no}: falta un espacio después de las comillas / missing space after quote"));
        }
        words.push(word);
        i = j;
    }
}

fn valid_name(name: &[u8]) -> bool {
    !name.is_empty() && name.len() <= 16 && name.iter().all(|c| c.is_ascii_alphanumeric())
}

fn parse_number(line_no: usize, word: &[u8], low: i64, high: i64) -> Outcome<i64> {
    let text = String::from_utf8_lossy(word);
    match text.parse::<i64>() {
        Ok(value) if value >= low && value <= high => Ok(value),
        _ => fail(2, format!("error: escenario, línea {line_no}: número inválido {text:?} / invalid number")),
    }
}

fn parse_scenario(input: &[u8]) -> Outcome<Vec<Step>> {
    let mut steps = Vec::new();
    for (index, raw) in input.split(|&b| b == b'\n').enumerate() {
        let line_no = index + 1;
        let raw = raw.strip_suffix(b"\r").unwrap_or(raw);
        let line = trim(raw);
        if line.is_empty() || line[0] == b'#' {
            continue;
        }
        let (words, starts) = split_words(line_no, line)?;
        let rest = |at: usize| line[starts[at]..].to_vec();
        let first = &words[0];
        let mut step = Step { count: 1, ..Default::default() };
        if first.last() == Some(&b':') && line[0] != b'"' {
            let name = &first[..first.len() - 1];
            if !valid_name(name) {
                return fail(2, format!("error: escenario, línea {line_no}: nombre de conexión inválido / invalid connection name"));
            }
            if words.len() < 2 {
                return fail(2, format!("error: escenario, línea {line_no}: falta el comando / missing command"));
            }
            step.kind = "command".into();
            step.names = vec![String::from_utf8_lossy(name).into_owned()];
            step.words = words[1..].to_vec();
            step.text = rest(1);
            steps.push(step);
            continue;
        }
        let keyword = String::from_utf8_lossy(first).into_owned();
        let need_name = |at: usize| -> Outcome<String> {
            if words.len() <= at || !valid_name(&words[at]) {
                return fail(2, format!("error: escenario, línea {line_no}: {keyword} necesita un nombre de conexión / needs a connection name"));
            }
            Ok(String::from_utf8_lossy(&words[at]).into_owned())
        };
        step.kind = keyword.clone();
        match keyword.as_str() {
            "send" => {
                step.names = vec![need_name(1)?];
                if words.len() < 3 {
                    return fail(2, format!("error: escenario, línea {line_no}: falta el comando / missing command"));
                }
                step.words = words[2..].to_vec();
                step.text = rest(2);
            }
            "raw" => {
                step.names = vec![need_name(1)?];
                if words.len() != 3 || line[starts[2]] != b'"' {
                    return fail(2, format!("error: escenario, línea {line_no}: raw necesita una sola cadena entre comillas / needs one quoted string"));
                }
                step.words = words[2..].to_vec();
                step.text = rest(2);
            }
            "read" => {
                step.names = vec![need_name(1)?];
                if words.len() > 3 {
                    return fail(2, format!("error: escenario, línea {line_no}: read NOMBRE [N]"));
                }
                if words.len() == 3 {
                    step.count = parse_number(line_no, &words[2], 1, 1000)? as usize;
                }
            }
            "range" => {
                step.names = vec![need_name(1)?];
                if words.len() < 5 {
                    return fail(2, format!("error: escenario, línea {line_no}: range NOMBRE MIN MAX COMANDO..."));
                }
                step.low = parse_number(line_no, &words[2], -(1 << 62), 1 << 62)?;
                step.high = parse_number(line_no, &words[3], step.low, 1 << 62)?;
                step.words = words[4..].to_vec();
                step.text = rest(4);
            }
            "connect" | "close" => {
                step.text = line.to_vec();
                if words.len() < 2 {
                    return fail(2, format!("error: escenario, línea {line_no}: {keyword} necesita al menos un nombre / needs a name"));
                }
                for at in 1..words.len() {
                    step.names.push(need_name(at)?);
                }
            }
            "sleep" => {
                if words.len() != 2 {
                    return fail(2, format!("error: escenario, línea {line_no}: sleep MILISEGUNDOS"));
                }
                step.text = line.to_vec();
                step.millis = parse_number(line_no, &words[1], 0, 60000)? as u64;
            }
            "restart" => {
                step.text = line.to_vec();
                if (words.len() - 1) % 2 != 0 {
                    return fail(2, format!("error: escenario, línea {line_no}: restart [--opción valor]..."));
                }
                for at in (1..words.len()).step_by(2) {
                    if !words[at].starts_with(b"--") || words[at] == b"--port" {
                        return fail(2, format!("error: escenario, línea {line_no}: opción de restart inválida / invalid restart option"));
                    }
                }
                step.words = words[1..].to_vec();
            }
            _ => {
                return fail(2, format!("error: escenario, línea {line_no}: instrucción desconocida {keyword:?} / unknown instruction"));
            }
        }
        steps.push(step);
    }
    Ok(steps)
}

// ---------------------------------------------------------------------- RESP

fn encode_command(words: &[Vec<u8>]) -> Vec<u8> {
    let mut out = format!("*{}\r\n", words.len()).into_bytes();
    for word in words {
        out.extend_from_slice(format!("${}\r\n", word.len()).as_bytes());
        out.extend_from_slice(word);
        out.extend_from_slice(b"\r\n");
    }
    out
}

fn parse_length(line: &[u8]) -> Option<i64> {
    if line.is_empty() || line.len() > 20 {
        return None;
    }
    let digits = line.strip_prefix(b"-").unwrap_or(line);
    if digits.is_empty() || !digits.iter().all(|c| c.is_ascii_digit()) {
        return None;
    }
    let value: i64 = std::str::from_utf8(line).ok()?.parse().ok()?;
    if value >= -1 {
        Some(value)
    } else {
        None
    }
}

fn find_crlf(buf: &[u8], from: usize) -> Option<usize> {
    buf[from..].windows(2).position(|w| w == b"\r\n").map(|p| p + from)
}

/// Devuelve dónde termina la respuesta que empieza en pos, o INCOMPLETE/INVALID.
/// Solo delimita respuestas; no las interpreta.
fn reply_end(buf: &[u8], pos: usize) -> i64 {
    if pos >= buf.len() {
        return INCOMPLETE;
    }
    let line_end = match find_crlf(buf, pos) {
        Some(at) => at,
        None => return if buf.len() - pos > MAX_LINE { INVALID } else { INCOMPLETE },
    };
    let line = &buf[pos + 1..line_end];
    let mut next = line_end + 2;
    match buf[pos] {
        b'+' | b'-' | b':' => next as i64,
        b'$' => {
            let size = match parse_length(line) {
                Some(size) => size,
                None => return INVALID,
            };
            if size == -1 {
                return next as i64;
            }
            if ((buf.len() - next) as i64) < size + 2 {
                return INCOMPLETE;
            }
            let end = next + size as usize;
            if &buf[end..end + 2] != b"\r\n" {
                return INVALID;
            }
            (end + 2) as i64
        }
        b'*' => {
            let count = match parse_length(line) {
                Some(count) => count,
                None => return INVALID,
            };
            for _ in 0..count.max(0) {
                let end = reply_end(buf, next);
                if end < 0 {
                    return end;
                }
                next = end as usize;
            }
            next as i64
        }
        _ => INVALID,
    }
}

/// Muestra bytes exactos: ASCII imprimible tal cual, \\ \r \n \t y \xHH.
fn escape(data: &[u8]) -> String {
    let mut out = String::new();
    for &b in data {
        match b {
            b'\\' => out.push_str("\\\\"),
            b'\r' => out.push_str("\\r"),
            b'\n' => out.push_str("\\n"),
            b'\t' => out.push_str("\\t"),
            0x20..=0x7e => out.push(b as char),
            _ => out.push_str(&format!("\\x{b:02x}")),
        }
    }
    out
}

/// Reconoce una respuesta :N\r\n y devuelve N.
fn integer_reply(reply: &[u8]) -> Option<i64> {
    if reply.len() < 4 || reply[0] != b':' {
        return None;
    }
    let text = &reply[1..reply.len() - 2];
    let digits = text.strip_prefix(b"-").unwrap_or(text);
    if digits.is_empty() || !digits.iter().all(|c| c.is_ascii_digit()) {
        return None;
    }
    std::str::from_utf8(text).ok()?.parse().ok()
}

// ------------------------------------------------------------------ servidor

struct Server {
    command: Vec<OsString>,
    work: PathBuf,
    ports: PathBuf,
    lock: Option<PathBuf>,
    options: Vec<(OsString, OsString)>,
    child: Option<Child>,
    status: String,
    port: u16,
    starts: u32,
}

impl Server {
    fn address(&self) -> SocketAddr {
        SocketAddr::from(([127, 0, 0, 1], self.port))
    }

    /// Indica si el servidor terminó por su cuenta y guarda su estado.
    fn exited(&mut self) -> bool {
        let Some(child) = self.child.as_mut() else { return false };
        match child.try_wait() {
            Ok(Some(status)) => {
                self.status = match status.code() {
                    Some(code) => format!("código {code} / exit code {code}"),
                    None => "terminado por una señal / killed by a signal".into(),
                };
                true
            }
            Ok(None) => false,
            Err(error) => {
                self.status = error.to_string();
                true
            }
        }
    }

    /// Reserva un puerto libre de 127.0.0.1 entre 20000 y 29999, fuera del
    /// rango efímero. Un archivo por puerto en el registro evita que dos
    /// pruebas en paralelo usen el mismo puerto.
    fn claim_port(&mut self) -> Outcome<()> {
        if let Err(error) = fs::create_dir_all(&self.ports) {
            return fail(1, format!("error: harness: {error}"));
        }
        let random = RandomState::new();
        for attempt in 0..500u64 {
            let mut hasher = random.build_hasher();
            hasher.write_u64(attempt);
            hasher.write_u32(std::process::id());
            let port = FIRST_PORT + (hasher.finish() % PORT_COUNT) as u16;
            let lock = self.ports.join(port.to_string());
            match fs::OpenOptions::new().write(true).create_new(true).open(&lock) {
                Ok(mut file) => {
                    let _ = writeln!(file, "{}", std::process::id());
                }
                Err(_) => {
                    let stale = fs::metadata(&lock)
                        .and_then(|meta| meta.modified())
                        .map(|time| SystemTime::now().duration_since(time).unwrap_or_default() > STALE_LOCK)
                        .unwrap_or(false);
                    if stale {
                        let _ = fs::remove_file(&lock);
                    }
                    continue;
                }
            }
            if TcpListener::bind(("127.0.0.1", port)).is_err() {
                let _ = fs::remove_file(&lock);
                continue;
            }
            self.port = port;
            let mut record = lock.clone().into_os_string().into_vec();
            record.push(b'\n');
            let _ = fs::write(self.work.join("server.lock"), record);
            self.lock = Some(lock);
            return Ok(());
        }
        fail(1, "error: harness: no hay un puerto libre en 127.0.0.1 / no free port".into())
    }

    fn release_port(&mut self) {
        if let Some(lock) = self.lock.take() {
            let _ = fs::remove_file(lock);
            let _ = fs::remove_file(self.work.join("server.lock"));
        }
    }

    fn start(&mut self) -> Outcome<()> {
        self.starts += 1;
        self.claim_port()?;
        let cwd = self.work.join(format!("run-{}", self.starts));
        if let Err(error) = fs::create_dir_all(&cwd) {
            return fail(1, format!("error: harness: {error}"));
        }
        let mut command = Command::new(&self.command[0]);
        command.args(&self.command[1..]);
        command.arg("--port").arg(self.port.to_string());
        for (name, value) in &self.options {
            command.arg(name).arg(value);
        }
        command.current_dir(&cwd).stdin(Stdio::null()).stdout(Stdio::from(io::stderr())).stderr(Stdio::inherit());
        let child = match command.spawn() {
            Ok(child) => child,
            Err(error) => return fail(1, format!("error: harness: no se pudo ejecutar el servidor / could not run the server: {error}")),
        };
        let _ = fs::write(self.work.join("server.pid"), format!("{}\n", child.id()));
        self.child = Some(child);
        let deadline = Instant::now() + STARTUP_TIMEOUT;
        loop {
            if self.exited() {
                return fail(1, format!("error: harness: el servidor terminó antes de aceptar conexiones ({}) / the server exited before accepting connections", self.status));
            }
            if TcpStream::connect_timeout(&self.address(), Duration::from_millis(200)).is_ok() {
                return Ok(());
            }
            if Instant::now() > deadline {
                return fail(1, format!("error: harness: el servidor no aceptó conexiones en 127.0.0.1:{} en 10 s / the server did not accept connections", self.port));
            }
            thread::sleep(Duration::from_millis(20));
        }
    }

    fn stop(&mut self) {
        if let Some(mut child) = self.child.take() {
            let _ = child.kill();
            let _ = child.wait();
            let _ = fs::remove_file(self.work.join("server.pid"));
        }
        self.release_port();
    }

    fn set_option(&mut self, name: OsString, value: OsString) {
        for option in self.options.iter_mut() {
            if option.0 == name {
                option.1 = value;
                return;
            }
        }
        self.options.push((name, value));
    }
}

// ---------------------------------------------------------------- conexiones

struct Connection {
    stream: TcpStream,
    buffer: Vec<u8>,
}

struct Client {
    server: Server,
    conns: HashMap<String, Connection>,
}

fn print(text: &[u8]) {
    let mut out = io::stdout().lock();
    let _ = out.write_all(text);
    let _ = out.flush();
}

impl Client {
    fn unexpected_exit(&mut self) -> Outcome<()> {
        if self.server.exited() {
            return fail(1, format!("error: harness: el servidor terminó inesperadamente ({}) / the server exited unexpectedly", self.server.status));
        }
        Ok(())
    }

    fn open(&mut self, name: &str) -> Outcome<&mut Connection> {
        if !self.conns.contains_key(name) {
            self.unexpected_exit()?;
            let stream = match TcpStream::connect_timeout(&self.server.address(), Duration::from_secs(2)) {
                Ok(stream) => stream,
                Err(error) => return fail(1, format!("error: harness: {name} no pudo conectarse al servidor / could not connect: {error}")),
            };
            self.conns.insert(name.to_string(), Connection { stream, buffer: Vec::new() });
        }
        Ok(self.conns.get_mut(name).unwrap())
    }

    fn drop_connection(&mut self, name: &str) {
        self.conns.remove(name);
    }

    fn send(&mut self, name: &str, data: &[u8]) -> Outcome<bool> {
        let connection = self.open(name)?;
        let _ = connection.stream.set_write_timeout(Some(Duration::from_millis(REPLY_TIMEOUT_MS)));
        if connection.stream.write_all(data).is_err() {
            print(format!("{name}< (closed)\n").as_bytes());
            self.drop_connection(name);
            return Ok(false);
        }
        Ok(true)
    }

    /// Lee una respuesta completa. Devuelve None si la conexión se cerró.
    fn receive(&mut self, name: &str) -> Outcome<Option<Vec<u8>>> {
        let deadline = Instant::now() + Duration::from_millis(REPLY_TIMEOUT_MS);
        let mut chunk = vec![0u8; 64 * 1024];
        let connection = self.open(name)?;
        loop {
            let end = reply_end(&connection.buffer, 0);
            if end >= 0 {
                let rest = connection.buffer.split_off(end as usize);
                let reply = std::mem::replace(&mut connection.buffer, rest);
                return Ok(Some(reply));
            }
            if end == INVALID {
                print(format!("{name}< {} (invalid reply)\n", escape(&connection.buffer)).as_bytes());
                return fail(1, format!("error: harness: {name} recibió bytes que no son una respuesta RESP / received bytes that are not a RESP reply"));
            }
            let now = Instant::now();
            let mut timed_out = now >= deadline;
            let mut closed = false;
            if !timed_out {
                let _ = connection.stream.set_read_timeout(Some(deadline - now));
                match connection.stream.read(&mut chunk) {
                    Ok(0) => closed = true,
                    Ok(n) => {
                        connection.buffer.extend_from_slice(&chunk[..n]);
                        continue;
                    }
                    Err(error) if error.kind() == io::ErrorKind::WouldBlock || error.kind() == io::ErrorKind::TimedOut => timed_out = true,
                    Err(error) if error.kind() == io::ErrorKind::Interrupted => continue,
                    Err(_) => closed = true,
                }
            }
            if timed_out {
                if connection.buffer.is_empty() {
                    print(format!("{name}< (timeout)\n").as_bytes());
                } else {
                    print(format!("{name}< {} (timeout)\n", escape(&connection.buffer)).as_bytes());
                }
                return fail(1, format!("error: harness: {name} no recibió una respuesta completa en {REPLY_TIMEOUT_MS} ms / no complete reply within {REPLY_TIMEOUT_MS} ms"));
            }
            if closed {
                if connection.buffer.is_empty() {
                    print(format!("{name}< (closed)\n").as_bytes());
                } else {
                    print(format!("{name}< {} (closed)\n", escape(&connection.buffer)).as_bytes());
                }
                self.drop_connection(name);
                return Ok(None);
            }
        }
    }

    fn run(&mut self, step: &Step) -> Outcome<()> {
        match step.kind.as_str() {
            "command" | "send" | "raw" | "range" => {
                let name = &step.names[0];
                let mut line = format!("{name}> ").into_bytes();
                line.extend_from_slice(&step.text);
                line.push(b'\n');
                print(&line);
                let data = if step.kind == "raw" { step.words[0].clone() } else { encode_command(&step.words) };
                if !self.send(name, &data)? || step.kind == "send" || step.kind == "raw" {
                    return Ok(());
                }
                let Some(reply) = self.receive(name)? else { return Ok(()) };
                if step.kind == "range" {
                    if let Some(value) = integer_reply(&reply) {
                        if value >= step.low && value <= step.high {
                            print(format!("{name}< (integer in {}..{})\n", step.low, step.high).as_bytes());
                            return Ok(());
                        }
                    }
                }
                print(format!("{name}< {}\n", escape(&reply)).as_bytes());
            }
            "read" => {
                for _ in 0..step.count {
                    let Some(reply) = self.receive(&step.names[0])? else { return Ok(()) };
                    print(format!("{}< {}\n", step.names[0], escape(&reply)).as_bytes());
                }
            }
            kind => {
                let mut line = b"-- ".to_vec();
                line.extend_from_slice(&step.text);
                line.push(b'\n');
                print(&line);
                match kind {
                    "connect" => {
                        for name in &step.names {
                            self.open(name)?;
                        }
                    }
                    "close" => {
                        for name in &step.names {
                            self.drop_connection(name);
                        }
                    }
                    "sleep" => thread::sleep(Duration::from_millis(step.millis)),
                    _ => {
                        self.conns.clear();
                        self.unexpected_exit()?;
                        self.server.stop();
                        for pair in step.words.chunks(2) {
                            let name = OsStr::from_bytes(&pair[0]).to_os_string();
                            let value = OsStr::from_bytes(&pair[1]).to_os_string();
                            self.server.set_option(name, value);
                        }
                        self.server.start()?;
                    }
                }
            }
        }
        Ok(())
    }
}

fn run(client: &mut Client, input: &[u8]) -> Outcome<()> {
    let steps = parse_scenario(input)?;
    if let Err(error) = fs::create_dir_all(client.server.work.join("data")) {
        return fail(1, format!("error: harness: {error}"));
    }
    client.server.start()?;
    for step in &steps {
        client.run(step)?;
    }
    client.conns.clear();
    // Margen para detectar un servidor que termina al cerrarse los clientes.
    thread::sleep(Duration::from_millis(50));
    client.unexpected_exit()?;
    client.server.stop();
    Ok(())
}

fn main() {
    let args: Vec<OsString> = std::env::args_os().collect();
    if args.len() < 4 {
        eprintln!("error: uso / usage: client <directorio-de-trabajo> <registro-de-puertos> <comando del servidor...>");
        std::process::exit(2);
    }
    let mut input = Vec::new();
    if let Err(error) = io::stdin().read_to_end(&mut input) {
        eprintln!("error: harness: no se pudo leer el escenario / could not read the scenario: {error}");
        std::process::exit(2);
    }
    let work = PathBuf::from(&args[1]);
    let data = work.join("data");
    let server = Server {
        command: args[3..].to_vec(),
        work,
        ports: PathBuf::from(&args[2]),
        lock: None,
        options: vec![
            ("--dir".into(), data.into_os_string()),
            ("--dbfilename".into(), "dump.rdb".into()),
        ],
        child: None,
        status: String::new(),
        port: 0,
        starts: 0,
    };
    let mut client = Client { server, conns: HashMap::new() };
    let result = run(&mut client, &input);
    client.conns.clear();
    client.server.stop();
    if let Err(failure) = result {
        eprintln!("{}", failure.message);
        std::process::exit(failure.code);
    }
}
