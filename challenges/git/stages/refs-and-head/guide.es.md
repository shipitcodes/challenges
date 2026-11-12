## Refs y HEAD

Ya puedes crear commits, pero nadie recuerda ids de 40 caracteres. La solución es la **rama**, y es casi decepcionantemente simple: un archivo de texto en `.git/refs/heads/` que contiene un id de commit. `HEAD` es un archivo más que dice en qué rama estás. En esta etapa escribes ramas con [`update-ref`](https://git-scm.com/docs/git-update-ref "Actualiza de forma segura el commit al que apunta una ref"), lees y mueves `HEAD` con [`symbolic-ref`](https://git-scm.com/docs/git-symbolic-ref "Lee o cambia la rama a la que apunta HEAD") y conviertes nombres en ids con [`rev-parse`](https://git-scm.com/docs/git-rev-parse "Resuelve nombres de revisiones a ids de objeto").

### Modelo mental

```mermaid
---
title: De un nombre a un commit
---
flowchart LR
  head[".git/HEAD<br/>ref: refs/heads/main"] --> main[".git/refs/heads/main<br/>7e14cb5…"]
  main --> commit["commit 7e14cb5"]
  detached[".git/HEAD (separado)<br/>d757574…"] --> other["commit d757574"]
```

- **HEAD simbólico** (el caso normal): `.git/HEAD` contiene `ref: refs/heads/<rama>\n`. El commit actual es lo que contenga el archivo de esa rama.
- **Rama sin nacer**: justo después de `init`, `HEAD` apunta a `refs/heads/main`, pero ese archivo todavía no existe. No hay commit actual.
- **HEAD separado** (_detached_): `.git/HEAD` contiene directamente un id de commit y `\n`, sin rama de por medio.

Mover una rama nunca toca los objetos: reescribe un archivo de 41 bytes. Por eso crear una rama en Git es instantáneo.

### El contrato

**`mygit update-ref <ref> <id-de-commit>`**

- `<ref>` debe tener la forma `refs/heads/<nombre>`; `<nombre>` puede contener `/` (`feature/login` vive en `.git/refs/heads/feature/login`, creando el directorio).
- `<id-de-commit>` debe ser un **commit** existente (una rama nunca apunta a un tree ni a un blob).
- Escribe `<id-de-commit>\n` en `.git/<ref>`, reemplazando cualquier valor anterior. No imprime nada.
- Errores (código 1, sin crear ni cambiar la ref): el objeto no existe, no es un commit, o el nombre de la ref no está bajo `refs/heads/`.

**`mygit symbolic-ref HEAD [<ref>]`**

- Sin `<ref>`: imprime la ref a la que apunta `HEAD`, por ejemplo `refs/heads/main`. Con `HEAD` separado falla con código 1.
- Con `<ref>` (debe empezar con `refs/heads/`): escribe `ref: <ref>\n` en `.git/HEAD`. La rama no necesita existir todavía. No imprime nada.

**`mygit rev-parse <nombre>`** imprime un id de 40 hex y `\n`:

| `<nombre>`                    | Se resuelve a                                                              |
| ----------------------------- | -------------------------------------------------------------------------- |
| un id de 40 hex en minúsculas | el mismo id, tal cual (como Git, no revisa que exista)                     |
| `HEAD`                        | el commit de la rama a la que apunta `HEAD`, o el id de un `HEAD` separado |
| `refs/heads/<nombre>`         | el contenido de `.git/refs/heads/<nombre>`                                 |
| `<nombre>`                    | el contenido de `.git/refs/heads/<nombre>`                                 |

Falla con código 1 para un nombre desconocido y para `HEAD` en una rama sin nacer.

Desde ahora, los comandos que aceptan un nombre (`log`, `checkout`) lo resuelven con estas mismas reglas.

### Ejemplo

```sh
mygit update-ref refs/heads/main "$c1"
mygit rev-parse HEAD
mygit rev-parse main
mygit rev-parse refs/heads/main
mygit rev-parse "$c2"
```

```text
7e14cb55844a4eb93e30bc42f1ac08ad4247fb93
7e14cb55844a4eb93e30bc42f1ac08ad4247fb93
7e14cb55844a4eb93e30bc42f1ac08ad4247fb93
d7575740e5df434c0574fd0443dc28bd639896ec
```

Cambiar `HEAD` a una rama que no tiene commits:

```sh
mygit symbolic-ref HEAD refs/heads/dev
cat .git/HEAD
mygit symbolic-ref HEAD
mygit rev-parse HEAD || echo "exit=$?"
```

```text
ref: refs/heads/dev
refs/heads/dev
exit=1
```

### Lo que este proyecto deja fuera

Git real también tiene etiquetas (`refs/tags/`), ramas remotas, `packed-refs` (muchas refs en un solo archivo, creado por `git gc`), el reflog, ids abreviados y expresiones como `HEAD~1`. Ninguno hace falta aquí y `mygit` nunca los crea, así que sus repositorios se pueden leer con ambas herramientas. Si ejecutas `git gc` sobre un repositorio de `mygit`, Git empaqueta refs y objetos en formatos que `mygit` no lee.

### Cómo implementarlo

- Escribe ahora una función `resolve(nombre)`; `log` y `checkout` la usarán.
- Quita el salto de línea final al leer archivos de refs y `HEAD`; escríbelo siempre.
- Valida el tipo del objeto de `update-ref` con tu lector de objetos antes de escribir el archivo.

### Prueba local

```sh
sh harness/run.sh <<'EOF'
export GIT_AUTHOR_NAME='Ada Lovelace' GIT_AUTHOR_EMAIL='ada@example.com' GIT_AUTHOR_DATE='1700000000 +0000'
export GIT_COMMITTER_NAME='Ada Lovelace' GIT_COMMITTER_EMAIL='ada@example.com' GIT_COMMITTER_DATE='1700000000 +0000'
mygit init
printf 'v1\n' > file.txt
c=$(mygit commit-tree "$(mygit write-tree)" -m 'First')
mygit update-ref refs/heads/feature/login "$c"
cat .git/refs/heads/feature/login
mygit rev-parse feature/login
mygit symbolic-ref HEAD
EOF
```

### Depuración

- **`rev-parse HEAD` imprime `ref: refs/heads/main`**: devolviste el contenido de `HEAD` sin seguir la ref simbólica.
- **Falla la rama anidada**: crea los directorios padres del archivo de la ref.
- **`cat .git/refs/heads/main` no tiene salto de línea**: escribe `<id>\n`.
- **Un `update-ref` fallido dejó un archivo**: valida antes de escribir.

### Criterios de aceptación

- ✅ `update-ref` escribe el id del commit y un salto de línea en `.git/refs/heads/main`.
- ✅ `rev-parse` resuelve `HEAD`, un nombre de rama, un nombre de ref completo y un id completo.
- ✅ `symbolic-ref HEAD` imprime la ref de rama a la que apunta `HEAD`.
- ✅ Actualizar la rama otra vez la mueve; `HEAD` la sigue porque apunta a la rama.
- ✅ Los nombres de rama con `/` crean subdirectorios en `refs/heads`.
- ✅ `symbolic-ref HEAD refs/heads/dev` reescribe `HEAD`; luego `rev-parse HEAD` falla (rama sin commits).
- ✅ Un `HEAD` con un id se resuelve directamente; `symbolic-ref HEAD` entonces falla.
- ✅ `update-ref` con un id sin objeto falla con código 1 y no crea la ref.
- ✅ Una rama solo puede apuntar a un commit: el id de un tree falla con código 1.
- ✅ `rev-parse` de un nombre desconocido falla con código 1.
