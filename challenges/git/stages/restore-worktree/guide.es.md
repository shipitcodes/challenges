## Restaura el directorio de trabajo

Hasta ahora la información fluyó en un solo sentido: del directorio de trabajo a los objetos. Ahora inviértelo. [`git restore`](https://git-scm.com/docs/git-restore "Restaura archivos del directorio de trabajo desde un commit") descarta cambios locales reescribiendo archivos a partir de una foto. Con él tienes el núcleo de "volver atrás": leer el tree de un commit y materializarlo como archivos reales con el contenido y los permisos correctos. `checkout`, en la siguiente etapa, se construye encima.

### Modelo mental

1. Resuelve `HEAD` a un commit y toma su tree.
2. **Aplana** el tree en un mapa `ruta → (modo, id del blob)`, exactamente la lista que imprime `ls-tree -r`.
3. Selecciona las rutas que pidió el usuario.
4. Para cada ruta seleccionada, escribe los bytes del blob en el archivo y ajusta sus permisos según el modo.

```text
HEAD → commit → tree ─┬─ notes.txt       100644 blob 8ff8233…  → escribir notes.txt
                      ├─ run.sh          100755 blob 85ba14d…  → escribir run.sh + chmod 755
                      └─ src/lib/util.c  100644 blob 3759e93…  → mkdir src/lib, escribir util.c
```

### Pathspecs

Cada argumento es un **pathspec**, relativo a la raíz del espacio de trabajo:

- `.` coincide con todos los archivos de la foto;
- una ruta de archivo (`notes.txt`, `src/main.c`) coincide con ese archivo;
- una ruta de directorio (`src`, `src/lib/`; la `/` final es opcional) coincide con todos los archivos debajo de él.

La coincidencia usa componentes completos de la ruta: `src/l` **no** coincide con `src/lib/util.c`. No se admiten patrones glob como `*.txt`.

### El contrato: `mygit restore <pathspec>...`

- Se necesita al menos un pathspec, y `HEAD` debe resolverse a un commit; si no, falla con código 1.
- Todos los pathspecs se revisan **antes** de tocar cualquier archivo. Si uno no coincide con nada en `HEAD`, falla con código 1 (`pathspec 'missing.txt' did not match any file(s) known to git`) y ningún archivo cambia, ni siquiera los que coinciden con los otros pathspecs.
- Para cada archivo seleccionado: crea los directorios padres que falten, escribe el contenido del blob y ajusta los permisos a `0755` para el modo `100755` o `0644` para el modo `100644`.
- Nunca borra nada: los archivos que no están en `HEAD` (no registrados) se quedan como están.
- No imprime nada si todo sale bien.

Sin índice, esto es exactamente lo que hace `git restore <pathspec>` cuando el índice coincide con `HEAD`, que siempre es el caso en un repositorio escrito por `mygit`.

### Ejemplo

Después de dos commits (el segundo cambió `notes.txt` a `final`), el escenario descompone algunas cosas y lo restaura todo:

```sh
printf 'oops\n' > notes.txt
rm src/main.c
printf 'scratch\n' > scratch.txt
mygit restore .
ls
cat notes.txt src/main.c scratch.txt
```

```text
notes.txt
run.sh
scratch.txt
src
final
main
scratch
```

`notes.txt` regresa con el contenido del **último** commit, `src/main.c` se vuelve a crear y el no registrado `scratch.txt` sobrevive.

### Casos límite

- Escribir un archivo no cambia los permisos de un archivo existente, así que usa `chmod` explícitamente: después de `chmod -x run.sh` o `chmod +x notes.txt`, `restore` debe dejar ambos como dice el tree.
- Vuelve a crear directorios borrados (`rm -r src` seguido de `restore src`).
- Un pathspec que nombra parte de un componente (`src/l`) es un error, pero `src/lib/` funciona.

### Cómo implementarlo

- Escribe `flatten(tree)`, que devuelva `ruta → (modo, id)`; `checkout` la usará con dos commits.
- Junta primero las rutas seleccionadas de todos los pathspecs, fallando con el primero que no coincida con nada; solo después escribe.
- Ajusta los [permisos](ref:chmod "Cambia los bits de permisos de un archivo") después de escribir cada archivo.

### Prueba local

```sh
sh harness/run.sh <<'EOF'
export GIT_AUTHOR_NAME='Ada Lovelace' GIT_AUTHOR_EMAIL='ada@example.com' GIT_AUTHOR_DATE='1700000000 +0000'
export GIT_COMMITTER_NAME='Ada Lovelace' GIT_COMMITTER_EMAIL='ada@example.com' GIT_COMMITTER_DATE='1700000000 +0000'
mygit init
mkdir -p src/lib
printf 'util\n' > src/lib/util.c
printf 'draft\n' > notes.txt
mygit commit -m 'First' > /dev/null
rm -r src
printf 'oops\n' > notes.txt
mygit restore src notes.txt
find src | sort
cat notes.txt
EOF
```

### Depuración

- **El contenido restaurado es del primer commit**: resolviste el primer commit de `main` o un id fijo en lugar de `HEAD`.
- **Cambiaron archivos aunque el comando falló**: valida todos los pathspecs antes de escribir.
- **`src/l` restauró `src/lib`**: compara componentes completos (`ruta == spec` o `ruta` empieza con `spec + "/"`).
- **No se restauró el permiso de ejecución**: ajusta los permisos explícitamente después de escribir.

### Criterios de aceptación

- ✅ `restore <archivo>` devuelve el contenido de `HEAD` (el último commit, no el primero).
- ✅ `restore` vuelve a crear un archivo borrado.
- ✅ Un pathspec de directorio restaura todos los archivos debajo de él y recrea los subdirectorios.
- ✅ `restore .` restaura todos los archivos registrados y deja en paz los no registrados.
- ✅ `restore` devuelve el permiso de ejecución a lo que registra el tree.
- ✅ Si algún pathspec no coincide con nada, `restore` falla con código 1 antes de tocar archivos.
- ✅ Un pathspec coincide con componentes completos de la ruta: `src/l` no coincide con `src/lib`.
- ✅ `restore` en un repositorio sin commits falla con código 1.
- ✅ `restore` sin pathspecs falla con código 1.
