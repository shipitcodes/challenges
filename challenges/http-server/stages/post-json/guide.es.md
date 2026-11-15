## POST y una API JSON

Ya sirves archivos y sabes leer cuerpos con `Content-Length`. Ahora vas a construir lo que hay detrás de casi cualquier aplicación web: una pequeña API que **crea** recursos con `POST` y los **lee** con `GET`. Guardarás notas en formato JSON en la memoria del servidor, comprobarás el tipo de contenido que manda el cliente y contestarás con los códigos y cabeceras que usan las API reales.

### Modelo mental: crear un recurso y decir dónde quedó

Un `POST` a una colección crea un elemento nuevo. Si todo sale bien, el servidor responde **201 Created** y la cabecera [Location](https://www.rfc-editor.org/rfc/rfc9110#section-10.2.2 "RFC 9110: Location indica la URL del recurso recién creado") con la URL del recurso nuevo; el cliente la usa después para leerlo.

```mermaid
---
title: Crear y leer una nota
---
sequenceDiagram
  participant C as Cliente
  participant S as Tu servidor
  C->>S: POST /api/notes (application/json)
  S-->>C: 201 Created, Location: /api/notes/1
  C->>S: GET /api/notes/1
  S-->>C: 200, el JSON guardado
```

El servidor **no interpreta** el JSON: lo guarda tal como llegó, byte a byte, y lo devuelve igual. Validar la sintaxis de JSON es otro proyecto (Shipcode tiene uno de parser JSON); aquí lo que importa es el protocolo.

### Las rutas nuevas

| Ruta               | Coincide con             | Métodos     |
| ------------------ | ------------------------ | ----------- |
| `/api/notes`       | exactamente `/api/notes` | `POST`      |
| `/api/notes/` + id | prefijo `/api/notes/`    | `GET, HEAD` |

Igual que en el enrutado, otro método recibe 405 con `Allow` (`Allow: POST` en la colección, `Allow: GET, HEAD` en una nota).

**`POST /api/notes`** comprueba, en este orden:

1. El **tipo de medio** de `Content-Type`: toma el valor hasta el primer `;` (si lo hay), quítale espacios y tabuladores de los extremos y compáralo sin distinguir mayúsculas con `application/json`. `application/json; charset=utf-8` y `Application/JSON` son válidos. Si no coincide, o si no hay `Content-Type`: **415 Unsupported Media Type** (`Unsupported Media Type\n`).
2. El cuerpo no puede estar vacío: si mide 0 bytes, **400 Bad Request**.
3. Si todo está bien, guarda el cuerpo con el siguiente id (el primero es 1, luego 2, 3…) y responde **201**:

```text
HTTP/1.1 201 Created\r\n
Content-Type: application/json\r\n
Content-Length: 8\r\n
Location: /api/notes/1\r\n
Connection: close\r\n
\r\n
{"id":1}
```

El cuerpo es exactamente `{"id":N}`, sin espacios ni salto de línea final, y `Location` va después de `Content-Length`. Una petición rechazada (415 o 400) no consume id.

**`GET /api/notes/<id>`** responde 200 con `Content-Type: application/json` y los bytes guardados de esa nota. El id tiene que ser un número decimal canónico: dígitos, sin ceros a la izquierda, sin signo. `abc`, `01`, un id vacío (`/api/notes/`) o un id que no existe reciben **404**. `HEAD` funciona como en cualquier otra ruta.

Las notas viven en la memoria del proceso: al reiniciar el servidor desaparecen y los ids vuelven a empezar en 1.

### Ejemplo

Una nota con espacios, saltos de línea y UTF-8 se guarda y se devuelve sin cambios. Este es el cuerpo que envía la prueba:

```json
{
  "title": "Café",
  "tags": ["a", "b"]
}
```

```text
start
connect a
send a "POST /api/notes HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: 45\r\nConnection: close\r\n\r\n{\n  \"title\": \"Caf\xc3\xa9\",\n  \"tags\": [\"a\", \"b\"]\n}\n"
recv a eof
connect b
send b "GET /api/notes/1 HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
recv b eof
```

La respuesta de `b` es el mismo JSON, con su salto de línea final y los bytes `\xc3\xa9` de la «é»:

```text
b < HTTP/1.1 200 OK\r\n
b < Content-Type: application/json\r\n
b < Content-Length: 45\r\n
b < Connection: close\r\n
b < \r\n
b < {\n
b <   "title": "Caf\xc3\xa9",\n
b <   "tags": ["a", "b"]\n
b < }\n
b eof
```

### Pistas de implementación

- Guarda las notas en una lista o un arreglo dinámico: el id es su posición más uno. Guarda una **copia** de los bytes del cuerpo, no una referencia al búfer de la conexión, que se reutiliza.
- Escribe una función pequeña que extraiga el tipo de medio de un `Content-Type`; es la misma lógica que usan los servidores reales para negociar contenido.
- Para validar el id, comprueba la cadena (no vacía, solo dígitos, no empieza con `0`) antes de convertirla; así evitas también los desbordamientos.
- Construye el cuerpo `{"id":N}` con formato de texto: no necesitas una biblioteca JSON para generar un número.
- Este estado es compartido: en la etapa de concurrencia, dos clientes lo usarán a la vez. Tenlo en un solo lugar desde ahora.

### Cómo probar localmente

```sh
curl -i -X POST -H 'Content-Type: application/json' --data '{"title":"Hola"}' http://127.0.0.1:8080/api/notes
curl -i http://127.0.0.1:8080/api/notes/1
curl -i -X POST -H 'Content-Type: text/plain' --data 'hola' http://127.0.0.1:8080/api/notes
```

### Si algo falla

- **415 con `application/json; charset=utf-8`**: comparas el valor completo; corta en el `;` y recorta espacios.
- **El primer id válido es 2 o 3**: incrementaste el contador antes de validar la petición.
- **`GET /api/notes/01` devuelve la nota 1**: convertiste el id a número sin exigir que sea canónico.
- **El JSON devuelto cambia**: lo volviste a serializar o lo convertiste a texto; devuelve los bytes guardados.
- **`Location` en otra posición**: va justo después de `Content-Length` y antes de `Connection`.

### Criterios de aceptación

- `POST /api/notes` con JSON responde 201, `Location` y `{"id":1}`.
- `GET /api/notes/1` devuelve el JSON guardado byte a byte.
- Las notas reciben ids consecutivos 1, 2, 3 y cada una se lee por su id.
- Acepta `application/json` con parámetros como `; charset=utf-8` y sin distinguir mayúsculas.
- Un `POST` con `text/plain` o sin `Content-Type` recibe 415.
- Un `POST` JSON con cuerpo vacío recibe 400.
- Una nota que no existe, o un id que no es un decimal canónico (`abc`, `01`, vacío), recibe 404.
- `GET /api/notes` recibe 405 con `Allow: POST` y `DELETE /api/notes/1` recibe 405 con `Allow: GET, HEAD`.
- `HEAD /api/notes/1` devuelve las cabeceras de la nota sin cuerpo.
- Los `POST` rechazados no consumen ids.
