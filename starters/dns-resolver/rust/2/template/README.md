# {{project_name}}

Starter de Shipcode para construir **{{challenge_slug}}** con {{track_slug}}. _English below._

## Qué construyes

Un resolvedor DNS iterativo: arma consultas byte a byte, las manda por UDP,
decodifica las respuestas (incluida la compresión de nombres) y recorre la
jerarquía desde los servidores raíz, con CNAME, varios tipos de registro y una
caché que respeta el TTL.

Tu programa lee una **sesión** por stdin: una línea por comando
(`header`, `query`, `route`, `ask`, `decode`, `root`, `resolve`, `now`). Cada
etapa explica sus comandos y el formato exacto de la salida. Las líneas vacías
y las que empiezan con `#` se ignoran. Ante un error, imprime
`error: <motivo>` en stderr y termina con código 1, conservando lo que ya
imprimiste en stdout.

## Archivos

- `src/main.rs`: tu código. Puedes agregar módulos en `src/` (`mod nombre;`).
- `harness/main.rs`: el arnés de pruebas. **No lo modifiques.**
- `shipcode.yml`: comandos `build` y `run` que usa Shipcode.

## Requisitos

Rust 1.88 o posterior (`rustc`; no se usa Cargo). Solo la biblioteca estándar,
sin crates: no uses bibliotecas DNS ni el resolvedor del sistema
(`ToSocketAddrs` con nombres). Puedes usar `std::net::UdpSocket`,
`std::net::Ipv4Addr` e `std::net::Ipv6Addr` (por ejemplo, para imprimir
direcciones IPv6).

## Compilar y probar localmente

```sh
mkdir -p .shipcode
rustc --edition 2021 -o .shipcode/app src/main.rs
rustc --edition 2021 -o .shipcode/harness harness/main.rs
printf 'header id=4660 rd qdcount=1\n' | ./.shipcode/harness ./.shipcode/app
```

Cada prueba envía un escenario por stdin al arnés. Para repetir una prueba,
copia su entrada a un archivo y ejecútala igual que Shipcode:

```sh
./.shipcode/harness ./.shipcode/app < escenario.txt
DNS_HARNESS_TRACE=1 ./.shipcode/harness ./.shipcode/app < escenario.txt
```

Con `DNS_HARNESS_TRACE=1` el arnés muestra en stderr cada datagrama que
reciben los servidores falsos.

Al principio todas las pruebas fallan a propósito: el starter responde
`error: implementa el comando header (etapa 1)` y sale con código 1.

Cuando termines la etapa 6 puedes probar contra Internet real, sin el arnés:

```sh
printf 'root 198.41.0.4\nresolve example.com A\n' | ./.shipcode/app
```

## El arnés

`harness/main.rs` levanta servidores DNS falsos en `127.0.0.1`, cada uno en un
puerto UDP libre, y responde con paquetes guardados en el escenario. Antes de
la sesión, tu programa recibe una línea `route IP 127.0.0.1:PUERTO` por cada
servidor: cuando quieras hablar con `IP`, manda el datagrama a ese puerto. El
arnés no sabe DNS: compara los bytes de tu consulta (a partir del tercero) y
copia tu ID en la respuesta. La documentación completa está al inicio de
`harness/main.rs`.

## Entregar

```sh
shipcode test
shipcode submit
```

`shipcode test` vuelve a ejecutar también las pruebas de las etapas que ya
completaste.

---

## English

Shipcode starter to build **{{challenge_slug}}** with {{track_slug}}.

### What you build

An iterative DNS resolver: it builds queries byte by byte, sends them over UDP,
decodes the responses (including name compression), and walks the hierarchy
from the root servers, with CNAMEs, several record types, and a cache that
honours TTLs.

Your program reads a **session** on stdin: one command per line (`header`,
`query`, `route`, `ask`, `decode`, `root`, `resolve`, `now`). Each stage
explains its commands and the exact output format. Blank lines and lines that
start with `#` are ignored. On an error, print `error: <reason>` to stderr and
exit with status 1, keeping whatever you already printed to stdout.

### Files

- `src/main.rs`: your code. You may add modules in `src/` (`mod name;`).
- `harness/main.rs`: the test harness. **Do not modify it.**
- `shipcode.yml`: the `build` and `run` commands Shipcode uses.

### Requirements

Rust 1.88 or later (`rustc`; Cargo is not used). Standard library only, no
crates: do not use DNS libraries or the system resolver (`ToSocketAddrs` with
host names). You may use `std::net::UdpSocket`, `std::net::Ipv4Addr`, and
`std::net::Ipv6Addr` (for example, to print IPv6 addresses).

### Build and test locally

```sh
mkdir -p .shipcode
rustc --edition 2021 -o .shipcode/app src/main.rs
rustc --edition 2021 -o .shipcode/harness harness/main.rs
printf 'header id=4660 rd qdcount=1\n' | ./.shipcode/harness ./.shipcode/app
```

Each test sends a scenario to the harness on stdin. To repeat a test, copy its
input to a file and run it the way Shipcode does:

```sh
./.shipcode/harness ./.shipcode/app < scenario.txt
DNS_HARNESS_TRACE=1 ./.shipcode/harness ./.shipcode/app < scenario.txt
```

With `DNS_HARNESS_TRACE=1` the harness prints every datagram the fake servers
receive to stderr.

At first every test fails on purpose: the starter answers
`error: implementa el comando header (etapa 1)` and exits with status 1.

Once you finish stage 6 you can try the real Internet, without the harness:

```sh
printf 'root 198.41.0.4\nresolve example.com A\n' | ./.shipcode/app
```

### The harness

`harness/main.rs` starts fake DNS servers on `127.0.0.1`, each on a free UDP
port, and answers with packets stored in the scenario. Before the session, your
program receives one `route IP 127.0.0.1:PORT` line per server: whenever you
want to talk to `IP`, send the datagram to that port. The harness knows no DNS:
it compares the bytes of your query (from the third byte on) and copies your ID
into the reply. The full documentation is at the top of `harness/main.rs`.

### Submit

```sh
shipcode test
shipcode submit
```

`shipcode test` also re-runs the tests of the stages you already completed.
