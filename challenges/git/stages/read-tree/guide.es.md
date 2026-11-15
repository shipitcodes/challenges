## Lee trees

Ya codificas un tree con `mktree`. Ahora decodifícalo: recorre las entradas binarias e imprímelas como lo hace [`git ls-tree`](https://git-scm.com/docs/git-ls-tree "Lista el contenido de un objeto tree"). Ese mismo listado se vuelve la salida de `cat-file -p` para trees, y `-r` te da la lista completa de archivos de una foto, que `restore` y `checkout` necesitarán más adelante.

### Interpretar las entradas

El contenido de un tree es `<modo> SP <nombre> NUL <20 bytes>` repetido hasta el final. Interprétalo **por posición**:

1. lee hasta el siguiente espacio: el modo;
2. lee hasta el siguiente NUL: el nombre;
3. toma **exactamente 20 bytes**: el id crudo;
4. sigue justo después de esos 20 bytes.

Los 20 bytes del id son datos binarios arbitrarios: pueden contener `0x00`, `0x20` (espacio) o `0x0a` (salto de línea). Dividir todo el contenido por NUL o por saltos de línea falla en cuanto un id trae uno de esos bytes. Una prueba usa un tree escrito por Git real cuyos tres ids contienen justo esos bytes.

### El contrato: `mygit ls-tree [-r] [--name-only] <id-de-tree>`

- Las opciones van antes del id, en cualquier orden. `<id-de-tree>` es un id completo de 40 hex.
- Una línea por entrada, **en el orden guardado en el tree**:

```text
<modo, 6 dígitos> SP <tipo> SP <id de 40 hex> TAB <nombre>
```

- El modo se imprime con seis dígitos: un directorio guardado como `40000` se imprime `040000`. El tipo es `tree` para `040000` y `blob` para `100644` y `100755`.
- `-r` entra en los subárboles: imprime solo blobs, con rutas completas unidas por `/` (`src/lib/util.c`), en el orden del tree.
- `--name-only` imprime solo el nombre (la ruta completa con `-r`).
- Los nombres se imprimen tal como están guardados, sin comillas (un nombre puede tener espacios).
- `mygit cat-file -p <id-de-tree>` imprime exactamente lo mismo que `mygit ls-tree <id-de-tree>`; `-t` imprime `tree`.
- Errores (código 1): el id es de un blob o de un commit, o no existe ningún objeto.

### Ejemplo

Este tree lo escribió Git real (la prueba lo incluye byte por byte):

```text
100644 blob dab306f45e6a154ab0fe50d67298f165cfc75392	README.md
040000 tree a0ca62515613cead1f12a93384df2ba729258ccc	bin
040000 tree 931b8536f46a5331246e1206837a24c767e98495	docs
100644 blob ccc7aa860a486752e6647d0508819c48551893b8	newline.txt
100644 blob 06f182be00bd9fb2a488897acf56f6035bd14e67	nul.txt
100644 blob 4224fc5a3061693ce54300aca0dc7046622e2012	space.txt
040000 tree dae97954e276ac6f0057ad6b88a45ada3beae35e	src
```

y `ls-tree -r` del mismo tree:

```text
100644 blob dab306f45e6a154ab0fe50d67298f165cfc75392	README.md
100755 blob 848826977c9851ef3630008b1c8ed87c9594c360	bin/tool
100644 blob 8c0d02fadc02df29eefff5ad660a022b4a8e5efd	docs/guide.md
100644 blob efb0ff813f562bdad55157a0d259925e7ac2026a	docs/my notes.txt
100644 blob ccc7aa860a486752e6647d0508819c48551893b8	newline.txt
100644 blob 06f182be00bd9fb2a488897acf56f6035bd14e67	nul.txt
100644 blob 4224fc5a3061693ce54300aca0dc7046622e2012	space.txt
100644 blob 8e06f97909d4018eae59cb0ce12ea1a124554c0b	src/lib/util.c
100644 blob 78f2de106c92b0d60772bd5aa6c1e6da7bf71005	src/main.c
```

`ls-tree -r` solo lee trees, nunca blobs, así que la prueba solo incluye los cinco objetos tree (raíz, `bin`, `docs`, `src`, `src/lib`).

### Ida y vuelta con tu mktree

Lo que le das a `mktree` regresa desde `ls-tree` en el orden de Git:

```sh
t=$(printf '100755 blob %s\trun.sh\n040000 tree %s\tlib\n100644 blob %s\tlib.txt\n' "$r" "$sub" "$x" | mygit mktree)
mygit ls-tree "$t"
```

```text
100644 blob 587be6b4c3f93f93c489c0111bba5596147a26cb	lib.txt
040000 tree 1d10dd7ad1b4eecbee5c5440d0ab907821462b81	lib
100755 blob fa11a6a9c54797a8f68963af8ffc4d92bbffc660	run.sh
```

El tree vacío no lista nada y aun así termina bien.

### Cómo implementarlo

- Escribe una función que devuelva la lista de `(modo, nombre, id)` de un tree y falle si el tipo del objeto no es `tree`.
- Construye el listado recursivo encima de ella, pasando el prefijo de la ruta hacia abajo.
- Haz que `cat-file -p` llame a la misma función de listado cuando el tipo sea `tree`.

### Prueba local

```sh
sh harness/run.sh <<'EOF'
mygit init
printf 'x\n' > x.txt
x=$(mygit hash-object -w x.txt)
sub=$(printf '100644 blob %s\tinner.txt\n' "$x" | mygit mktree)
t=$(printf '040000 tree %s\tlib\n100644 blob %s\tlib.txt\n' "$sub" "$x" | mygit mktree)
mygit ls-tree "$t"
mygit ls-tree -r --name-only "$t"
EOF
```

### Depuración

- **Entradas basura o faltantes en el tree de ids difíciles**: divides por NUL o por saltos de línea en lugar de leer 20 bytes.
- **`40000` en lugar de `040000`**: rellena el modo a seis dígitos al imprimir.
- **`-r` imprime directorios**: con `-r` solo se imprimen blobs.
- **El espacio de `my notes.txt` rompe la lectura**: el nombre termina en NUL, no en un espacio.

### Criterios de aceptación

- ✅ `ls-tree` imprime modo, tipo, id, un TAB y el nombre de cada entrada de un tree escrito por Git.
- ✅ `cat-file -p` sobre un tree imprime el mismo listado que `ls-tree`.
- ✅ `--name-only` imprime solo los nombres, en el orden del tree.
- ✅ `-r` entra en los subárboles e imprime rutas completas, solo de blobs.
- ✅ `-r --name-only` imprime una ruta completa por línea.
- ✅ Las entradas cuyos ids crudos contienen bytes NUL, espacio y salto de línea se interpretan bien.
- ✅ `ls-tree` sobre un tree hecho con tu `mktree` imprime las entradas en el orden de Git.
- ✅ `ls-tree` del tree vacío no imprime nada y termina bien.
- ✅ `ls-tree` sobre el id de un blob falla con código 1.
- ✅ `ls-tree` sobre un id sin objeto falla con código 1.
