## Escribe el directorio de trabajo

Ya guardas blobs (`hash-object -w`), codificas trees (`mktree`) y los lees (`ls-tree`). Júntalos: [`write-tree`](https://git-scm.com/docs/git-write-tree "Crea un objeto tree a partir del índice actual") toma una **foto** de todo el directorio de trabajo, escribe un blob por cada archivo y un tree por cada directorio, e imprime el id del tree raíz. Ese id nombra el estado exacto de cada archivo, así que dos directorios idénticos siempre reciben el mismo id.

### Modelo mental

```mermaid
---
title: write-tree trabaja de abajo hacia arriba
---
flowchart BT
  util["src/lib/util.c → blob"] --> lib["src/lib → tree"]
  main["src/main.c → blob"] --> src["src → tree"]
  lib --> src
  readme["README.md → blob"] --> root["tree raíz → id impreso"]
  src --> root
```

El tree de un directorio solo se puede escribir cuando conoces los ids de todo lo que contiene, así que el recorrido es recursivo: primero los hijos, luego el directorio. Cada nivel es exactamente lo que `mktree` ya codifica: entradas con modo, nombre e id, ordenadas como lo hace Git.

### Sin área de preparación: una simplificación explícita

`git write-tree` real no lee el directorio de trabajo. Escribe el tree del **índice** (el área de preparación que llena `git add`). Este proyecto no tiene índice, así que `mygit write-tree` se comporta como `git add -A` seguido de `git write-tree`: toma la foto de todo lo que hay en el directorio de trabajo. Los objetos e ids resultantes son los mismos que Git produciría para esos archivos.

### El contrato: `mygit write-tree`

- No recibe argumentos y necesita `./.git`.
- Recorre el directorio actual de forma recursiva y omite la entrada llamada `.git` en la raíz.
- Un archivo normal se convierte en blob. Su modo es `100755` si tiene permiso de ejecución para el dueño; si no, `100644`.
- Un directorio se convierte en subárbol (modo `40000`). Un directorio sin archivos dentro (aunque sea a través de directorios vacíos anidados) **no produce entrada**, igual que en Git, que no registra directorios vacíos.
- Los archivos ocultos como `.env` se incluyen: no hay soporte de `.gitignore`.
- Solo se admiten archivos normales y directorios; los enlaces simbólicos y otros tipos de archivo quedan fuera de este proyecto.
- Escribe todos los blobs y trees, e imprime el id del tree raíz y `\n`. Un directorio de trabajo vacío da el tree vacío `4b825dc642cb6eb9a060e54bf8d69288fbee4904`.
- Fuera de un repositorio falla con código 1.

### Ejemplos

```sh
mygit init
printf '# App\n' > README.md
mkdir -p src/lib
printf 'int main;\n' > src/main.c
printf 'int util;\n' > src/lib/util.c
t=$(mygit write-tree)
echo "$t"
mygit ls-tree "$t"
mygit ls-tree -r "$t"
```

```text
Initialized empty Git repository in .git/
7fd50af2a3e8d93c165573d70671a9ed41492e41
100644 blob 95f541a31a59581a0805203467c33f6baf1df983	README.md
040000 tree 8c627bfdc11ed629a83d23edd80d0f2bed3893b2	src
100644 blob 95f541a31a59581a0805203467c33f6baf1df983	README.md
100644 blob 79f98fba4fb8b030c1b5001511229e38a70eb931	src/lib/util.c
100644 blob f7fb5910a6050ac2cd2cc4563a8651c523a2c526	src/main.c
```

La regla de orden de `mktree` aplica en cada nivel. Con un directorio `foo` junto a `foo.txt`, `foo-bar` y `foo0`:

```text
100644 blob 00750edc07d6415dcc07ae0351e9397b0222b7ba	foo-bar
100644 blob 0cfbf08886fca9a91cb753ec8734c84fcbe52c9f	foo.txt
040000 tree 345e8d6df14750e35468d65f7c5914663841352b	foo
100644 blob b8626c4cff2849624fb67f87cd0ad72b163671ad	foo0
```

### El direccionamiento por contenido en acción

- Dos archivos con contenido idéntico (`a.txt` y `copy/a.txt`) comparten **un** solo objeto blob.
- Ejecutar `write-tree` dos veces sin cambios da el mismo id y no escribe nada nuevo.
- Después de editar un archivo el id raíz cambia, y el tree anterior sigue en el almacén: los objetos nunca se modifican ni se borran.

### Cómo implementarlo

- [Lista un directorio](ref:read-dir "Lista las entradas de un directorio") y trata cada entrada según su tipo; el orden del listado no importa porque ordenas las entradas.
- Lee los [bits de permisos](ref:file-mode "Metadatos del archivo con los bits de permisos de Unix") de cada archivo: la ejecución del dueño es `0o100`.
- Devuelve "sin entrada" para un directorio cuyo tree quedaría vacío y deja que quien llama lo omita; solo el tree raíz se escribe siempre.
- Reutiliza tu codificador de trees de `mktree` y tu escritor de objetos.

### Prueba local

```sh
sh harness/run.sh <<'EOF'
mygit init
mkdir -p src empty
printf 'x\n' > src/x.txt
printf '#!/bin/sh\n' > run.sh
chmod +x run.sh
t=$(mygit write-tree)
mygit ls-tree -r "$t"
EOF
```

Con Git instalado, ejecuta `git add -A && git write-tree` en una copia del mismo directorio y compara los ids.

### Depuración

- **El id raíz difiere pero los subárboles coinciden**: orden en la raíz (los directorios se ordenan como `nombre/`).
- **Entrada de más**: incluiste `.git`, o un directorio vacío produjo una entrada de tree vacío.
- **`100644` para un ejecutable**: revisaste el bit de permiso equivocado o los bits de grupo/otros.
- **Id distinto en cada ejecución**: incluiste fechas u orden del listado en algún lado.

### Criterios de aceptación

- ✅ `write-tree` guarda el blob y el tree raíz e imprime el id del tree.
- ✅ Los directorios anidados se convierten en subárboles, con los mismos ids que Git.
- ✅ Los directorios se ordenan como `nombre/` entre los archivos (`foo-bar`, `foo.txt`, `foo`, `foo0`).
- ✅ Los archivos con permiso de ejecución del dueño reciben `100755`; el resto `100644`.
- ✅ Los archivos ocultos se incluyen; el directorio `.git` nunca.
- ✅ Los directorios vacíos, incluso anidados, no producen entrada.
- ✅ Un directorio de trabajo vacío da el tree vacío `4b825dc…`.
- ✅ Dos archivos con contenido idéntico comparten un solo objeto blob.
- ✅ Los mismos archivos dan el mismo id; tras un cambio el id cambia y los objetos viejos se quedan.
- ✅ `write-tree` funciona dentro de un repositorio y falla con código 1 en un directorio sin `.git`.
