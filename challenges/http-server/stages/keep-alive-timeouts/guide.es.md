## Keep-alive y tiempos de espera

Tu servidor ya atiende a muchos clientes a la vez, pero cierra la conexión después de cada respuesta. Abrir una conexión TCP nueva por cada archivo de una página cuesta tiempo; por eso en HTTP/1.1 las conexiones son [persistentes](https://www.rfc-editor.org/rfc/rfc9112#section-9.3 "RFC 9112, sección 9.3: conexiones persistentes y cuándo cerrarlas") por omisión. En esta etapa atiendes varias peticiones por conexión, incluidas las que llegan encadenadas en un mismo envío, y cierras las conexiones que se quedan calladas.

### Modelo mental: una conexión, un ciclo de peticiones

Ahora la función de cada conexión es un ciclo: leer una petición completa (cabeceras y cuerpo), responder y, si la conexión sigue abierta, volver a leer **desde lo que sobró en el búfer**. Los bytes que llegan después del cuerpo de una petición son el principio de la siguiente; un cliente puede enviar dos peticiones en un solo envío ([pipelining](https://www.rfc-editor.org/rfc/rfc9112#section-9.3.2 "RFC 9112: el servidor responde las peticiones encadenadas en el mismo orden en que llegaron")) y espera las dos respuestas en orden.

```mermaid
---
title: Ciclo de vida de una conexión persistente
---
stateDiagram-v2
  [*] --> Esperando
  Esperando --> Leyendo: llega un byte
  Leyendo --> Leyendo: llegan más bytes (cada pausa menor de 1 s)
  Leyendo --> Respondiendo: petición completa
  Respondiendo --> Esperando: la conexión sigue abierta
  Respondiendo --> [*]: cerrar después de responder
  Esperando --> [*]: 1 s sin bytes o el cliente cerró
  Leyendo --> [*]: 1 s sin bytes o el cliente cerró
```

### Cuándo cerrar

Después de cada respuesta, cierra la conexión si se cumple **cualquiera** de estas condiciones; si no, sigue esperando la siguiente petición:

1. La cabecera `Connection` de la petición contiene el token `close`. `Connection` es una lista separada por comas, sin distinguir mayúsculas: `Connection: Keep-Alive, CLOSE` contiene `close`. Si hay varias cabeceras `Connection`, cuentan todas.
2. La petición es HTTP/1.0 y su `Connection` **no** contiene `keep-alive`. HTTP/1.0 cierra por omisión y solo mantiene la conexión si el cliente lo pide.
3. La respuesta es un error de encuadre o de protocolo: **400, 413, 431, 501 o 505**. Después de esos errores ya no puedes confiar en dónde empieza la siguiente petición.

La cabecera `Connection` de la respuesta lo anuncia:

| Situación                                | Cabecera en la respuesta |
| ---------------------------------------- | ------------------------ |
| Vas a cerrar después de responder        | `Connection: close`      |
| Sigues abierta y la petición es HTTP/1.0 | `Connection: keep-alive` |
| Sigues abierta y la petición es HTTP/1.1 | ninguna                  |

Así, una respuesta persistente a HTTP/1.1 termina sus cabeceras justo después de `Content-Length`:

```text
HTTP/1.1 200 OK\r\n
Content-Type: text/plain; charset=utf-8\r\n
Content-Length: 5\r\n
\r\n
first
```

Las pruebas de las etapas anteriores siguen pasando: siempre enviaban `Connection: close` o usaban HTTP/1.0, así que tu servidor sigue cerrando en esos casos con la misma cabecera.

Los errores que no son de encuadre (403, 404, 405, 415) **no** cierran la conexión. Pero si la petición rechazada traía cuerpo, tienes que leerlo y descartarlo antes de la siguiente: tu lectura del cuerpo ya ocurre antes de enrutar, así que basta con no saltártela.

### El tiempo de espera

Una conexión persistente inactiva ocupa recursos para siempre si nadie la cierra. Aplica un **tiempo de espera de 1 segundo**: cada vez que esperas bytes de un cliente, ya sea la siguiente petición o el resto de una que llegó a medias, y pasa 1 s sin que llegue ningún byte, cierra la conexión **sin enviar respuesta**. El reloj se reinicia con cada lectura que trae datos: un cliente que envía su petición en trozos con pausas de 300 ms nunca llega al límite, aunque tarde más de 1 s en total.

En las pruebas: una pausa de 300 ms entre peticiones no cierra la conexión, el cierre por inactividad llega bastante antes de los 5 s del cliente, y una petición enviada 2 s después de la última respuesta encuentra la conexión ya cerrada.

### Ejemplo

Dos peticiones encadenadas en un solo envío; `recv a 82` espera exactamente los 82 bytes de la primera respuesta:

```text
start
connect a
send a "GET /echo/one HTTP/1.1\r\nHost: localhost\r\n\r\nGET /echo/two HTTP/1.1\r\nHost: localhost\r\n\r\n"
recv a 82
recv a 82
send a "GET /echo/three HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
recv a eof
```

```text
server start
a connect
a > GET /echo/one HTTP/1.1\r\n
a > Host: localhost\r\n
a > \r\n
a > GET /echo/two HTTP/1.1\r\n
a > Host: localhost\r\n
a > \r\n
a < HTTP/1.1 200 OK\r\n
a < Content-Type: text/plain; charset=utf-8\r\n
a < Content-Length: 3\r\n
a < \r\n
a < one
a < HTTP/1.1 200 OK\r\n
a < Content-Type: text/plain; charset=utf-8\r\n
a < Content-Length: 3\r\n
a < \r\n
a < two
a > GET /echo/three HTTP/1.1\r\n
a > Host: localhost\r\n
a > Connection: close\r\n
a > \r\n
a < HTTP/1.1 200 OK\r\n
a < Content-Type: text/plain; charset=utf-8\r\n
a < Content-Length: 5\r\n
a < Connection: close\r\n
a < \r\n
a < three
a eof
```

### Pistas de implementación

- Conserva el búfer de la conexión entre peticiones. Después de cortar las cabeceras y el cuerpo, lo que queda es el principio de la siguiente petición; vuelve a buscar `\r\n\r\n` en ese resto **antes** de leer más del socket.
- Para el tiempo de espera, usa un plazo de lectura del socket (`settimeout`, `SetReadDeadline`, `set_read_timeout`, `SO_RCVTIMEO` o `poll` con tiempo límite) de 1 s en cada lectura. Que venza el plazo significa «cerrar en silencio».
- Decide si cierras a partir de la petición **y** del código de la respuesta, en una sola función; úsala tanto para escribir la cabecera `Connection` como para salir del ciclo.
- El límite de 8192 bytes de cabeceras se aplica a cada petición, no a la conexión entera.
- Gracias a la etapa anterior, una conexión inactiva solo bloquea su propio hilo; los demás clientes siguen atendidos.

### Cómo probar localmente

curl reutiliza la conexión si le pasas varias URL en la misma orden:

```sh
curl -v http://127.0.0.1:8080/echo/uno http://127.0.0.1:8080/echo/dos
```

En la salida de `-v`, busca «Re-using existing connection». Tu navegador también mantiene conexiones abiertas: abre `http://127.0.0.1:8080/files/` y observa los mensajes de tu servidor en stderr.

### Si algo falla

- **`a timeout` en la segunda petición**: cierras o dejas de leer después de la primera respuesta, o vuelves a leer del socket ignorando lo que ya estaba en el búfer.
- **La primera respuesta trae `Connection: close`**: aplicas todavía la regla de las etapas anteriores; en HTTP/1.1 sin `close` la conexión sigue abierta.
- **La segunda respuesta encadenada es un 400**: el cuerpo de la primera petición, o su `\r\n\r\n`, se mezcló con la siguiente.
- **`a timeout` en «conexión inactiva»**: no hay tiempo de espera, o es mayor de lo que espera el cliente.
- **La pausa de 300 ms o la petición en trozos cierra la conexión**: tu tiempo de espera es demasiado corto, o mide el tiempo total en vez del silencio entre lecturas.
- **La petición enviada 2 s después recibe respuesta**: el tiempo de espera es mayor de 1 s o no se aplica entre peticiones.
- **Un 404 o un 405 cierran la conexión**: solo 400, 413, 431, 501 y 505 cierran por sí mismos.

### Criterios de aceptación

- En HTTP/1.1 la conexión sigue abierta: dos peticiones y luego `Connection: close`.
- `Connection` es una lista sin distinguir mayúsculas: `keep-alive` mantiene y `Keep-Alive, CLOSE` cierra.
- Dos peticiones en un mismo envío reciben dos respuestas en orden.
- Un `POST` con cuerpo y un `GET` en el mismo envío: el cuerpo termina donde dice `Content-Length`.
- HTTP/1.0 con `Connection: keep-alive` recibe `Connection: keep-alive`; sin ella, se cierra.
- Después de un 404 la conexión sigue sirviendo peticiones.
- El cuerpo de una petición rechazada con 405 se descarta y la siguiente funciona.
- Un 400 cierra la conexión aunque el cliente pidiera keep-alive.
- Cierra una conexión keep-alive inactiva tras el tiempo de espera (1 s).
- Una pausa de 300 ms no cierra la conexión.
- Una petición enviada 2 s después ya no recibe respuesta.
- Una petición a medias que se queda en silencio se cierra sin respuesta.
- Una petición que llega en 5 trozos con pausas de 300 ms (1,2 s en total) se atiende.
- Una conexión keep-alive inactiva no impide atender a otro cliente.
