## Formato de los trees

Los blobs guardan bytes, pero no nombres ni permisos. De eso se encarga el **tree**: un objeto que lista un directorio, una entrada por archivo o subdirectorio, y cada entrada apunta a otro objeto por su id. En esta etapa codificas trees con [`mktree`](https://git-scm.com/docs/git-mktree "Construye un objeto tree a partir de texto con formato de ls-tree"), que lee un listado en texto y escribe el objeto tree binario. La siguiente etapa hace lo contrario, y la que sigue construye trees a partir de tu directorio de trabajo.

### El formato binario

El contenido de un tree es una secuencia de entradas sin separadores entre ellas:

```text
<modo> SP <nombre> NUL <20 bytes crudos del id>
```

- `<modo>` es octal en ASCII: `100644` (archivo normal), `100755` (archivo ejecutable) o `40000` (directorio, **sin** cero inicial).
- `<nombre>` es el nombre de la entrada: un solo componente de ruta, nunca contiene `/`.
- El id se guarda como **20 bytes crudos**, no como 40 caracteres hexadecimales.

Para un solo archivo `README.md` cuyo blob tiene id `0805455a24b6…`, el contenido del tree ocupa 37 bytes:

```text
31 30 30 36 34 34 20 52 45 41 44 4d 45 2e 6d 64 00 08 05 45 5a 24 b6 …
 1  0  0  6  4  4 SP  R  E  A  D  M  E  .  m  d NUL ── id de 20 bytes ──
```

6 (modo) + 1 (espacio) + 9 (nombre) + 1 (NUL) + 20 (id) = 37. Luego aplica el sobre de siempre: `tree 37\0` + contenido, SHA-1 para el id y zlib para el archivo.

### El orden de Git

Las entradas se ordenan por nombre **como bytes**, pero un directorio se ordena como si su nombre terminara en `/`. Esa pequeña regla decide el id, así que importa:

| Nombre    | Tipo | Clave de orden |
| --------- | ---- | -------------- |
| `foo-bar` | blob | `foo-bar`      |
| `foo.txt` | blob | `foo.txt`      |
| `foo`     | tree | `foo/`         |
| `foo0`    | blob | `foo0`         |

Como `-` (0x2d) < `.` (0x2e) < `/` (0x2f) < `0` (0x30), el directorio `foo` va **después** de `foo.txt` y **antes** de `foo0`. Ordenar los nombres sin más pondría `foo` primero y daría otro id de tree. Compara bytes, nunca cadenas con reglas de idioma.

### El contrato: `mygit mktree`

`mktree` lee su listado desde **stdin**; cada línea no vacía tiene exactamente el formato que imprimirá `ls-tree` en la siguiente etapa:

```text
<modo> SP <tipo> SP <id de 40 hex> TAB <nombre>
```

- Pares aceptados: `100644 blob`, `100755 blob`, `040000 tree`. En la entrada, el modo de un directorio tiene seis dígitos (`040000`); en el objeto se guarda como `40000`.
- Cada id debe nombrar un objeto que exista en `.git/objects` y tenga el tipo declarado.
- La entrada puede llegar en cualquier orden: tú la ordenas.
- Escribe el objeto tree e imprime su id y `\n`. Una entrada vacía produce el tree vacío, `4b825dc642cb6eb9a060e54bf8d69288fbee4904`, que también se escribe.
- Errores (código 1, sin escribir el tree): una línea sin el TAB antes del nombre, un modo desconocido o que no corresponde al tipo, un objeto que no existe o un objeto de otro tipo (por ejemplo un blob declarado como `tree`).

### Ejemplo

```sh
mygit init
printf '# Demo\n' > README.md
b=$(mygit hash-object -w README.md)
t=$(printf '100644 blob %s\tREADME.md\n' "$b" | mygit mktree)
echo "$t"
mygit cat-file -t "$t"
mygit cat-file -s "$t"
find .git/objects -type f | sort
```

```text
Initialized empty Git repository in .git/
707f7fae1d084d56c9c820626932ff24b51265a2
tree
37
.git/objects/08/05455a24b6c68fbc38d0fa5d121f735984285d
.git/objects/70/7f7fae1d084d56c9c820626932ff24b51265a2
```

Si `-s` imprime 57, guardaste el id como 40 caracteres hexadecimales en lugar de 20 bytes.

### Cómo implementarlo

- Lee todo [stdin](ref:read-stdin "Lee la entrada estándar hasta el final del archivo") como bytes; divide en líneas; ignora las vacías.
- Divide cada línea primero en el TAB (el nombre puede tener espacios) y después divide la parte izquierda en espacios simples: modo, tipo e id.
- Convierte el id de hexadecimal a bytes con [decodificación hex](ref:hex "Convierte texto hexadecimal en bytes").
- Ordena con una clave que agrega `/` a los nombres de directorio, comparando [bytes](ref:sort-bytes "Ordena con una clave o una comparación propia").
- Reutiliza el escritor de objetos de `hash-object -w` con el tipo `tree`.

### Prueba local

```sh
sh harness/run.sh <<'EOF'
mygit init
printf 'x\n' > x.txt
x=$(mygit hash-object -w x.txt)
printf '100644 blob %s\tb.txt\n100644 blob %s\ta.txt\n' "$x" "$x" | mygit mktree
EOF
```

Con Git instalado, pasa las mismas líneas a `git mktree` en un repositorio de prueba y compara los ids.

### Depuración

- **Tamaño correcto, id incorrecto**: el orden de las entradas. Revisa el caso `foo` / `foo.txt` / `foo0`.
- **20 bytes de más por entrada**: guardaste el id hexadecimal como texto.
- **Las entradas de directorio rompen el id**: escribiste `040000` en el objeto; guarda `40000`.
- **`printf … | mygit mktree` se queda esperando en local**: lees stdin con una función que espera más entrada; lee hasta el final del archivo.

### Criterios de aceptación

- ✅ Un tree de una entrada recibe el id de Git, tipo `tree` y tamaño de 37 bytes (20 bytes de id crudos).
- ✅ Una entrada vacía escribe el tree vacío `4b825dc…`.
- ✅ Cualquier orden de entrada produce el mismo id de tree.
- ✅ Un subárbol se ordena como si su nombre terminara en `/`: `foo-bar`, `foo.txt`, `foo`, `foo0`.
- ✅ El mismo blob como `100644` y como `100755` da dos trees distintos.
- ✅ Una entrada cuyo objeto no existe falla con código 1.
- ✅ Una entrada cuyo tipo no coincide con su objeto falla con código 1.
- ✅ Una línea sin el TAB antes del nombre falla con código 1.
