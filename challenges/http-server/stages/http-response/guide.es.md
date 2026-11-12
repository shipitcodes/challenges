## Tu primera respuesta

En este proyecto construyes un servidor HTTP/1.1 de verdad: un programa que escucha en un puerto TCP, lee los bytes que manda un cliente y contesta con bytes que curl o tu navegador entienden. Nada de frameworks ni de la biblioteca HTTP de tu lenguaje: solo sockets.

En esta primera etapa el servidor todavía no mira qué le piden. Responde siempre lo mismo, pero lo hace con los bytes exactos de una respuesta HTTP y sobrevive a varios clientes seguidos.

### El punto de partida

El starter ya trae tres piezas:

- tu programa (`main.py`, `main.go`, `src/main.rs` o `main.c`), que de momento solo lee las opciones `--port N` y `--directory DIR` y termina con `error: implementa el servidor HTTP…`;
- el arnés de pruebas en `harness/`, que no debes modificar;
- `shipcode.yml`, con el comando `build` (si tu lenguaje compila) y el comando `run` que ejecuta cada prueba.

Las pruebas no escriben en la entrada estándar de tu servidor ni leen su salida. Cada prueba le pasa al arnés un **escenario**; el arnés arranca tu servidor con `--port N --directory DIR` en un puerto libre, se conecta como cliente, envía bytes y anota lo que recibe. El README del starter documenta todos los comandos del escenario y el formato de la transcripción. Como el starter todavía no escucha, al principio **todas las pruebas fallan a propósito** con un mensaje como este en stderr:

```text
error: implementa el servidor HTTP: escucha en 127.0.0.1:41234
error: el servidor terminó (código 1) antes de aceptar conexiones en 127.0.0.1:41234
```

`--directory` todavía no se usa: es la carpeta que servirás en la etapa de archivos estáticos. Acéptala desde ahora porque el arnés siempre la pasa.

### Modelo mental: un socket que escucha y muchos que conversan

Un servidor TCP usa dos tipos de socket. El **socket de escucha** se crea una vez: lo asocias a una dirección con [bind](ref:bind "Asocia el socket a una dirección IP y un puerto locales"), lo pones a esperar con [listen](ref:listen "Marca el socket como pasivo: el sistema acepta conexiones y las encola") y le pides cada conexión nueva con [accept](ref:accept "Saca de la cola la siguiente conexión y devuelve un socket nuevo para hablar con ese cliente"). Cada `accept` devuelve un **socket de conexión** distinto: con él lees la petición, escribes la respuesta y lo cierras. El socket de escucha sigue abierto y vuelves a llamar a `accept`.

```mermaid
---
title: Ciclo de vida del servidor en la etapa 1
---
flowchart TD
  create["socket"] --> reuse["SO_REUSEADDR"]
  reuse --> bind["bind 127.0.0.1:N"]
  bind --> listen["listen"]
  listen --> accept["accept"]
  accept --> read["leer hasta la línea en blanco o el cierre"]
  read -->|"llegó una petición"| write["escribir la respuesta"]
  read -->|"el cliente cerró sin enviar"| close["cerrar la conexión"]
  write --> close
  close --> accept
```

Mientras atiendes a un cliente, el sistema operativo ya acepta y encola a los siguientes (la cola que configura `listen`). Por eso un servidor que atiende de uno en uno funciona en esta etapa: el segundo cliente espera en la cola hasta que vuelves a `accept`.

### Qué es una petición, por ahora

