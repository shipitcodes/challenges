# {{project_name}}

Starter de Shipcode para construir un **cliente BitTorrent** con {{track_slug}}.

## Qué construyes

`bt`, un cliente de línea de comandos que decodifica bencode, lee archivos
`.torrent`, consulta un tracker HTTP, habla el protocolo de pares por TCP y
descarga un archivo verificado pieza por pieza desde varios pares a la vez.
Cada etapa añade un comando o amplía uno; los anteriores deben seguir
funcionando, porque cada `shipcode test` vuelve a ejecutar las etapas que ya
completaste.

| Comando                                  | Etapas                                                     |
| ---------------------------------------- | ---------------------------------------------------------- |
| `bt decode` (lee stdin)                  | bencode-scalars, bencode-containers                        |
| `bt info ARCHIVO.torrent`                | torrent-metadata                                           |
| `bt peers ARCHIVO.torrent`               | tracker-request, compact-peers                             |
| `bt handshake ARCHIVO.torrent IP:PUERTO` | peer-handshake                                             |
| `bt piece ARCHIVO.torrent IP:PUERTO ÍNDICE SALIDA` | message-framing, bitfield-state, piece-download  |
| `bt download ARCHIVO.torrent SALIDA`     | file-assembly, piece-scheduler, retries-and-integrity      |

Las guías de cada etapa definen el formato exacto de entrada, salida y errores.
Regla común: la salida útil va a stdout; ante cualquier error, escribe en
stderr un mensaje que empiece con `error:`, no escribas nada en stdout y
termina con código 1.

## Archivos

- `src/Main.java`: tu cliente. Puedes añadir más archivos `.java` dentro de `src/`; la compilación los incluye todos.
- `harness/`: arnés de pruebas (`run.sh`, `swarm.sh` y `harness/Swarm.java`). **No lo
  modifiques**: las pruebas dependen de su comportamiento exacto.
- `shipcode.yml`: comandos `build` y `run` que usa Shipcode.

## Requisitos

- JDK 21 o posterior (`java` y `javac`).
- Linux o macOS con `sh` POSIX y las utilidades básicas (`mkfifo`, `mktemp`,
  `cat`, `dd`).
- No necesitas internet: las pruebas solo usan la red local `127.0.0.1`.

## Compilar y ejecutar

Shipcode ejecuta una vez `build` y después `run` para cada prueba:

```sh
rm -rf .shipcode/classes .shipcode/harness && javac -d .shipcode/classes $(find src -name '*.java') && javac -d .shipcode/harness harness/Swarm.java
sh harness/run.sh < escenario.sh
```

También puedes llamar a tu cliente directamente:

```sh
printf 'i42e' | java -cp .shipcode/classes Main decode
```

## Probar un escenario localmente

Cada prueba envía al arnés un escenario: un script POSIX `sh`. El arnés lo
ejecuta con `sh -e` en un directorio temporal vacío, con tu cliente en el
`PATH` como `bt` y el enjambre de prueba como `swarm`, y con `LC_ALL=C`,
`TZ=UTC` y un `HOME` temporal. La prueba compara la salida estándar completa
del escenario, su código de salida y, a veces, un fragmento de stderr. Copia
el ejemplo de la guía de tu etapa en un archivo y ejecútalo:

```sh
rm -rf .shipcode/classes .shipcode/harness && javac -d .shipcode/classes $(find src -name '*.java') && javac -d .shipcode/harness harness/Swarm.java
cat > /tmp/escenario.sh <<'EOF'
printf 'i42e' | bt decode
printf 'i03e' | bt decode || echo "exit=$?"
EOF
sh harness/run.sh < /tmp/escenario.sh
```

Con el decodificador terminado, imprime `42` y `exit=1` (y el mensaje de
error en stderr). Para revisar tu salida byte a byte, redirígela a un archivo.

## El enjambre de prueba

A partir de la etapa tracker-request, los escenarios levantan un tracker HTTP
y pares TCP **falsos** en `127.0.0.1` con `swarm`. Siguen un guion de bytes:
no saben BitTorrent, solo comparan lo que reciben con lo que el guion espera y
envían lo que el guion indica. Así tu cliente habla por la red de verdad, sin
internet y de forma reproducible.

