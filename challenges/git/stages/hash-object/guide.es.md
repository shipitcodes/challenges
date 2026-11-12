## Escribe blobs

Ya tienes `mygit init` y un `.git/objects/` vacío. Ahora escribes el primer tipo de objeto: el **blob**, que guarda los bytes de un archivo. Su nombre no es el nombre del archivo: es el [SHA-1](ref:sha1 "Función hash que convierte cualquier entrada en 20 bytes") de su contenido. Eso significa "direccionado por contenido": los mismos bytes siempre reciben el mismo nombre, en tu repositorio y en el de cualquiera.

### Modelo mental

```mermaid
---
title: De un archivo a un objeto suelto
---
flowchart LR
  file["bytes del archivo"] --> framed["blob TAMAÑO NUL bytes"]
  framed --> sha["SHA-1"] --> id["40 hex: 3b18e512…"]
  framed --> z["zlib"] --> path[".git/objects/3b/18e512…"]
```

1. **Encabezado**: el objeto es el encabezado `blob <tamaño>`, un byte NUL (`\0`) y después el contenido. `<tamaño>` es el número de **bytes** del contenido, en ASCII decimal.
2. **Nombre**: el id es el SHA-1 de esos bytes (encabezado incluido), escrito como 40 caracteres hexadecimales en minúsculas.
3. **Almacenamiento**: los bytes con encabezado se comprimen con [zlib](ref:zlib "Formato zlib: datos DEFLATE con un encabezado de 2 bytes y un checksum Adler-32") y se escriben en `.git/objects/<2 primeros hex>/<38 hex restantes>`. Ese archivo es un _objeto suelto_.

Para `hello world\n` (12 bytes), el objeto es `blob 12\0hello world\n` y su id es `3b18e512dba79e4c8300dd08aeb37f8e728b8dad`, justo lo que imprime [`git hash-object`](https://git-scm.com/docs/git-hash-object "Calcula el id de objeto de un archivo y opcionalmente lo guarda").

### Primitivas disponibles en todos los tracks

zlib y SHA-1 son herramientas aquí, no el objetivo de aprendizaje. Usa:

- **Go**: `compress/zlib` y `crypto/sha1` (más `encoding/hex`).
- **Python**: `zlib` y `hashlib`.
- **Rust**: la biblioteca estándar no trae ninguno, así que el starter incluye `src/zlib.rs`, `src/sha1.rs` y `src/hex.rs` (`zlib::compress`, `zlib::decompress`, `sha1::digest`, `hex::encode`, `hex::decode`). Son equivalentes probados de los módulos de Go y Python; no los modifiques. Su `compress` escribe bloques DEFLATE sin comprimir ("stored"), que todo lector de zlib acepta, Git incluido.

### El contrato: `mygit hash-object [-w] <archivo>`

- Lee `<archivo>` como bytes crudos e imprime el id de su blob seguido de `\n`.
- Sin `-w` no escribe nada y también funciona **fuera de un repositorio**: el id depende solo de los bytes.
- Con `-w` (siempre antes del nombre del archivo) también guarda el objeto. Necesita `./.git`: fuera de un repositorio falla y no debe crear `.git`.
- Guardar es idempotente: si el archivo del objeto ya existe, déjalo como está. Dos archivos con el mismo contenido producen un solo objeto.
- Un archivo inexistente es un error (código 1, sin escribir objetos).

### Ejemplo

```sh
mygit init
printf 'hello world\n' > hello.txt
mygit hash-object -w hello.txt
find .git/objects -type f | sort
```

```text
Initialized empty Git repository in .git/
3b18e512dba79e4c8300dd08aeb37f8e728b8dad
.git/objects/3b/18e512dba79e4c8300dd08aeb37f8e728b8dad
```

### Cómo revisan la compresión las pruebas

Dos codificadores zlib correctos pueden producir bytes distintos (niveles, estrategias, implementaciones), así que las pruebas nunca comparan bytes comprimidos. Revisan lo que [RFC 1950](https://www.rfc-editor.org/rfc/rfc1950 "Especificación del formato zlib") fija para todo flujo válido:

- el primer byte es `0x78` (la letra `x`): método de compresión 8 con ventana de 32 KiB;
- los últimos 4 bytes son el **Adler-32** big-endian de los datos sin comprimir, es decir, del objeto **con encabezado**.

En la siguiente etapa tu `cat-file` también debe leer lo que escribiste, y leer objetos escritos por Git real.

### Casos límite

- El archivo vacío es `blob 0\0` y tiene el id conocido `e69de29bb2d1d6434b8b29ae775ad8c2e48c5391`.
- El tamaño cuenta bytes: `mañana\n` son 8 bytes en UTF-8, no 7 caracteres.
- El contenido binario (NUL, `\r`, bytes ≥ 0x80) se hashea tal cual; nunca abras el archivo en modo texto ni conviertas saltos de línea.
- Los archivos de más de 64 KiB deben funcionar (una prueba usa unos 150 KB).

### Cómo implementarlo

- Lee el archivo como bytes; arma el encabezado con la longitud en bytes; concatena; calcula el hash; conviértelo a hexadecimal.
- Comprime **los mismos bytes con encabezado** que hasheaste, no solo el contenido.
- Crea `.git/objects/<2 hex>/` antes de escribir. Escribir con un nombre temporal y luego renombrar evita objetos a medias si el proceso muere (opcional aquí).

### Prueba local

```sh
sh harness/run.sh <<'EOF'
printf 'hello world\n' > hello.txt
mygit hash-object hello.txt
mygit init
mygit hash-object -w hello.txt
find .git/objects -type f | sort
EOF
```

Si tienes Git instalado, compara cualquier archivo con `git hash-object <archivo>`.

### Depuración

- **Id incorrecto**: hasheaste solo el contenido, olvidaste el byte NUL, usaste la cantidad de caracteres o agregaste un salto de línea.
- **El primer byte no es `x`**: escribiste DEFLATE crudo (por ejemplo `compress/flate` de Go) o gzip (`0x1f`). Usa el formato zlib.
- **`adler32 mismatch`**: comprimiste algo distinto del objeto con encabezado (por ejemplo solo el contenido).
- **Python imprime `b'...'` o falla con binarios**: trabaja con `bytes` de principio a fin.

### Criterios de aceptación

- ✅ Imprime el id del blob de un archivo de texto, incluso fuera de un repositorio.
- ✅ El archivo vacío tiene el id `e69de29…`.
- ✅ La longitud del encabezado cuenta bytes UTF-8, no caracteres.
- ✅ El contenido binario se hashea byte por byte.
- ✅ Sin `-w` no se escribe nada en `.git/objects`.
- ✅ Con `-w` el objeto se guarda en `.git/objects/<2 hex>/<38 hex>`.
- ✅ El archivo guardado es un flujo zlib: primer byte `0x78` y al final el Adler-32 del objeto con encabezado.
- ✅ Escribir el mismo contenido dos veces, desde dos archivos, deja un solo objeto.
- ✅ Un archivo de más de 64 KiB se hashea y se guarda.
- ✅ Fuera de un repositorio se sigue imprimiendo el id, pero `-w` falla con código 1 y no crea nada.
- ✅ Un archivo inexistente falla con código 1 y no escribe ningún objeto.
