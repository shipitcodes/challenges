## Lee objetos

Ya puedes escribir blobs con `hash-object -w`. Ahora lees de vuelta cualquier objeto suelto a partir de su id: encontrar el archivo, descomprimirlo y separar el encabezado del contenido. [`git cat-file`](https://git-scm.com/docs/git-cat-file "Muestra el tipo, el tamaño o el contenido de un objeto del repositorio") es la herramienta que usan quienes desarrollan Git para mirar dentro del almacén, y desde ahora también será tu principal herramienta de depuración.

### Modelo mental

Todo objeto, sea del tipo que sea, tiene el mismo sobre:

```text
<tipo> SP <tamaño> NUL <contenido>
```

- `<tipo>` es `blob`, `tree`, `commit` (o `tag`, el cuarto tipo de Git, que este proyecto no crea).
- `<tamaño>` es la longitud de `<contenido>` en bytes, en decimal.
- Todo el sobre va comprimido con zlib en `.git/objects/<2 hex>/<38 hex>`.

Leer es el espejo de escribir: ruta a partir del id → leer bytes → [descomprimir](ref:zlib "Descomprime un flujo zlib") → encontrar el primer NUL → interpretar el encabezado → el resto es el contenido. El tipo y el tamaño salen del encabezado, así que `-t` y `-s` funcionan con **todos** los tipos de objeto desde esta etapa, aunque todavía no sepas mostrar trees ni commits.

### El contrato: `mygit cat-file (-p | -t | -s) <id>`

- `<id>` es un id completo de 40 caracteres hexadecimales en minúsculas.
- `-t` imprime el tipo y `\n`.
- `-s` imprime el tamaño del contenido en bytes y `\n`.
- `-p` imprime el contenido de un **blob** exactamente como está guardado, sin agregar nada (sin salto final si el contenido no lo tiene). Los trees y commits reciben soporte de `-p` en etapas posteriores.
- Errores (código 1, nada en stdout): no hay objeto con ese id, el archivo no es un flujo zlib válido o no tiene un encabezado válido, falta el id, o la opción no es `-p`, `-t` ni `-s`.

### Ejemplo

La prueba escribe, byte por byte con escapes octales de `printf`, un objeto que comprimió **Git real**, y luego le pide a tu programa que lo lea:

```sh
mygit init
mkdir -p .git/objects/3b
printf 'x\001K\312\311OR04b\310H\315\311\311W\050\317\057\312I\341\002\000D\021\006\211' > .git/objects/3b/18e512dba79e4c8300dd08aeb37f8e728b8dad
mygit cat-file -t 3b18e512dba79e4c8300dd08aeb37f8e728b8dad
mygit cat-file -s 3b18e512dba79e4c8300dd08aeb37f8e728b8dad
mygit cat-file -p 3b18e512dba79e4c8300dd08aeb37f8e728b8dad
```

```text
Initialized empty Git repository in .git/
blob
12
hello world
```

Esos 28 bytes son exactamente el archivo que escribió Git real: `x\001` es el encabezado zlib y `D\021\006\211` el Adler-32 que ya conociste en la etapa anterior. Los objetos más largos de las pruebas se reparten en varias líneas `printf … >>`.

### Objetos escritos por Git

Las pruebas incluyen objetos que Git real comprimió de las tres formas que permite DEFLATE: un blob corto (códigos Huffman fijos), un blob de 4 KB (códigos Huffman dinámicos) y un blob escrito con `core.compression=0` (bloques sin compresión). `compress/zlib` de Go, `zlib` de Python y `zlib::decompress` del starter de Rust manejan los tres; si uno falla, el problema está en cómo lees el archivo o separas el encabezado.

### Casos límite

- Escribe el contenido del blob en stdout como **bytes**: el contenido binario (NUL, `\r`, bytes ≥ 0x80) debe salir sin cambios. En Python usa [sys.stdout.buffer](ref:binary-stdout "Escribe bytes crudos en la salida estándar"); en Go y Rust escribe directamente el slice de bytes.
- Nunca agregues un salto de línea después de un blob. Una prueba imprime `|` justo después del contenido para que se note: `no trailing newline|`.
- El tamaño del encabezado es el del contenido, no el comprimido ni el que incluye el encabezado. Comprobar que coincide con la longitud del contenido es una forma barata de detectar objetos corruptos.
- Los objetos que escribe tu propio `hash-object -w` (incluido el archivo de 150 KB) deben leerse idénticos.

### Cómo implementarlo

- Escribe una función que devuelva `(tipo, contenido)` para un id; todos los comandos posteriores leen objetos con ella.
- Corta solo en el **primer** NUL: el contenido puede tener más bytes NUL.
- Convierte "archivo no encontrado" y "falló la descompresión" en tu camino de `error:`.

### Prueba local

```sh
sh harness/run.sh <<'EOF'
mygit init
printf 'hello world\n' > hello.txt
id=$(mygit hash-object -w hello.txt)
mygit cat-file -t "$id"
mygit cat-file -s "$id"
mygit cat-file -p "$id"
EOF
```

Con Git instalado, crea objetos en un repositorio de prueba (`git hash-object -w`) y compara `git cat-file` con el tuyo.

### Depuración

- **Error al descomprimir objetos de Git pero no los tuyos**: lees el archivo en modo texto o le pasas un slice equivocado al descompresor.
- **Salto de línea de más**: usaste una función de "imprimir línea" para el contenido del blob.
- **Salida binaria alterada**: en algún punto decodificaste el contenido como texto.
- **`-s` demasiado grande**: contaste también el encabezado.

### Criterios de aceptación

- ✅ `cat-file -p` imprime un blob que escribió Git real (Huffman fijo).
- ✅ `-t` imprime `blob` y `-s` imprime el tamaño del contenido en bytes.
- ✅ `-t` y `-s` leen el encabezado de cualquier objeto: un tree y un commit escritos por Git.
- ✅ `-p` imprime el contenido exacto, sin agregar un salto final.
- ✅ Un blob binario sale byte por byte.
- ✅ Descomprime un objeto más grande que Git comprimió con bloques Huffman dinámicos.
- ✅ Descomprime un objeto escrito con `core.compression=0` (bloques sin compresión).
- ✅ Los objetos que escribe tu `hash-object -w` (150 KB) se leen idénticos.
- ✅ Un id sin objeto falla con código 1.
- ✅ Un archivo de objeto que no es un flujo zlib falla con código 1 y no imprime nada.
- ✅ Un id faltante o una opción desconocida falla con código 1.