```text
swarm start GUION          arranca las escuchas y espera a que estén listas
swarm port NOMBRE          imprime el puerto efímero de una escucha
swarm stop                 detiene el enjambre e imprime su informe
swarm cmp ESPERADO OBTENIDO   compara dos archivos (identical, missing, ...)
```

Formato del guion (una instrucción por línea; `#` inicia un comentario):

```text
http NOMBRE                tracker HTTP: cada petición recibe el siguiente reply
  reply ESTADO BYTES...    estado HTTP y cuerpo de la respuesta
tcp NOMBRE                 par TCP: las instrucciones forman el guion de su conexión
  expect BYTES...          lee exactamente esos bytes y los compara
  send BYTES...            envía bytes
  send-file RUTA DESPLAZAMIENTO LONGITUD   envía un fragmento de un archivo
  sleep MS                 pausa MS milisegundos
  quiet MS                 espera MS milisegundos y falla si el cliente envía algo
  mark EVENTO / wait EVENTO   sincroniza los guiones de pares distintos
  close                    cierra la conexión
  next                     empieza el guion de la siguiente conexión
closed NOMBRE              reserva un puerto y lo cierra: conectarse falla
```

`BYTES` combina hexadecimal (`0000000d 06`), texto ASCII entre comillas
(`"BitTorrent protocol"`) y `{port:NOMBRE}`, que se convierte en los 2 bytes
big-endian del puerto de esa escucha. Al terminar su guion, un par sigue
conectado hasta que tu cliente cierre.

`swarm stop` imprime una línea por escucha, en el orden del guion. El tracker
muestra cada petición con sus parámetros decodificados, ordenados por nombre
y escritos de forma canónica (`%XX` en mayúsculas salvo `A-Z a-z 0-9 - . _ ~`).
Cada par muestra `script complete` o el primer problema, por ejemplo:

```text
http tracker: GET /announce
  compact=1
  ...
tcp a: script complete
tcp b: line 12: expected 0000000d 06 00000001 00000000 00004000, received 0000000d 06 00000000 00000000 00004000
tcp c: no connection
```

## Bibliotecas permitidas

Usa solo la biblioteca estándar de tu lenguaje: sockets, cliente HTTP, SHA-1
e hilos están permitidos (`java.security.MessageDigest`, `java.net.Socket`, `java.net.http.HttpClient`, `java.nio.ByteBuffer`, `java.util.concurrent`). No uses bibliotecas de bencode ni de
BitTorrent: son justo lo que construyes.

## Primer resultado esperado

El starter compila y arranca, pero todos los comandos fallan a propósito con
`error: implementa el comando ...` y código 1, así que las pruebas de la
primera etapa fallan hasta que implementes `bt decode`.

## Enviar

- `shipcode test`: ejecuta en la nube las pruebas de tu etapa actual y de las
  anteriores.
- `shipcode submit`: registra la etapa cuando sus pruebas pasan.

---

# {{project_name}} (English)

Shipcode starter for building a **BitTorrent client** with {{track_slug}}.

## What you build

`bt`, a command-line client that decodes bencode, reads `.torrent` files,
queries an HTTP tracker, speaks the peer wire protocol over TCP and downloads a
file verified piece by piece from several peers at once. Each stage adds or
extends a command; the earlier ones must keep working, because every
`shipcode test` runs the stages you already completed again.

| Command                                  | Stages                                                     |
| ---------------------------------------- | ---------------------------------------------------------- |
| `bt decode` (reads stdin)                | bencode-scalars, bencode-containers                        |
| `bt info FILE.torrent`                   | torrent-metadata                                           |
| `bt peers FILE.torrent`                  | tracker-request, compact-peers                             |
| `bt handshake FILE.torrent IP:PORT`      | peer-handshake                                             |
| `bt piece FILE.torrent IP:PORT INDEX OUT` | message-framing, bitfield-state, piece-download           |
| `bt download FILE.torrent OUT`           | file-assembly, piece-scheduler, retries-and-integrity      |

The stage guides define the exact input, output and error formats. Common
rule: useful output goes to stdout; on any error, write a message starting
with `error:` to stderr, write nothing to stdout and exit with status 1.

## Files

- `src/Main.java`: your client. You can add more `.java` files under `src/`; the build compiles all of them.
- `harness/`: the test harness (`run.sh`, `swarm.sh` and `harness/Swarm.java`). **Do not
  modify it**: the tests depend on its exact behavior.
- `shipcode.yml`: the `build` and `run` commands Shipcode uses.

