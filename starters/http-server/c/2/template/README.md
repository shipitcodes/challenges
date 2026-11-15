# {{project_name}}

Starter de Shipcode para **http-server** en {{track_slug}}. Construyes un servidor HTTP/1.1 real sobre sockets TCP: lo pruebas con curl, con tu navegador y con el arnés de pruebas del proyecto.

## Qué construyes

Un programa que se arranca con `--port N --directory DIR`, escucha en `127.0.0.1:N` y responde peticiones HTTP/1.1. Cada etapa añade un comportamiento: respuestas exactas, línea de petición y cabeceras, peticiones que llegan a trozos, cuerpos con `Content-Length`, enrutado, archivos estáticos de `DIR` bajo `/files/`, una pequeña API JSON, varios clientes a la vez y conexiones keep-alive con tiempo de espera. La guía de cada etapa define los bytes exactos de cada respuesta.

## Archivos

- `main.c`: tu servidor. Es tuyo; puedes crear más archivos.
- `harness/harness.c`: el arnés de pruebas. **No lo modifiques**: las pruebas dependen de su comportamiento exacto, que es idéntico en C, Go, Python y Rust.
- `shipcode.yml`: el comando `build` (si existe) se ejecuta una vez y el comando `run` una vez por prueba, desde la raíz del proyecto.

## Requisitos

- Linux o macOS. Un compilador de C17 (`cc`: gcc o clang) en Linux o macOS. El build enlaza pthreads.
- Opcional, para probar a mano: `curl` y un navegador.

## Compilar y probar a mano

Compila tu servidor y el arnés (es el comando `build` de `shipcode.yml`):

```sh
mkdir -p .shipcode && cc -std=c17 -Wall -Wextra -O2 -pthread -o .shipcode/server main.c && cc -std=c17 -O2 -o .shipcode/harness harness/harness.c
```

Arranca tu servidor y háblale con curl desde otra terminal:

```sh
./.shipcode/server --port 8080 --directory ./public
curl -i http://127.0.0.1:8080/
```

## Cómo funcionan las pruebas

Cada prueba envía por stdin un **escenario** al arnés. El arnés crea un directorio temporal con los archivos del escenario, elige un puerto libre de 127.0.0.1 (las pruebas pueden ejecutarse en paralelo: nunca uses un puerto fijo), arranca tu servidor con `--port N --directory DIR` y espera a que acepte conexiones: para comprobarlo abre una conexión y la cierra sin enviar nada, así que tu servidor debe tolerar a ese cliente. Después ejecuta el escenario con su propio cliente TCP, imprime en stdout una transcripción, detiene tu servidor y borra el directorio temporal. La prueba compara la transcripción byte a byte.

Lo que tu servidor escriba en stdout o stderr se guarda en un archivo y, al terminar la prueba, el arnés lo copia a su propio stderr (hasta 64 KiB); nunca altera la transcripción. Si tu servidor termina antes de aceptar conexiones, no escucha en 10 s, termina inesperadamente o deja una lectura del cliente sin completar durante 5 s, el arnés escribe `error: …` en stderr y termina con código 1.

Para ejecutar un escenario localmente, guárdalo en `escenario.txt`:

```text
start
connect a
send a "GET / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
recv a eof
```

y ejecuta el comando `run` con ese archivo en stdin, después del build:

```sh
./.shipcode/harness ./.shipcode/server < escenario.txt
```

Con la etapa 1 terminada, la transcripción es:

```text
server start
a connect
a > GET / HTTP/1.1\r\n
a > Host: localhost\r\n
a > Connection: close\r\n
a > \r\n
a < HTTP/1.1 200 OK\r\n
a < Content-Type: text/plain; charset=utf-8\r\n
a < Content-Length: 14\r\n
a < Connection: close\r\n
a < \r\n
a < Hello, world!\n
a eof
```

### Lenguaje de escenarios

Una instrucción por línea. Las líneas vacías y las que empiezan con `#` se ignoran. Las cadenas van entre comillas dobles con los escapes `\r`, `\n`, `\t`, `\\`, `\"` y `\xHH`; `"ab"*3` repite una cadena y varias cadenas seguidas se concatenan.

