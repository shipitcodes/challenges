## Archivos estáticos seguros

Tu servidor ya enruta por ruta y método y sabe decodificar `%XX`. Es momento de usar `--directory`: la ruta `/files/…` sirve los archivos de esa carpeta, con el `Content-Type` adecuado, para que puedas abrir una página HTML con su CSS y sus imágenes en el navegador. Y como estás traduciendo texto de la red en rutas de tu disco, tienes que impedir que un cliente salga de esa carpeta.

### Modelo mental: de URL a archivo, segmento por segmento

La ruta `/files/docs/guide/intro.txt` se traduce así: quita el prefijo `/files/`, divide el resto en **segmentos** por `/`, decodifica cada segmento por separado y únelos a la carpeta de `--directory`. Hacerlo por segmentos es lo que vuelve segura la traducción: un `%2F` decodificado queda **dentro** de un segmento y lo puedes rechazar, en vez de convertirse en un separador nuevo.

```mermaid
---
title: De /files/... a un archivo de --directory
---
flowchart TD
  path["ruta sin query"] --> strip["quitar /files/"]
  strip --> split["dividir por /"]
  split --> last{"¿último segmento vacío?"}
  last -->|"sí"| index["usar index.html"]
  last -->|"no"| decode["decodificar cada segmento"]
  index --> decode
  decode -->|"% inválido"| bad["400"]
  decode --> safe{"¿algún segmento vacío, punto, punto punto, o con / \ o NUL?"}
  safe -->|"sí"| forbidden["403"]
  safe -->|"no"| file{"¿es un archivo regular?"}
  file -->|"no"| missing["404"]
  file -->|"sí"| ok["200 con el contenido"]
```

### El contrato de esta etapa

Añade a la tabla de rutas `/files/` como prefijo, con métodos `GET, HEAD`. Para cada petición:

1. Toma lo que sigue a `/files/` (ya sin query) y divídelo por `/`.
2. Si el último segmento está vacío (la ruta termina en `/`, incluido `/files/`), cámbialo por `index.html`.
3. Decodifica cada segmento con tu función de `%XX`. Si alguno es inválido: **400**.
4. Si algún segmento decodificado está vacío, es `.` o `..`, o contiene `/`, `\` o el byte NUL: **403 Forbidden** (`Forbidden\n`). Esto cubre `/files/../secret.txt`, `/files/%2e%2e/x`, `/files/docs%2F..%2Fx` y `/files//x`. La regla es deliberadamente estricta: también `/files/docs/../hello.txt`, que quedaría dentro de la carpeta, recibe 403.
5. Une los segmentos a `--directory`. Si el resultado no existe o no es un archivo regular (por ejemplo, es una carpeta): **404**.
6. Si es un archivo, responde 200 con su contenido exacto, `Content-Length` igual a su tamaño y el `Content-Type` de la tabla. Lee el archivo en cada petición: si cambia en disco, la siguiente respuesta ya trae el contenido nuevo.

| Extensión       | Content-Type                     |
| --------------- | -------------------------------- |
| `.html`, `.htm` | `text/html; charset=utf-8`       |
| `.css`          | `text/css; charset=utf-8`        |
| `.js`           | `text/javascript; charset=utf-8` |
| `.json`         | `application/json`               |
| `.txt`          | `text/plain; charset=utf-8`      |
| `.png`          | `image/png`                      |
| `.jpg`, `.jpeg` | `image/jpeg`                     |
| `.gif`          | `image/gif`                      |
| `.svg`          | `image/svg+xml`                  |
| `.pdf`          | `application/pdf`                |
| cualquier otra  | `application/octet-stream`       |

