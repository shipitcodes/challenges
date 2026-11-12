## El comando commit

Ya tienes todas las piezas de un commit: `write-tree` toma la foto, `commit-tree` la registra, `update-ref` mueve la rama y `HEAD` te dice cuál rama. [`git commit`](https://git-scm.com/docs/git-commit "Registra una foto del proyecto y avanza la rama actual") es esos pasos de bajo nivel en un solo comando. Construye `mygit commit -m` con ellos.

### Modelo mental

```mermaid
---
title: Qué hace mygit commit
---
flowchart TD
  wt["write-tree: foto del directorio de trabajo"] --> parent{"¿HEAD se resuelve a un commit?"}
  parent -->|sí| same{"¿mismo tree que ese commit?"}
  same -->|sí| stop["error: nada que registrar"]
  same -->|no| child["commit-tree con -p padre"]
  parent -->|no, rama sin nacer| root["commit raíz (sin padre)"]
  child --> move["mover la rama a la que apunta HEAD<br/>(o HEAD mismo si está separado)"]
  root --> move
  move --> print["imprimir la línea de resumen"]
```

### Sin área de preparación

`git commit` real registra el **índice**, que llenas con `git add`. `mygit` no tiene índice (revisa `write-tree`), así que `mygit commit -m <mensaje>` registra todo el directorio de trabajo: archivos nuevos, cambios y borrados entran juntos. Se comporta como `git add -A` seguido de `git commit --cleanup=verbatim -m <mensaje>` y produce los mismos ids de commit.

### El contrato: `mygit commit -m <mensaje>`

1. Toma la foto del directorio de trabajo exactamente como `write-tree`.
2. Encuentra el padre: con `HEAD` simbólico, el commit de esa rama si la rama existe (si no, es un **commit raíz**); con `HEAD` separado, el id que contiene `HEAD`.
3. Si hay padre y su tree es igual al nuevo, falla con código 1 (`nothing to commit, working tree clean`) sin cambiar nada. Un commit raíz de un directorio de trabajo vacío (el tree vacío) también falla.
4. Crea el commit con las variables de identidad y las reglas de mensaje de `commit-tree`, con el padre del paso 2 (o sin padre).
5. Mueve la rama a la que apunta `HEAD` (creando su archivo si hace falta), o escribe el nuevo id en `HEAD` si está separado.
6. Imprime una línea:

```text
[<rama> (root-commit) <primeros 7 hex>] <asunto>     para un commit raíz
[<rama> <primeros 7 hex>] <asunto>                   en otro caso
```

`<rama>` es el nombre de la ref sin `refs/heads/` (`main`, `feature/login`), o `detached HEAD`. `<asunto>` es la primera línea del mensaje. Es la primera línea que imprime `git commit`; las líneas de resumen adicionales de Git no forman parte del contrato.

`-m <mensaje>` es obligatorio y debe ser la única opción. Los errores terminan con código 1.

### Ejemplo

```sh
mygit init
printf 'hello\n' > hello.txt
mkdir docs
printf '# Docs\n' > docs/index.md
mygit commit -m 'Initial commit'
cat .git/refs/heads/main
mygit cat-file -p "$(mygit rev-parse HEAD)"
```

```text
Initialized empty Git repository in .git/
[main (root-commit) 26fccfd] Initial commit
26fccfdc7859f3bb6a5ab43a34047513141e6f77
tree 410fdc7c774cd0d57a76b4ac567a51637549aa03
author Ada Lovelace <ada@example.com> 1700000000 +0000
committer Ada Lovelace <ada@example.com> 1700000000 +0000

Initial commit
```

(El escenario exporta primero las seis variables de identidad, como en las etapas anteriores.)

Con `HEAD` separado, el commit se escribe en `HEAD` y `main` se queda donde estaba:

```text
[main (root-commit) 6dd5861] On main
[detached HEAD 37eda61] Experiment
37eda61d06aa7d45131764cafe523d6a774bc08a
37eda61d06aa7d45131764cafe523d6a774bc08a
main unchanged
```

### Cómo implementarlo

- No ejecutes tus otros comandos como procesos: llama a las mismas funciones que usan (foto, armar commit, escribir ref).
- Decide una sola vez, a partir de `HEAD`, si es simbólico o separado, y usa esa decisión tanto para el padre como para lo que actualizas.
- La abreviatura siempre son los primeros 7 caracteres del id. (Git real solo la alarga cuando 7 caracteres son ambiguos, cosa que nunca ocurre en estas pruebas.)

### Prueba local

```sh
sh harness/run.sh <<'EOF'
export GIT_AUTHOR_NAME='Ada Lovelace' GIT_AUTHOR_EMAIL='ada@example.com' GIT_AUTHOR_DATE='1700000000 +0000'
export GIT_COMMITTER_NAME='Ada Lovelace' GIT_COMMITTER_EMAIL='ada@example.com' GIT_COMMITTER_DATE='1700000000 +0000'
mygit init
printf 'hello\n' > hello.txt
mygit commit -m 'Initial commit'
printf 'hello, world\n' > hello.txt
mygit commit -m 'Greet the world'
mygit commit -m 'Nothing changed' || echo "exit=$?"
EOF
```

Con Git instalado, el mismo escenario usando `git add -A && git commit -m …` imprime las mismas líneas de resumen.

### Depuración

- **El segundo commit no tiene línea `parent`**: leíste `HEAD` pero no lo seguiste hasta el archivo de la rama.
- **`main` se movió con un commit separado**: escribe el id en `HEAD`, no en una rama.
- **`[refs/heads/main …]`**: quita el prefijo `refs/heads/`.
- **Los archivos borrados siguen en el commit**: la foto debe salir del directorio actual, no del tree del padre.

### Criterios de aceptación

- ✅ `commit -m` toma la foto de los archivos, imprime `[main (root-commit) <7 hex>]` y crea `refs/heads/main`.
- ✅ El siguiente commit usa el commit de la rama actual como padre y mueve la rama.
- ✅ Cada commit registra todo el directorio de trabajo: archivos nuevos, cambiados y borrados.
- ✅ `commit` actualiza la rama a la que apunta `HEAD` e imprime su nombre corto.
- ✅ Con `HEAD` separado, el nuevo id se escribe en `HEAD` y ninguna rama se mueve.
- ✅ Hacer commit de un tree sin cambios falla con código 1 y no mueve la rama.
- ✅ Un primer commit con el directorio de trabajo vacío falla con código 1.
- ✅ `commit` sin `-m` falla con código 1.