| Instrucción         | Efecto                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------ |
| `file RUTA CADENA`  | Crea un archivo (y sus carpetas) dentro de `DIR`. Se puede usar antes o después de `start`. |
| `start`             | Arranca tu servidor y espera a que acepte conexiones. Los reinicios conservan el puerto.  |
| `stop`              | Detiene tu servidor (SIGTERM y, si sigue vivo 2 s después, SIGKILL).                       |
| `connect C`         | Abre la conexión `C` (nombres en minúsculas: `a`, `b`, `c1`…).                             |
| `send C CADENA`     | Envía esos bytes por `C`.                                                                  |
| `sleep MS`          | Hace una pausa de `MS` milisegundos.                                                       |
| `recv C N`          | Espera exactamente `N` bytes por `C` (como máximo 5 s).                                    |
| `recv C eof`        | Lee por `C` hasta que tu servidor cierre la conexión (como máximo 5 s).                    |
| `close C`           | El cliente cierra `C`.                                                                     |

### Formato de la transcripción

| Línea                          | Significado                                                       |
| ------------------------------ | ----------------------------------------------------------------- |
| `server start` / `server stop` | Tu servidor aceptó conexiones / se detuvo.                        |
| `C connect` / `C close`        | El cliente abrió / cerró `C`.                                     |
| `C > …`                        | Bytes que el cliente envió por `C`.                               |
| `C < …`                        | Bytes que el cliente recibió por `C`.                             |
| `C eof`                        | Tu servidor cerró la conexión `C`.                                |
| `C timeout`                    | Pasaron 5 s sin completar el `recv`; el escenario se interrumpe.  |

Los bytes se escriben así: cada `\n` termina una línea de la transcripción; los caracteres ASCII imprimibles se copian tal cual; `\r`, `\n`, `\t` y `\\` se escriben con su escape, y cualquier otro byte como `\xHH` en hexadecimal en minúsculas.

## Evaluar y enviar

- `shipcode test` ejecuta en la nube las pruebas de tu etapa actual y de todas las anteriores.
- `shipcode submit` registra tu resultado cuando pasan.

Al principio todas las pruebas fallan a propósito: el starter termina con `error: implementa el servidor HTTP…` y el arnés informa `error: el servidor terminó (código 1) antes de aceptar conexiones…`. Empieza por la guía de la etapa 1.

## Bibliotecas permitidas

Usa solo la biblioteca estándar de C y POSIX: sockets, `poll`, pthreads, stdio… No uses bibliotecas HTTP. Si divides tu código en varios `.c`, añádelos al comando `build` de `shipcode.yml`.

## Depuración

- Escribe tus mensajes de depuración con `fprintf(stderr, ...)`. Cuando stdout no es una terminal, `printf` guarda la salida en un búfer y la pierdes si el arnés detiene el servidor.
- Ejecuta el escenario de una prueba que falla con el comando de arriba y compara tu transcripción con la esperada línea por línea.
- Prueba a mano con `curl -i` (cabeceras de la respuesta) o `curl -v` (todo el intercambio).

---

## English

Shipcode starter for **http-server** in {{track_slug}}. You build a real HTTP/1.1 server on top of TCP sockets: you try it with curl, with your browser, and with the project's test harness.

### What you build

A program started with `--port N --directory DIR` that listens on `127.0.0.1:N` and answers HTTP/1.1 requests. Each stage adds one behavior: exact responses, the request line and headers, requests that arrive in pieces, `Content-Length` bodies, routing, static files from `DIR` under `/files/`, a small JSON API, several clients at once, and keep-alive connections with a timeout. Each stage guide defines the exact bytes of every response.

### Files

- `main.c`: your server. It is yours; you can add more files.
- `harness/harness.c`: the test harness. **Do not modify it**: the tests depend on its exact behavior, which is identical in C, Go, Python, and Rust.
- `shipcode.yml`: the `build` command (if any) runs once and the `run` command runs once per test, from the project root.

### Requirements

- Linux or macOS. A C17 compiler (`cc`: gcc or clang) on Linux or macOS. The build links pthreads.
- Optional, for manual testing: `curl` and a browser.

### Build and try it by hand

Build your server and the harness (this is the `build` command in `shipcode.yml`):

```sh
mkdir -p .shipcode && cc -std=c17 -Wall -Wextra -O2 -pthread -o .shipcode/server main.c && cc -std=c17 -O2 -o .shipcode/harness harness/harness.c
```

Start your server and talk to it with curl from another terminal:

```sh
./.shipcode/server --port 8080 --directory ./public
curl -i http://127.0.0.1:8080/
```