[HTTP/1.1](https://www.rfc-editor.org/rfc/rfc9112 "RFC 9112: la sintaxis de los mensajes HTTP/1.1") es texto con líneas terminadas en CRLF (`\r\n`). Una petición sin cuerpo termina con una línea vacía, es decir, con los cuatro bytes `\r\n\r\n`:

```text
GET / HTTP/1.1\r\n
Host: localhost\r\n
Connection: close\r\n
\r\n
```

En esta etapa no necesitas entender esas líneas: lee del socket hasta encontrar `\r\n\r\n` o hasta que el cliente cierre. Las pruebas de esta etapa envían cada petición en una sola escritura, así que una lectura suele bastar, pero TCP no lo garantiza; en la etapa «Peticiones a trozos» llegarán fragmentadas y tu bucle de lectura tendrá que juntarlas.

### El contrato de esta etapa

1. Escucha en `127.0.0.1` y en el puerto de `--port`. Nunca uses un puerto fijo: las pruebas se ejecutan en paralelo.
2. Activa `SO_REUSEADDR` en el socket de escucha **antes** de `bind`. Al cerrar una conexión, el sistema la conserva un rato en estado TIME_WAIT; sin esta opción, reiniciar el servidor en el mismo puerto falla con «address already in use». En Go (`net.Listen`) y Rust (`TcpListener::bind`) la biblioteca estándar ya la activa; en Python y C debes hacerlo tú con [setsockopt](ref:reuseaddr "Cambia una opción del socket; SO_REUSEADDR permite volver a usar un puerto con conexiones en TIME_WAIT").
3. Atiende conexiones en un ciclo infinito. Por cada una, lee hasta `\r\n\r\n` o hasta que la lectura devuelva 0 bytes (el cliente cerró).
4. Si el cliente cerró sin enviar una petición, cierra la conexión sin responder y sigue con la siguiente. El arnés hace exactamente eso al principio: abre una conexión para comprobar que ya escuchas y la cierra sin enviar nada.
5. Si llegó una petición, cualquiera, responde exactamente estos bytes y cierra la conexión:

```text
HTTP/1.1 200 OK\r\n
Content-Type: text/plain; charset=utf-8\r\n
Content-Length: 14\r\n
Connection: close\r\n
\r\n
Hello, world!\n
```

La primera línea es la **línea de estado**: versión, código y frase. Después vienen las cabeceras, cada una con su CRLF, una línea vacía y el **cuerpo**: `Hello, world!` seguido de un salto de línea, 14 bytes. `Content-Length` dice cuántos bytes de cuerpo siguen; `Connection: close` avisa que cerrarás la conexión después de la respuesta. El proyecto no envía `Date` ni `Server`: así las transcripciones son deterministas (en un servidor de producción, el [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110#section-6.6.1 "Semántica de HTTP: un servidor con reloj debe enviar Date") pide `Date`).

Por ahora todas las peticiones reciben esta respuesta, sin importar el método o la ruta. Las pruebas solo usan `GET /`, que seguirá devolviendo exactamente esto hasta el final del proyecto.

### Así se ve una prueba

Escenario (`recv a eof` lee hasta que tu servidor cierra la conexión):

```text
start
connect a
send a "GET / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
recv a eof
```

Transcripción esperada:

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

Las líneas `a >` son lo que envió el cliente y las `a <`, lo que recibió; cada `\n` real termina una línea de la transcripción. `a eof` significa que tu servidor cerró la conexión. La prueba de reinicio usa `stop` y `start`: el arnés detiene tu servidor con SIGTERM y lo vuelve a arrancar **en el mismo puerto**.

### Pistas de implementación

- Crea el socket de escucha una sola vez, fuera del ciclo. Dentro del ciclo solo van `accept`, la lectura, la escritura y el cierre de esa conexión.
- Guarda lo leído en un búfer de bytes y busca `\r\n\r\n` en el búfer completo, no solo en el último fragmento.
- Una lectura que devuelve 0 bytes significa que el cliente cerró su lado. No es un error: cierra y vuelve a `accept`.
- Escribe la respuesta completa. Una sola llamada de escritura puede enviar menos bytes de los pedidos; usa la variante que envía todo (`sendall`, `write_all`) o repite hasta terminar. En Go, `conn.Write` ya escribe todo o devuelve un error.
- Un error al atender a un cliente (por ejemplo, que cierre a mitad de tu escritura) no debe terminar el servidor: ciérrale la conexión y sigue.
- En C, el starter ignora `SIGPIPE`; así, escribir en un socket ya cerrado devuelve `EPIPE` en vez de matar el proceso.

### Cómo probar localmente

Arranca tu servidor y háblale con curl:

```sh
curl -i http://127.0.0.1:8080/
```

Para repetir una prueba exacta, guarda su escenario en un archivo y ejecuta el comando `run` de `shipcode.yml` con ese archivo en stdin (el README tiene el comando para tu lenguaje). Luego usa `shipcode test`; cuando pase, `shipcode submit`.

### Si algo falla

- **`el servidor terminó (código 1) antes de aceptar conexiones`**: tu programa salió antes de escuchar. Revisa stderr: ahí aparece lo que imprimió tu servidor.
- **`el servidor no aceptó conexiones … en 10000 ms`**: escuchas en otra dirección o puerto. Usa `127.0.0.1` y el valor de `--port`.
- **`a timeout` sin respuesta**: tu servidor sigue esperando bytes. ¿Buscas `\r\n\r\n` en todo lo leído? ¿Respondes cuando lo encuentras?
- **`a timeout` después de la respuesta**: no cerraste la conexión, así que el cliente no ve `eof`.
- **Falla la segunda conexión o la que llega después de un cliente silencioso**: tu servidor terminó o se bloqueó tras el primer cliente; atiende en un ciclo y trata la lectura de 0 bytes.
- **La prueba de reinicio dice «activa SO_REUSEADDR»**: activa la opción antes de `bind`.
- **Diferencias de un byte**: `\n` en vez de `\r\n`, una cabecera de más o un `Content-Length` que no coincide con el cuerpo.

### Criterios de aceptación

- `GET /` recibe exactamente la respuesta de arriba y luego tu servidor cierra la conexión.
- Tres clientes consecutivos reciben la misma respuesta sin reiniciar el servidor.
- Un cliente que se conecta y cierra sin enviar nada no impide atender al siguiente.
- Un segundo cliente conectado de antemano espera su turno y recibe su respuesta.
- Después de `stop` y `start`, el servidor vuelve a escuchar en el mismo puerto (SO_REUSEADDR).
