## Enrutado por método

Tu servidor ya encuadra peticiones con cabeceras y cuerpo, y tiene cuatro rutas: `/`, `/echo/…`, `/headers` y `POST /echo`. Hasta ahora ignorabas el método. En esta etapa conviertes esas rutas en una tabla con métodos permitidos, distingues «no existe» de «existe pero no con ese método», respondes a `HEAD` y separas la ruta de la query y de la codificación `%XX`.

### Modelo mental: buscar la ruta, luego el método

El target se divide en el primer `?`: lo de antes es la **ruta** (path) y lo de después, la **query**, que este servidor ignora. Con la ruta, recorres la tabla en orden:

| Ruta             | Coincide con           | Métodos     |
| ---------------- | ---------------------- | ----------- |
| `/`              | exactamente `/`        | `GET, HEAD` |
| `/echo`          | exactamente `/echo`    | `POST`      |
| `/echo/` + texto | prefijo `/echo/`       | `GET, HEAD` |
| `/headers`       | exactamente `/headers` | `GET, HEAD` |

(Las etapas siguientes añadirán `/files/…`, `/api/notes` y `/api/notes/…` a esta tabla.)

- Si ninguna ruta coincide: **404 Not Found**, sea cual sea el método. Un `BREW /coffee` recibe 404.
- Si una ruta coincide pero el método no está en su lista: **[405 Method Not Allowed](https://www.rfc-editor.org/rfc/rfc9110#section-15.5.6 "RFC 9110: el 405 debe incluir Allow con los métodos que la ruta sí admite")** con la cabecera `Allow`, que lista los métodos de esa ruta exactamente como en la tabla (por ejemplo `Allow: GET, HEAD`).
- Las rutas exactas no aceptan barra final: `/headers/` es 404.

La respuesta 405 lleva `Allow` después de `Content-Length` y antes de `Connection`:

```text
HTTP/1.1 405 Method Not Allowed\r\n
Content-Type: text/plain; charset=utf-8\r\n
Content-Length: 19\r\n
Allow: GET, HEAD\r\n
Connection: close\r\n
\r\n
Method Not Allowed\n
```

### HEAD

[HEAD](https://www.rfc-editor.org/rfc/rfc9110#section-9.3.2 "RFC 9110: HEAD es igual que GET pero el servidor no envía el cuerpo") pide «lo mismo que GET, sin el cuerpo». Calcula la respuesta como si fuera `GET` y envía la línea de estado y las cabeceras, incluido el `Content-Length` del cuerpo que **no** envías. La regla vale para cualquier respuesta a `HEAD`, también para los errores: `HEAD /missing` recibe las cabeceras del 404 con `Content-Length: 10` y nada más. La única excepción es una línea de petición inválida: ahí no sabes cuál es el método y el 400 lleva su cuerpo.

### Decodificar `%XX`

En una URL, un byte que no puede ir tal cual se escribe como `%` seguido de dos dígitos hexadecimales ([percent-encoding](https://www.rfc-editor.org/rfc/rfc3986#section-2.1 "RFC 3986: un % y dos dígitos hexadecimales representan un byte")). El texto de `/echo/…` ahora se decodifica:

- `%20` es un espacio, `%21` es `!`, `%2F` (o `%2f`) es `/`. Mayúsculas y minúsculas valen igual en los dígitos.
- Se decodifica a **bytes**: `caf%C3%A9` son los bytes `c a f 0xC3 0xA9`, que en UTF-8 forman `café`. No los conviertas a otra codificación.
- `+` se queda como `+`: la conversión de `+` en espacio solo existe en formularios, no en rutas.
- Un `%` que no va seguido de dos dígitos hexadecimales (`%zz`, o `%4` al final) es **400 Bad Request**.

Las rutas se comparan antes de decodificar, con los bytes tal como llegaron. La decodificación es trabajo del manejador de cada ruta.

### Ejemplo

```text
start
connect a
send a "HEAD / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
recv a eof
```

```text
server start
a connect
a > HEAD / HTTP/1.1\r\n
a > Host: localhost\r\n
a > Connection: close\r\n
a > \r\n
a < HTTP/1.1 200 OK\r\n
a < Content-Type: text/plain; charset=utf-8\r\n
a < Content-Length: 14\r\n
a < Connection: close\r\n
a < \r\n
a eof
```

### Pistas de implementación

- Representa la tabla como datos: una lista de entradas con el tipo de coincidencia (exacta o prefijo), el patrón, los métodos y la función que construye la respuesta. Añadir una ruta en las próximas etapas será añadir una fila.
- Para HEAD, no dupliques los manejadores: construye la respuesta de GET y decide al **escribirla** si envías el cuerpo.
- Escribe una función de decodificación que devuelva bytes o «inválido». La necesitarás otra vez para los nombres de archivo.
- El orden de las comprobaciones de las etapas anteriores no cambia: los errores de encuadre (400, 413, 431, 501, 505) se responden antes de enrutar.

### Cómo probar localmente

```sh
curl -I http://127.0.0.1:8080/
curl -i -X DELETE http://127.0.0.1:8080/
curl -i 'http://127.0.0.1:8080/echo/hola%20mundo?x=1'
```

`curl -I` envía `HEAD`. Tu navegador también sirve: abre `http://127.0.0.1:8080/echo/caf%C3%A9`.

### Si algo falla

- **405 donde esperabas 404**: compruebas el método antes de saber si la ruta existe.
- **Falta `Allow` o tiene otro orden**: copia la lista de la tabla tal cual, separada por coma y espacio.
- **HEAD se queda esperando (`a timeout`) o trae cuerpo**: enviaste el cuerpo, o calculaste `Content-Length: 0`. El `Content-Length` es el del cuerpo omitido.
- **`hi?lang=es` en el eco**: no separaste la query antes de enrutar.
- **`caf\xc3\xa9` sale distinto**: convertiste los bytes decodificados a texto con otra codificación.
- **`a+b` sale como `a b`**: usaste una función de decodificación de formularios.

### Criterios de aceptación

- `HEAD /` devuelve las cabeceras de `GET /` sin cuerpo.
- `HEAD` a una ruta desconocida devuelve las cabeceras del 404 sin cuerpo.
- `DELETE /` recibe 405 con `Allow: GET, HEAD`; `GET /echo` recibe 405 con `Allow: POST`; `POST /headers` recibe 405 con `Allow: GET, HEAD`.
- Un método raro en una ruta desconocida recibe 404, no 405.
- La query (`?…`) no forma parte de la ruta.
- Decodifica `%20` y `%21`, secuencias UTF-8 en mayúsculas y minúsculas, y `%2F` como `/`; `+` se queda como `+`.
- Un `%` sin dos dígitos hexadecimales da 400.
- `/headers/` (con barra final) recibe 404.
- `GET /echo/` devuelve 200 con cuerpo vacío.