### How the tests work

Each test sends a **scenario** to the harness on stdin. The harness creates a temporary directory with the scenario's files, picks a free 127.0.0.1 port (tests may run in parallel: never use a fixed port), starts your server with `--port N --directory DIR`, and waits until it accepts connections: to check, it opens a connection and closes it without sending anything, so your server must tolerate that client. Then it plays the scenario with its own TCP client, prints a transcript on stdout, stops your server, and deletes the temporary directory. The test compares the transcript byte for byte.

Whatever your server writes to stdout or stderr is saved to a file and, when the test ends, the harness copies it to its own stderr (up to 64 KiB); it never changes the transcript. If your server exits before accepting connections, does not listen within 10 s, exits unexpectedly, or leaves a client read unfinished for 5 s, the harness writes `error: …` to stderr and exits with status 1.

To run a scenario locally, save it as `scenario.txt`:

```text
start
connect a
send a "GET / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
recv a eof
```

and run the `run` command with that file on stdin, after the build:

```sh
./.shipcode/harness ./.shipcode/server < scenario.txt
```

Once stage 1 is done, the transcript is:

```text
server start
a connect
a > GET / HTTP/1.1\r\n
a > Host: localhost\r\n
a > Connection: close\r\n
a > \r\n
a < HTTP/1.1 200 OK\r\n
a < Content-Type: text/plain; charset=utf-8\r\n
a < Content-Length: 14\r\n
a < Connection: close\r\n
a < \r\n
a < Hello, world!\n
a eof
```

#### Scenario language

One instruction per line. Empty lines and lines starting with `#` are ignored. Strings go in double quotes with the escapes `\r`, `\n`, `\t`, `\\`, `\"`, and `\xHH`; `"ab"*3` repeats a string, and consecutive strings are concatenated.

| Instruction         | Effect                                                                           |
| ------------------- | -------------------------------------------------------------------------------- |
| `file PATH STRING`  | Creates a file (and its folders) inside `DIR`. Works before or after `start`.    |
| `start`             | Starts your server and waits until it accepts connections. Restarts keep the port. |
| `stop`              | Stops your server (SIGTERM and, if it is still alive 2 s later, SIGKILL).        |
| `connect C`         | Opens connection `C` (lowercase names: `a`, `b`, `c1`…).                         |
| `send C STRING`     | Sends those bytes on `C`.                                                        |
| `sleep MS`          | Pauses for `MS` milliseconds.                                                    |
| `recv C N`          | Waits for exactly `N` bytes on `C` (at most 5 s).                                |
| `recv C eof`        | Reads from `C` until your server closes the connection (at most 5 s).            |
| `close C`           | The client closes `C`.                                                           |

#### Transcript format

| Line                           | Meaning                                                    |
| ------------------------------ | ---------------------------------------------------------- |
| `server start` / `server stop` | Your server accepted connections / stopped.                |
| `C connect` / `C close`        | The client opened / closed `C`.                            |
| `C > …`                        | Bytes the client sent on `C`.                              |
| `C < …`                        | Bytes the client received on `C`.                          |
| `C eof`                        | Your server closed connection `C`.                         |
| `C timeout`                    | 5 s passed without completing the `recv`; the scenario stops. |

Bytes are written like this: every `\n` ends a transcript line; printable ASCII characters are copied as they are; `\r`, `\n`, `\t`, and `\\` use their escape; and any other byte is written as `\xHH` in lowercase hexadecimal.

### Test and submit

- `shipcode test` runs, in the cloud, the tests of your current stage and of every earlier stage.
- `shipcode submit` records your result once they pass.

At first every test fails on purpose: the starter exits with `error: implementa el servidor HTTP…` and the harness reports `error: el servidor terminó (código 1) antes de aceptar conexiones…` (“the server exited with status 1 before accepting connections”). Start with the stage 1 guide.

### Allowed libraries

Use only the C standard library and POSIX: sockets, `poll`, pthreads, stdio… Do not use HTTP libraries. If you split your code into several `.c` files, add them to the `build` command in `shipcode.yml`.

### Debugging

- Write debug messages with `fprintf(stderr, ...)`. When stdout is not a terminal, `printf` buffers its output and you lose it if the harness stops the server.
- Run a failing test's scenario with the command above and compare your transcript with the expected one line by line.
- Try things by hand with `curl -i` (response headers) or `curl -v` (the whole exchange).
