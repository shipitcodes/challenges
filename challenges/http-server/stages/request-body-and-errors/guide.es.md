## Cuerpo y errores de encuadre

Ya juntas la sección de cabeceras aunque llegue a trozos. Algunas peticiones, como un `POST`, traen además un **cuerpo** después de la línea en blanco. En esta etapa lees ese cuerpo con la longitud exacta que anuncia el cliente, lo devuelves en una ruta de eco y rechazas las longitudes en las que no puedes confiar.

### Modelo mental: el encuadre del mensaje

El cuerpo no tiene delimitador: puede contener cualquier byte, incluidos `\r\n\r\n`. Lo único que dice dónde termina es la [longitud del mensaje](https://www.rfc-editor.org/rfc/rfc9112#section-6.3 "RFC 9112, sección 6.3: cómo se determina la longitud del cuerpo de una petición"). En una petición, las reglas que usa este proyecto son:

1. Si la petición trae `Transfer-Encoding` (por ejemplo `chunked`), el cuerpo usa una codificación que este servidor no implementa: responde **501 Not Implemented**. Rechazarla es más seguro que adivinar: ignorarla y leer otra cosa desincronizaría el flujo, que es la raíz de los ataques de [request smuggling](https://www.rfc-editor.org/rfc/rfc9112#section-11.2 "RFC 9112: por qué un desacuerdo sobre la longitud del mensaje es un problema de seguridad").
2. Si no hay `Content-Length`, el cuerpo mide 0 bytes.
3. Si hay exactamente una cabecera `Content-Length` y su valor son solo dígitos decimales (`0` a `9`, al menos uno), esa es la longitud en bytes.
4. Cualquier otra cosa es **400 Bad Request**: dos cabeceras `Content-Length` (aunque digan lo mismo), un valor vacío, con signo (`-1`, `+5`), con letras (`12abc`) o con una lista (`5, 5`).
5. Si la longitud es mayor que **1048576 bytes** (1 MiB), responde **413 Content Too Large** sin leer el cuerpo. Ojo con los números enormes: `999999999999999999999999` no cabe en un entero de 64 bits y tiene que dar 413, no desbordarse.

Tras las comprobaciones, lee exactamente esa cantidad de bytes. Parte puede haber llegado junto con las cabeceras (los bytes que sobraron tras `\r\n\r\n`) y el resto en lecturas posteriores. Si el cliente cierra antes de completar el cuerpo, cierra sin responder.

Las nuevas respuestas de error tienen la misma forma que las anteriores:

| Código | Frase               | Cuerpo                |
| ------ | ------------------- | --------------------- |
| 413    | `Content Too Large` | `Content Too Large\n` |
| 501    | `Not Implemented`   | `Not Implemented\n`   |

El orden de las comprobaciones es: línea de petición, cabeceras, `Host`, `Transfer-Encoding` (501), `Content-Length` (400 o 413), lectura del cuerpo y, por último, enrutado. Así una petición mal encuadrada recibe su error aunque su ruta no exista.

### La ruta `POST /echo`

`/echo` (exactamente, sin barra final) devuelve el cuerpo recibido como cuerpo de la respuesta, con código 200:

- `Content-Type` de la respuesta: el valor de la cabecera `Content-Type` de la petición, tal como llegó (ya sin espacios alrededor). Si la petición no la trae, `application/octet-stream`.
- `Content-Length`: la longitud del cuerpo.

Las rutas `/` y `/echo/…` siguen como antes. En esta etapa las pruebas solo usan `POST` con `/echo`; la siguiente etapa decidirá qué métodos acepta cada ruta.

### Ejemplo

```text
start
connect a
send a "POST /echo HTTP/1.1\r\nHost: localhost\r\nContent-Type: text/plain\r\nContent-Length: 13\r\nConnection: close\r\n\r\nhello, server"
recv a eof
```

```text
server start
a connect
a > POST /echo HTTP/1.1\r\n
a > Host: localhost\r\n
a > Content-Type: text/plain\r\n
a > Content-Length: 13\r\n
a > Connection: close\r\n
a > \r\n
a > hello, server
a < HTTP/1.1 200 OK\r\n
a < Content-Type: text/plain\r\n
a < Content-Length: 13\r\n
a < Connection: close\r\n
a < \r\n
a < hello, server
a eof
```

Si el cliente envía `Content-Length: 5` seguido de `helloEXTRA`, el cuerpo es `hello`: los bytes de más no son parte de esta petición.

### Pistas de implementación

- Trata el cuerpo como bytes, nunca como texto: puede contener `\x00`, `\xff` o UTF-8 inválido, y `Content-Length` cuenta bytes.
- Valida el valor de `Content-Length` como cadena antes de convertirlo: primero «solo dígitos», luego «¿es demasiado largo?». Quitar los ceros iniciales y comparar el número de dígitos evita desbordamientos.
- Reutiliza el búfer de la conexión de la etapa anterior: lo que quedó tras `\r\n\r\n` es el principio del cuerpo. Sigue leyendo hasta tener la longitud completa y corta exactamente ahí.
- Responde los errores 400, 413 y 501 de esta etapa y cierra la conexión sin esperar el cuerpo.

### Cómo probar localmente

```sh
curl -i -X POST -H 'Content-Type: text/plain' --data 'hola' http://127.0.0.1:8080/echo
curl -i -X POST --data-binary @main.c http://127.0.0.1:8080/echo
```

curl calcula `Content-Length` por ti. Para los casos inválidos (dos longitudes, `-1`, `chunked` sin cuerpo) usa los escenarios de las pruebas.

### Si algo falla

- **`a timeout` esperando el eco**: lees el cuerpo solo de la lectura actual; sigue leyendo hasta tener `Content-Length` bytes. O, al revés, esperas el cierre del cliente en vez de usar la longitud.
- **El eco trae bytes de más (`helloEXTRA`)**: devuelves todo lo leído en vez de exactamente `Content-Length` bytes.
- **El cuerpo binario sale alterado**: lo convertiste a texto o lo cortaste en el primer `\x00`.
- **`-1` o `12abc` se aceptan**: tu conversión numérica es demasiado permisiva (`atoi`, `parseInt` y similares aceptan prefijos o signos).
- **El número enorme da 400 o un eco vacío**: se desbordó al convertirlo; compara la longitud de la cadena de dígitos antes de convertir.
- **El cliente siguiente no recibe respuesta tras uno que se fue a mitad del cuerpo**: una lectura de 0 bytes mientras esperas el cuerpo también significa cerrar esa conexión.

### Criterios de aceptación

- `POST /echo` devuelve el cuerpo con el mismo `Content-Type`.
- Sin `Content-Type`, el eco usa `application/octet-stream`.
- Espera el cuerpo completo aunque llegue en varios envíos.
- Un cuerpo con `\r\n\r\n` dentro se devuelve intacto.
- Un cuerpo binario (NUL, 0xFF) se devuelve byte a byte.
- Un `POST` sin `Content-Length` tiene cuerpo vacío.
- Lee exactamente `Content-Length` bytes aunque lleguen más.
- Devuelve un cuerpo de 20000 bytes que necesita varias lecturas.
- Un `Content-Length` con letras, negativo o repetido recibe 400.
- Un `Content-Length` de 1048577 bytes o de 24 dígitos recibe 413.
- Una petición con `Transfer-Encoding` recibe 501.
- Sigue atendiendo después de un cliente que se va a mitad del cuerpo.
