## Un servidor Redis de verdad desde la primera etapa

En este proyecto construyes un servidor que habla el protocolo de Redis. Es un programa real: escucha en un puerto TCP, cualquier cliente de Redis puede conectarse (incluido el [redis-cli](https://redis.io/docs/latest/develop/tools/cli/ "Cliente de línea de comandos de Redis") oficial) y las pruebas hablan con él por sockets, igual que lo haría una aplicación. En esta primera etapa tu servidor aprende a aceptar conexiones, a cortar los bytes que llegan en comandos y a responder `PING`.

### Qué recibe tu programa

Las pruebas arrancan tu servidor como un proceso independiente, con las mismas opciones que `redis-server`:

```text
<tu servidor> --port 21234 --dir /tmp/shipcode-redis.ab12/data --dbfilename dump.rdb
```

- `--port N`: el puerto donde debes escuchar, en `127.0.0.1`. Cambia en cada ejecución, así que nunca lo fijes en el código.
- `--dir DIR` y `--dbfilename NOMBRE`: dónde vive el snapshot. Los usarás en la etapa _Snapshots y reinicio_; mientras tanto, acéptalos e ignóralos. La última etapa añade `--save "S N"`.

El starter ya lee estas opciones y después se detiene a propósito con `error: implementa el servidor…` y código de salida 1: hasta que reemplaces esa línea, todas las pruebas fallan. Tu servidor debe seguir en marcha hasta que alguien lo detenga. El arnés lo termina con `SIGKILL`, así que no necesitas un comando para apagarlo. Todo lo que imprima tu servidor (en stdout o stderr) aparece en el stderr de la prueba y nunca en la transcripción, así que puedes registrar mensajes con libertad.

Usa solo la biblioteca estándar de tu lenguaje: sockets, hilos, `selectors` y similares están permitidos; bibliotecas de Redis o de RESP, no.

### RESP en pocas palabras

[RESP](https://redis.io/docs/latest/develop/reference/protocol-spec/ "Redis Serialization Protocol: el formato de solicitudes y respuestas de Redis") es el protocolo de Redis. Cada valor empieza con un byte que indica su tipo y cada línea termina en `\r\n` (CR LF). Un cliente siempre envía un comando como un **arreglo de bulk strings**:

```text
*2\r\n$4\r\nPING\r\n$5\r\nhello\r\n
```

- `*2\r\n`: un arreglo de 2 elementos.
- `$4\r\nPING\r\n`: un bulk string de 4 bytes, `PING`, seguido de `\r\n`.
- `$5\r\nhello\r\n`: un bulk string de 5 bytes.

La longitud cuenta **bytes**, no caracteres (`é` ocupa 2 bytes en UTF-8), y es lo que indica dónde termina la cadena: un bulk string puede contener `\r\n` o cualquier otro byte. Las respuestas usan cinco tipos:

- Simple string, `+`: `+PONG\r\n`. Estados breves.
- Error, `-`: `-ERR syntax error\r\n`.
- Entero, `:`: `:3\r\n`.
- Bulk string, `$`: `$5\r\nhello\r\n`, o `$-1\r\n` para «nulo».
- Arreglo, `*`: `*2\r\n$1\r\na\r\n$1\r\nb\r\n`, o `*-1\r\n` para un arreglo nulo.

Esta etapa solo necesita `PING`:

- `PING` responde `+PONG\r\n`.
- `PING mensaje` responde el mensaje como bulk string: `PING hello` → `$5\r\nhello\r\n`.
- Los nombres de comando no distinguen mayúsculas: `ping`, `PING` y `PiNg` son el mismo comando.

### Modelo mental: TCP entrega bytes, no mensajes

TCP es un flujo de bytes. Una lectura puede devolver medio comando, tres comandos juntos o un comando cortado entre `\r` y `\n`. El protocolo, no las lecturas, marca dónde termina cada comando. Por eso cada conexión necesita su propio buffer:

1. Lee lo que haya llegado y agrégalo al buffer de esa conexión.
2. Mientras el buffer empiece con un comando completo, sácalo y respóndelo.
3. Conserva la cola incompleta para la siguiente lectura.
4. Cuando una lectura devuelve 0 bytes (fin de archivo), el cliente se fue: cierra la conexión y vuelve a aceptar, aunque haya quedado un comando a medias.

En esta etapa puedes atender una conexión a la vez: aceptas, la atiendes hasta que se cierre y aceptas la siguiente. La etapa _Muchos clientes a la vez_ la volverá concurrente.

```mermaid
---
title: Cómo llega una prueba a tu servidor
---
flowchart LR
  escenario[Escenario por stdin] --> arnes[harness/run.sh]
  arnes --> cliente[Cliente de pruebas]
  cliente -- RESP por TCP --> servidor[Tu servidor]
  servidor -- respuestas --> cliente
  cliente --> transcripcion[Transcripción en stdout]
```

### Cómo hablan las pruebas con tu servidor

Cada prueba es un **escenario**: un guion breve que el arnés (`harness/run.sh`, no lo modifiques) ejecuta contra tu servidor mediante un cliente independiente escrito en el lenguaje de tu track. El arnés:

1. elige un puerto libre entre 20000 y 29999 y arranca tu servidor con `--port`, `--dir` y `--dbfilename`, en un directorio de trabajo vacío;
2. espera a que el puerto acepte conexiones. Para comprobarlo abre una conexión y la cierra de inmediato sin enviar nada, así que tu servidor debe sobrevivir a un cliente que se va enseguida;
3. ejecuta el escenario línea por línea, espera cada respuesta prevista antes de pasar a la siguiente línea e imprime una transcripción en stdout;
4. termina el servidor y borra sus archivos temporales.

Líneas del escenario:

- `A: PING hello`: en la conexión `A` (se abre en el primer uso), envía el comando como arreglo de bulk strings y espera una respuesta.
- `send A PING`: envía un comando sin esperar su respuesta (pipelining).
- `raw A "*1\r\n$4\r\nPI"`: envía exactamente esos bytes, sin esperar. Sirve para fragmentos y entradas mal formadas.
- `read A 2`: espera 2 respuestas en `A` (1 si omites el número).
- `connect A B`: abre esas conexiones ya, sin enviar nada.
- `close A`: el cliente cierra `A`. Volver a usar `A` abre una conexión nueva.
- `sleep 1500`: espera 1500 ms.
- `restart`: termina el servidor con `SIGKILL`, como en una caída, y lo arranca otra vez con el mismo `--dir`. `restart --dbfilename otro.rdb` cambia una opción para ese arranque y los siguientes.
- `range A 95 100 TTL k`: como `A:`, pero una respuesta entera entre 95 y 100 se imprime como `(integer in 95..100)`. Se usa cuando el número exacto depende del reloj.

Las palabras se separan con espacios. `"..."` entrecomilla una palabra y acepta los escapes `\r`, `\n`, `\t`, `\\`, `\"` y `\xHH` (cualquier byte en hexadecimal). Las líneas que empiezan con `#` son comentarios.

Líneas de la transcripción:

- `A> …`: lo que envió la conexión `A`, tal como está escrito en el escenario.
- `A< …`: una respuesta completa recibida en `A`, byte por byte. El ASCII imprimible aparece tal cual; `\r`, `\n`, `\t` y `\\` se escapan, y cualquier otro byte aparece como `\xHH`.
- `A< (closed)`: el servidor cerró la conexión.
- `-- …`: una línea `connect`, `close`, `sleep` o `restart`, repetida tal cual.

Si una respuesta tarda más de 3 segundos, el cliente imprime `A< (timeout)` y termina con código 1. Si tu servidor termina por su cuenta, el arnés informa su código de salida en stderr y también termina con código 1. Todas las pruebas esperan código de salida 0 y exactamente la transcripción indicada.

Por ejemplo, la prueba `command-split-across-writes` envía un comando en tres partes:

```text
raw A "*2\r\n$4\r\nPI"
sleep 100
raw A "NG\r\n$5\r\nhel"
sleep 100
raw A "lo\r\n"
read A
```

Tu servidor debe responder solo cuando el comando esté completo:

```text
A> "*2\r\n$4\r\nPI"
-- sleep 100
A> "NG\r\n$5\r\nhel"
-- sleep 100
A> "lo\r\n"
A< $5\r\nhello\r\n
```

Y `pipelined-commands` envía tres comandos en una sola escritura; debes responder los tres, en orden:

```text
A> "*1\r\n$4\r\nPING\r\n*2\r\n$4\r\nPING\r\n$3\r\nabc\r\n*1\r\n$4\r\nping\r\n"
A< +PONG\r\n
A< $3\r\nabc\r\n
A< +PONG\r\n
```

### Cómo implementarlo

- Abre un socket que escuche en `127.0.0.1` y el puerto indicado, y acepta conexiones en un ciclo ([escuchar y aceptar](ref:listen "Abre un puerto TCP y espera clientes")). Activar la opción `SO_REUSEADDR`, como hace Redis, te permite reiniciar rápido en el mismo puerto; Go y Rust la activan por ti.
- Lee en un buffer de bytes ([leer de un socket](ref:read-bytes "Devuelve los bytes disponibles hasta un máximo; 0 bytes significa que el cliente cerró")). No conviertas a texto antes de parsear y no leas «líneas»: un bulk string puede contener `\r\n`.
- Escribe una función que mire el inicio del buffer y conteste una de tres cosas: _aquí hay un comando completo y ocupó N bytes_, _todavía faltan bytes_ o _esto no es RESP válido_. Fragmento de la idea, en pseudocódigo:

```text
fin_linea = buscar "\r\n" en el buffer desde la posición
si no aparece: devolver INCOMPLETO
cantidad = entero entre "*" y fin_linea
por cada uno de los elementos:
    esperar "$", leer la línea de longitud y exigir longitud + 2 bytes más
    si todavía no llegan: devolver INCOMPLETO
```

- Construye cada respuesta como bytes y escríbela en la misma conexión, en el mismo orden que los comandos.
- Busca el comando por su nombre en mayúsculas (o minúsculas) antes de compararlo.

### Prueba local

Desde la raíz del proyecto, ejecuta la línea `build` de tu `shipcode.yml` (Go y Rust; Python no compila) y reproduce un escenario:

```sh
sh harness/run.sh <<'EOF'
A: PING
A: PING hello
EOF
```

Deberías ver `A> PING`, `A< +PONG\r\n`, `A> PING hello` y `A< $5\r\nhello\r\n`. Para copiar cualquier prueba, pega su stdin entre las líneas `EOF`. También puedes probarlo a mano: arranca tu servidor con `--port 6380` y, en otra terminal, ejecuta `redis-cli -p 6380 PING`. En modo interactivo `redis-cli` envía primero `COMMAND DOCS`; ahí basta con un error de «comando desconocido». Cuando los escenarios pasen, ejecuta `shipcode test` y `shipcode submit` para registrar tu avance. Cada ejecución posterior vuelve a correr también estas pruebas.

### Depuración

- `A< (timeout)` en `command-split-across-writes` o `split-between-cr-and-lf`: esperas que cada comando llegue en una sola lectura, o tiras la cola incompleta del buffer.
- Solo llega la primera respuesta de `pipelined-commands`: procesas un comando por lectura en lugar de vaciar el buffer.
- `sequential-connections` o `disconnect-mid-command` se quedan esperando en `B` o `C`: después de que un cliente se va dejas de aceptar, o nunca detectaste el fin de archivo (una lectura que devuelve 0 bytes).
- `the server exited before accepting connections`: tu servidor falló al arrancar; el error que imprimió aparece justo arriba. Revisa también que la conexión de comprobación del arnés, que se cierra sin enviar nada, no lo tumbe.
- Longitudes incorrectas en `bulk-payloads-are-binary-safe`: cuentas caracteres en lugar de bytes, o cortas el contenido en el primer `\r\n`.

### Criterios de aceptación

- `ping-replies-pong`: `PING` responde `+PONG\r\n`.
- `command-names-ignore-case`: `ping` y `PiNg` también responden `+PONG\r\n`.
- `ping-message-returns-bulk`: `PING hello` y `PING "hello world"` devuelven el mensaje como bulk string.
- `bulk-payloads-are-binary-safe`: mensajes vacíos, con `\r\n`, en UTF-8 y de 120 bytes conservan cada byte y la longitud exacta.
- `several-commands-per-connection`: una conexión envía cuatro comandos, uno tras otro, y recibe cuatro respuestas.
- `pipelined-commands`: tres comandos en una sola escritura reciben tres respuestas en orden.
- `command-split-across-writes`: un comando que llega en tres partes recibe una sola respuesta al completarse.
- `split-between-cr-and-lf`: las partes que separan `\r` de `\n` se unen correctamente.
- `pipeline-ending-mid-command`: un comando completo se responde mientras el siguiente sigue incompleto.
- `sequential-connections`: tres conexiones, abiertas una tras otra, se atienden todas.
- `disconnect-mid-command`: un cliente que se va a mitad de un comando no detiene el servidor.