## Requirements

- JDK 21 or later (`java` and `javac`).
- Linux or macOS with a POSIX `sh` and the basic utilities (`mkfifo`,
  `mktemp`, `cat`, `dd`).
- No internet needed: the tests only use the local network `127.0.0.1`.

## Build and run

Shipcode runs `build` once and then `run` for each test:

```sh
rm -rf .shipcode/classes .shipcode/harness && javac -d .shipcode/classes $(find src -name '*.java') && javac -d .shipcode/harness harness/Swarm.java
sh harness/run.sh < scenario.sh
```

You can also call your client directly:

```sh
printf 'i42e' | java -cp .shipcode/classes Main decode
```

## Run one scenario locally

Each test sends the harness a scenario: a POSIX `sh` script. The harness runs
it with `sh -e` in an empty temporary directory, with your client on the
`PATH` as `bt` and the test swarm as `swarm`, and with `LC_ALL=C`, `TZ=UTC` and
a temporary `HOME`. The test compares the scenario's complete standard output,
its exit status and sometimes a fragment of stderr. Copy the example from your
stage guide into a file and run it:

```sh
rm -rf .shipcode/classes .shipcode/harness && javac -d .shipcode/classes $(find src -name '*.java') && javac -d .shipcode/harness harness/Swarm.java
cat > /tmp/scenario.sh <<'EOF'
printf 'i42e' | bt decode
printf 'i03e' | bt decode || echo "exit=$?"
EOF
sh harness/run.sh < /tmp/scenario.sh
```

With the decoder finished, it prints `42` and `exit=1` (plus the error message
on stderr). To check your output byte by byte, redirect it to a file.

## The test swarm

From the tracker-request stage on, scenarios start a **fake** HTTP tracker and
fake TCP peers on `127.0.0.1` with `swarm`. They follow a byte script: they do
not know BitTorrent, they only compare what they receive with what the script
expects and send what the script says. Your client really talks over the
network, without internet and reproducibly.

```text
swarm start SCRIPT         starts the listeners and waits until they are ready
swarm port NAME            prints the ephemeral port of a listener
swarm stop                 stops the swarm and prints its report
swarm cmp EXPECTED ACTUAL  compares two files (identical, missing, ...)
```

Script format (one instruction per line; `#` starts a comment):

```text
http NAME                  HTTP tracker: each request gets the next reply
  reply STATUS BYTES...    HTTP status and response body
tcp NAME                   TCP peer: the instructions are the script of its connection
  expect BYTES...          reads exactly those bytes and compares them
  send BYTES...            sends bytes
  send-file PATH OFFSET LENGTH   sends a slice of a file
  sleep MS                 pauses for MS milliseconds
  quiet MS                 waits MS milliseconds and fails if the client sends anything
  mark EVENT / wait EVENT  synchronizes the scripts of different peers
  close                    closes the connection
  next                     starts the script of the next connection
closed NAME                reserves a port and closes it: connecting fails
```

`BYTES` mixes hexadecimal (`0000000d 06`), quoted ASCII text
(`"BitTorrent protocol"`) and `{port:NAME}`, which becomes the 2 big-endian
bytes of that listener's port. After its script ends, a peer stays connected
until your client closes.

`swarm stop` prints one line per listener, in script order. The tracker shows
each request with its parameters decoded, sorted by name and written
canonically (uppercase `%XX` except `A-Z a-z 0-9 - . _ ~`). Each peer shows
`script complete` or the first problem, for example:

```text
http tracker: GET /announce
  compact=1
  ...
tcp a: script complete
tcp b: line 12: expected 0000000d 06 00000001 00000000 00004000, received 0000000d 06 00000000 00000000 00004000
tcp c: no connection
```

## Allowed libraries

Use only your language's standard library: sockets, the HTTP client, SHA-1
and threads are allowed (`java.security.MessageDigest`, `java.net.Socket`, `java.net.http.HttpClient`, `java.nio.ByteBuffer`, `java.util.concurrent`). Do not use bencode or BitTorrent libraries:
they are exactly what you are building.

## Expected first result

The starter builds and starts, but every command fails on purpose with
`error: implementa el comando ...` and status 1, so the first stage's tests
fail until you implement `bt decode`.

## Submitting

- `shipcode test`: runs the tests of your current stage and the earlier ones
  in the cloud.
- `shipcode submit`: records the stage once its tests pass.
