## Cabeceras

Ya separas la línea de petición y eliges entre `/`, `/echo/` y un 404. Ahora vas a analizar el resto de la sección de cabeceras: cada línea `Nombre: valor` hasta la línea vacía. Las cabeceras son las que, en las siguientes etapas, te dirán cuánto mide el cuerpo, qué tipo de contenido llega y si el cliente quiere mantener la conexión abierta.

### Modelo mental: una lista ordenada de pares

Después de la línea de petición vienen cero o más [campos de cabecera](https://www.rfc-editor.org/rfc/rfc9112#section-5 "RFC 9112, sección 5: nombre, dos puntos, espacio opcional, valor"), uno por línea:

```text
Host: localhost\r\n
User-Agent: shipcode-test/1.0\r\n
Accept: */*\r\n
Connection: close\r\n
\r\n
```

Guárdalos como una **lista ordenada** de pares `(nombre, valor)`, no como un diccionario: un nombre puede repetirse y el orden importa. Las reglas de este proyecto:

- El **nombre** va desde el inicio de la línea hasta los primeros dos puntos. Tiene que ser un token (las mismas letras, dígitos y símbolos que el método) y no puede estar vacío. No hay espacios entre el nombre y los dos puntos.
- Los nombres no distinguen mayúsculas: `Host`, `HOST` y `host` son el mismo campo. Normalízalos a minúsculas.
- El **valor** es todo lo que sigue a los primeros dos puntos, sin los espacios y tabuladores del principio y del final. Puede estar vacío y puede contener más dos puntos. Conserva sus mayúsculas.
- Una línea que empieza con espacio o tabulador es un [plegado obsoleto](https://www.rfc-editor.org/rfc/rfc9112#section-5.2 "obs-fold: una línea de continuación que los servidores deben rechazar o reemplazar") y se rechaza.
- Una petición **HTTP/1.1** debe tener exactamente una cabecera `Host`. En HTTP/1.0 es opcional, pero nunca puede aparecer dos veces.

Cualquier violación produce **400 Bad Request** (el mismo cuerpo `Bad Request\n` de la etapa anterior), sin importar la ruta.

### La ruta `/headers`

Para que puedas ver tu análisis, añade una ruta: `GET /headers` responde 200 con un cuerpo de texto que lista cada cabecera recibida, en orden, como `nombre-en-minúsculas: valor` y un `\n`:

```text
host: localhost\n
user-agent: shipcode-test/1.0\n
accept: */*\n
connection: close\n
```

Si una cabecera aparece dos veces, aparece dos veces en la lista. Una cabecera con valor vacío se escribe con el espacio tras los dos puntos (`x-empty: \n`). Una petición sin cabeceras (posible en HTTP/1.0) produce un cuerpo vacío. El tipo sigue siendo `text/plain; charset=utf-8` y la respuesta conserva el resto de reglas de las etapas anteriores.

### Ejemplo

```text
start
connect a
send a "GET /headers HTTP/1.1\r\nHOST: localhost\r\nX-Request-ID: AbC-123\r\nconnection: close\r\n\r\n"
recv a eof
```

```text
server start
a connect
a > GET /headers HTTP/1.1\r\n
a > HOST: localhost\r\n
a > X-Request-ID: AbC-123\r\n
a > connection: close\r\n
a > \r\n
a < HTTP/1.1 200 OK\r\n
a < Content-Type: text/plain; charset=utf-8\r\n
a < Content-Length: 56\r\n
a < Connection: close\r\n
a < \r\n
a < host: localhost\n
a < x-request-id: AbC-123\n
a < connection: close\n
a eof
```

`HOST` cuenta como la cabecera `Host`, y el valor `AbC-123` conserva sus mayúsculas.

### Orden de las comprobaciones

1. Línea de petición (400 o 505, como en la etapa anterior).
2. Cada línea de cabecera, de arriba abajo (400 en la primera inválida).
3. `Host`: falta en HTTP/1.1 o aparece más de una vez (400).
4. Enrutado.

### Pistas de implementación

- Busca los dos puntos con «primera aparición», no con una división que corte en todos: `X-Time: 12:30:45` tiene un solo nombre y el valor `12:30:45`.
- Recorta solo espacios (0x20) y tabuladores (0x09) del valor; no uses una función que también quite otros caracteres.
- Valida el nombre carácter por carácter con la misma función de token que usaste para el método. Un espacio antes de los dos puntos queda dentro del nombre y lo invalida.
- Un tipo de dato pequeño para la petición (método, target, versión, lista de cabeceras) y una función «buscar cabecera por nombre en minúsculas» te ahorrarán trabajo en las próximas etapas.

### Cómo probar localmente

```sh
curl -i http://127.0.0.1:8080/headers
curl -i -H 'X-Mia:   con espacios  ' http://127.0.0.1:8080/headers
```

curl añade sus propias cabeceras (`User-Agent`, `Accept`) y no envía `Connection: close`; en esta etapa tu servidor cierra la conexión igualmente.

### Si algo falla

- **Las cabeceras salen en otro orden**: estás usando un diccionario o mapa. Usa una lista.
- **Una cabecera repetida aparece una sola vez**: lo mismo; no combines ni reemplaces valores.
- **`x-padded: spaced  out` sale sin el doble espacio interior**: solo se recortan los extremos del valor.
- **El plegado no da 400**: comprueba el primer byte de cada línea antes de buscar los dos puntos.
- **Una petición HTTP/1.0 sin `Host` recibe 400**: el requisito de `Host` es solo para HTTP/1.1.

### Criterios de aceptación

- `GET /headers` lista cada cabecera como `nombre: valor` en orden de llegada.
- Los nombres se normalizan a minúsculas y los valores conservan sus mayúsculas.
- Se recortan espacios y tabuladores alrededor del valor.
- Una cabecera repetida aparece cada vez, en el orden recibido.
- Solo los primeros dos puntos separan nombre y valor.
- Una cabecera con valor vacío es válida.
- En HTTP/1.0 la cabecera `Host` es opcional.
- Una petición HTTP/1.1 sin `Host`, con dos `Host`, con una línea sin dos puntos, con un espacio antes de los dos puntos o con una línea plegada recibe 400.
