## Línea de petición

Ya tienes un servidor que acepta clientes uno tras otro y responde siempre «Hello, world!». Ahora vas a leer la primera línea de cada petición para decidir qué contestar: dos rutas que funcionan, un 404 para todo lo demás y errores bien formados cuando la línea no es HTTP válido.

### Modelo mental: tres tokens y dos espacios

La [línea de petición](https://www.rfc-editor.org/rfc/rfc9112#section-3 "RFC 9112, sección 3: método, target y versión separados por un espacio") es la primera línea del mensaje, antes del primer `\r\n`:

```text
GET /echo/shipcode HTTP/1.1\r\n
```

Tiene exactamente tres partes separadas por **un** espacio:

| Parte   | Ejemplo          | Regla en este proyecto                                             |
| ------- | ---------------- | ------------------------------------------------------------------ |
| método  | `GET`            | Uno o más caracteres de token (ver abajo). Distingue mayúsculas.   |
| target  | `/echo/shipcode` | Empieza con `/` y solo contiene ASCII visible (bytes 0x21 a 0x7E). |
| versión | `HTTP/1.1`       | `HTTP/` + dígito + `.` + dígito, en mayúsculas.                    |

Los caracteres de [token](https://www.rfc-editor.org/rfc/rfc9110#section-5.6.2 "RFC 9110, sección 5.6.2: los caracteres permitidos en métodos y nombres de cabecera") son las letras ASCII, los dígitos y estos símbolos: ``!#$%&'*+-.^_`|~``. Un espacio, `@`, `(` o `:` no lo son.

Si la línea no cumple estas reglas, responde **400 Bad Request**. Si la versión está bien escrita pero su número mayor no es 1 (por ejemplo `HTTP/2.0`), responde **505 HTTP Version Not Supported**. Con mayor 1 aceptas cualquier menor: `HTTP/1.0` se trata como 1.0 y `HTTP/1.1` (o un hipotético `HTTP/1.2`) como 1.1. Tu respuesta siempre dice `HTTP/1.1`, también ante una petición HTTP/1.0: el servidor anuncia su propia versión.

### Las rutas de esta etapa

Busca la ruta comparando el target byte a byte:

| Target           | Respuesta                                                           |
| ---------------- | ------------------------------------------------------------------- |
| `/`              | 200 con `Hello, world!\n`, igual que en la etapa 1.                 |
| `/echo/` + texto | 200 con el texto, tal cual, como cuerpo. Las `/` del texto cuentan. |
| cualquier otro   | 404 Not Found.                                                      |

Por ahora no importa el método (las pruebas usan `GET`); la etapa de enrutado añadirá reglas por método. Tampoco interpretes todavía `%` ni `?` en el texto del eco: llegarán en esa misma etapa y las pruebas de ahora no los usan.

Todas las respuestas siguen usando `Content-Type: text/plain; charset=utf-8`, `Content-Length` y `Connection: close`, en ese orden, y cierras la conexión después de responder:

```text
HTTP/1.1 200 OK\r\n
Content-Type: text/plain; charset=utf-8\r\n
Content-Length: 8\r\n
Connection: close\r\n
\r\n
shipcode
```

### Respuestas de error

Cada error lleva como cuerpo su frase seguida de `\n`, con las mismas cabeceras que cualquier otra respuesta. Por ejemplo, un 404:

```text
HTTP/1.1 404 Not Found\r\n
Content-Type: text/plain; charset=utf-8\r\n
Content-Length: 10\r\n
Connection: close\r\n
\r\n
Not Found\n
```

| Código | Frase                        | Cuerpo                         | Cuándo                                        |
| ------ | ---------------------------- | ------------------------------ | --------------------------------------------- |
| 400    | `Bad Request`                | `Bad Request\n` (12 bytes)     | La línea de petición está mal formada.        |
| 404    | `Not Found`                  | `Not Found\n` (10 bytes)       | Ninguna ruta coincide.                        |
| 505    | `HTTP Version Not Supported` | `HTTP Version Not Supported\n` | Versión bien escrita con mayor distinto de 1. |

Estas frases y cuerpos se mantienen en todo el proyecto; las etapas siguientes añaden más códigos con la misma forma.

### Ejemplo

```text
start
connect a
send a "GET  /echo/x HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
recv a eof
```

Los dos espacios hacen que la línea tenga un token vacío, así que la respuesta es un 400:

```text
server start
a connect
a > GET  /echo/x HTTP/1.1\r\n
a > Host: localhost\r\n
a > Connection: close\r\n
a > \r\n
a < HTTP/1.1 400 Bad Request\r\n
a < Content-Type: text/plain; charset=utf-8\r\n
a < Content-Length: 12\r\n
a < Connection: close\r\n
a < \r\n
a < Bad Request\n
a eof
```

### Pistas de implementación

- Separa la sección de cabeceras en líneas por `\r\n`; la primera es la línea de petición. Las demás las usarás en la siguiente etapa.
- Divide la línea por el carácter espacio y exige exactamente tres partes no vacías. Así rechazas a la vez dos espacios seguidos, un espacio al final y una línea sin versión.
- Valida cada parte por separado y en orden: método, target, versión. Distingue el 400 (versión mal escrita) del 505 (versión bien escrita, mayor no soportado).
- Construye las respuestas con una sola función que reciba el código, el tipo y el cuerpo, y calcule `Content-Length` con la longitud en **bytes** del cuerpo. La reutilizarás en todas las etapas.
- Para `/echo/`, comprueba el prefijo completo con la barra: `/echoes/x` no es una ruta de eco.

### Cómo probar localmente

```sh
curl -i http://127.0.0.1:8080/echo/hola
curl -i http://127.0.0.1:8080/nada
curl -i --http1.0 http://127.0.0.1:8080/echo/viejo
```

curl siempre envía peticiones bien formadas; para probar los 400, ejecuta el escenario de la prueba con el comando `run` del README.

### Si algo falla

- **Un 400 donde esperabas 200**: probablemente comparas la versión con espacios o `\r` sobrantes. La versión es lo que hay entre el segundo espacio y el `\r\n`.
- **Un 200 donde esperabas 400 con dos espacios**: tu división colapsa espacios repetidos (como `split()` sin argumento en Python o `strings.Fields` en Go). Divide por un único espacio y rechaza partes vacías.
- **`Content-Length` desplazado**: lo calculaste con caracteres en vez de bytes, o te falta el `\n` final del cuerpo de error.
- **HTTP/1.0 sin respuesta**: no exijas cabeceras en esta etapa; una petición HTTP/1.0 puede terminar justo después de la línea de petición.

### Criterios de aceptación

- `GET /echo/shipcode` devuelve `shipcode` como texto plano.
- Todo lo que sigue a `/echo/`, incluidas las barras, forma el texto.
- Una ruta desconocida recibe 404 Not Found.
- `/echoes/x` no coincide con el prefijo `/echo/` y recibe 404.
- Una petición HTTP/1.0 sin `Host` recibe una respuesta HTTP/1.1 y el cierre.
- Una línea sin versión, con dos espacios seguidos, con un target que no empieza con `/`, con un método con caracteres no permitidos o con una versión mal escrita (`http/1.1`) recibe 400.
- `HTTP/2.0` recibe 505.