La **extensión** es lo que sigue al último `.` del nombre del archivo (el último segmento decodificado), comparada sin distinguir mayúsculas: `photo.JPG` es `image/jpeg`. Si el nombre no tiene `.`, o el único `.` es el primer carácter, no hay extensión. `backup.tar.gz` tiene extensión `gz`, así que es `application/octet-stream`. Los tipos de texto declaran `charset=utf-8` para que el navegador muestre bien los acentos ([tipos de medio](https://www.iana.org/assignments/media-types/media-types.xhtml "Registro oficial de tipos de medio de IANA")).

### Ejemplo

```text
file hello.txt "Hello from a file!\n"
start
connect a
send a "GET /files/hello.txt HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
recv a eof
```

`file` crea el archivo dentro de la carpeta que el arnés pasa en `--directory`:

```text
server start
a connect
a > GET /files/hello.txt HTTP/1.1\r\n
a > Host: localhost\r\n
a > Connection: close\r\n
a > \r\n
a < HTTP/1.1 200 OK\r\n
a < Content-Type: text/plain; charset=utf-8\r\n
a < Content-Length: 19\r\n
a < Connection: close\r\n
a < \r\n
a < Hello from a file!\n
a eof
```

Los archivos binarios aparecen en la transcripción con escapes `\xHH`, por ejemplo `a < \x89PNG\r\n`.

### Pistas de implementación

- Comprueba la seguridad con los **segmentos decodificados**, antes de tocar el disco. No confíes en normalizar la ruta completa y comparar prefijos: es fácil equivocarse con `..`, barras codificadas o rutas con mayúsculas.
- Usa la función de tu lenguaje para unir rutas solo con segmentos que ya validaste.
- Lee el archivo como bytes y envíalo tal cual. Un archivo de 40 KB no cabe en una sola lectura del disco ni en una sola escritura del socket en todos los sistemas: usa lecturas completas y escrituras completas.
- Para HEAD, el `Content-Length` es el tamaño del archivo; tu regla general de HEAD ya omite el cuerpo.
- Un error al abrir o leer el archivo (por permisos, por ejemplo) se responde como 404.

### Cómo probar localmente

```sh
mkdir -p public && printf '<h1>Hola</h1>\n' > public/index.html
# arranca tu servidor con --directory ./public
curl -i http://127.0.0.1:8080/files/
curl -i --path-as-is http://127.0.0.1:8080/files/../main.c
```

Abre `http://127.0.0.1:8080/files/` en tu navegador. curl normaliza `..` antes de enviar la petición; `--path-as-is` la envía tal cual.

### Si algo falla

- **El PNG llega alterado o más corto**: leíste el archivo como texto, o lo cortaste en un byte `\x00`.
- **`photo.JPG` sale como `application/octet-stream`**: compara la extensión en minúsculas.
- **`/files/docs` (una carpeta) da 200 o un error de tu servidor**: comprueba que sea un archivo regular antes de leerlo.
- **`/files/%2e%2e/secret.txt` da 404 en vez de 403**: comprobaste los segmentos antes de decodificarlos.
- **La segunda petición de «el archivo cambia» trae el contenido viejo**: guardaste el archivo en memoria al arrancar; léelo en cada petición.
- **El archivo grande llega incompleto**: tu escritura envió solo una parte; escribe en un ciclo hasta enviar todo.

### Criterios de aceptación

- `GET /files/hello.txt` sirve el archivo con `text/plain; charset=utf-8`.
- `Content-Type` correcto para `.html`, `.css`, `.js`, `.json`, `.png`, `.JPG`, `.gif`, `.svg` y `.pdf`, y `application/octet-stream` para extensiones desconocidas o ausentes.
- Sirve un archivo dentro de subdirectorios.
- Una ruta que termina en `/` sirve el `index.html` de ese directorio.
- Un archivo inexistente o un directorio sin `/` final reciben 404.
- Cualquier segmento `..` recibe 403, igual que `%2e%2e`, una barra codificada (`%2F`) o un segmento vacío (`//`).
- Decodifica nombres con espacios (`%20`) y UTF-8 (`%C3%A9`).
- `HEAD /files/hello.txt` devuelve el `Content-Length` del archivo sin cuerpo.
- Lee el archivo en cada petición: un cambio se ve sin reiniciar.
- Sirve completo un archivo de 40800 bytes.
