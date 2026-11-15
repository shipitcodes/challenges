## Crea commits

`write-tree` te da el id de una foto. Un **commit** convierte esa foto en historial: un objeto de texto pequeño que nombra un tree, el o los commits de los que viene, quién lo hizo, cuándo y por qué. [`git commit-tree`](https://git-scm.com/docs/git-commit-tree "Crea un objeto commit a partir de un tree y padres opcionales") crea exactamente ese objeto y nada más: no mueve ninguna rama (eso es la siguiente etapa).

### Modelo mental

```mermaid
---
title: Un commit apunta a una foto y a su pasado
---
flowchart LR
  c2["commit ce7bc02<br/>Second"] -->|tree| t2["tree a3424b7"]
  c2 -->|parent| c1["commit 82198e6<br/>First"]
  c1 -->|tree| t1["tree aaa96ce"]
  t2 --> b2["blob hello again"]
  t1 --> b1["blob hello"]
```

Como un commit contiene los ids de sus padres, y su propio id es el hash de ese contenido, cambiar cualquier cosa del pasado cambia todos los ids posteriores. Por eso el historial de Git delata cualquier alteración.

### Formato del commit

El contenido es texto plano: un encabezado por línea, una línea vacía y después el mensaje:

```text
tree <id del tree>
parent <id del padre>       (cero o más líneas, en el orden de -p)
author <nombre> <<email>> <fecha>
committer <nombre> <<email>> <fecha>

<mensaje>
```

Aplica el sobre de siempre (`commit <tamaño>\0`, SHA-1, zlib).

### Identidad y hora: deterministas por diseño

`mygit` lee la identidad y la hora **solo** de seis variables de entorno, las mismas que respeta Git real:

| Variable              | Ejemplo            |
| --------------------- | ------------------ |
| `GIT_AUTHOR_NAME`     | `Ada Lovelace`     |
| `GIT_AUTHOR_EMAIL`    | `ada@example.com`  |
| `GIT_AUTHOR_DATE`     | `1700000000 +0000` |
| `GIT_COMMITTER_NAME`  | `Ada Lovelace`     |
| `GIT_COMMITTER_EMAIL` | `ada@example.com`  |
| `GIT_COMMITTER_DATE`  | `1700000000 +0000` |

Las fechas usan el formato crudo de Git: segundos Unix, un espacio y un desfase `+HHMM` o `-HHMM`. Copia el valor **tal cual**: sin interpretarlo, sin reloj, sin archivo de configuración. Git real recurre a su configuración y a la hora actual; `mygit` no, así que el mismo escenario siempre produce los mismos ids. Si falta cualquiera de las seis variables, es un error. El **author** escribió el cambio; el **committer** lo registró (difieren después de un rebase o al aplicar el parche de otra persona).

Los escenarios las definen con `export` (léelas con el [acceso al entorno](ref:env "Lee una variable de entorno del proceso") de tu lenguaje):

```sh
export GIT_AUTHOR_NAME='Ada Lovelace' GIT_AUTHOR_EMAIL='ada@example.com' GIT_AUTHOR_DATE='1700000000 +0000'
export GIT_COMMITTER_NAME='Ada Lovelace' GIT_COMMITTER_EMAIL='ada@example.com' GIT_COMMITTER_DATE='1700000000 +0000'
```

### El contrato: `mygit commit-tree <tree> [-p <padre>]... -m <mensaje>`

- Primero va el id del tree; después `-p` y `-m`, cada uno seguido de su valor, en cualquier orden.
- `<tree>` debe ser un objeto **tree** existente. Cada `-p` debe ser un **commit** existente. Los padres conservan el orden de las opciones `-p`; invertirlos da otro commit.
- Exactamente un `-m`. El mensaje se guarda tal como llega, seguido de `\n` salvo que ya termine en uno. Un mensaje puede tener saltos de línea (asunto, línea vacía, cuerpo).
- Escribe el objeto commit e imprime su id y `\n`.
- `cat-file -p <commit>` imprime exactamente el contenido del commit (ya imprimes tal cual el contenido que no es tree); `-t` imprime `commit`.
- Errores (código 1, sin escribir el commit): falta una variable de identidad, el id del tree no es un tree, un padre no existe o no es un commit, o falta `-m`.

### Ejemplo

```sh
mygit init
printf 'hello\n' > hello.txt
t=$(mygit write-tree)
c=$(mygit commit-tree "$t" -m 'Initial commit')
mygit cat-file -p "$c"
```

```text
Initialized empty Git repository in .git/
tree aaa96ced2d9a1c8e72c56b253a0e2fe78393feb7
author Ada Lovelace <ada@example.com> 1700000000 +0000
committer Ada Lovelace <ada@example.com> 1700000000 +0000

Initial commit
```

Un segundo commit con `-p "$c1"`, después de cambiar el archivo y las fechas a `1700000100 +0000`:

```text
ce7bc02f345ab46616079b9e460ef8be22f55191
tree a3424b7ffd6239c4903761039739ac2f641d9ca0
parent 82198e678acfd96e9e07e8cda5b007f9a1f5b3e7
author Ada Lovelace <ada@example.com> 1700000100 +0000
committer Ada Lovelace <ada@example.com> 1700000100 +0000

Second
```

### Cómo implementarlo

- Interpreta los argumentos en un id de tree, una lista de padres y un mensaje antes de tocar el almacén.
- Valida todo (identidad, tipo del tree, tipo de los padres) **antes** de escribir el objeto.
- Arma el texto con `\n` explícitos; reutiliza tu escritor de objetos con el tipo `commit`.

### Prueba local

```sh
sh harness/run.sh <<'EOF'
export GIT_AUTHOR_NAME='Ada Lovelace' GIT_AUTHOR_EMAIL='ada@example.com' GIT_AUTHOR_DATE='1700000000 +0000'
export GIT_COMMITTER_NAME='Ada Lovelace' GIT_COMMITTER_EMAIL='ada@example.com' GIT_COMMITTER_DATE='1700000000 +0000'
mygit init
printf 'hello\n' > hello.txt
c=$(mygit commit-tree "$(mygit write-tree)" -m 'Initial commit')
echo "$c"
mygit cat-file -p "$c"
EOF
```

Con Git instalado y las mismas seis variables exportadas, `git commit-tree` sobre el mismo tree imprime el mismo id.

### Depuración

- **El contenido se ve bien pero el id difiere**: falta o sobra un `\n` (al final del mensaje, en la línea vacía previa), o hay espacios alrededor de `<email>`.
- **Author y committer intercambiados**: revisa qué variables alimentan cada línea.
- **Fechas con otro formato**: copia la variable tal cual, incluido el signo del desfase.
- **Se escribió un commit inválido antes de fallar**: valida primero, escribe al final.

### Criterios de aceptación

- ✅ `commit-tree` imprime el id de Git para un commit raíz; su tipo es `commit`.
- ✅ `cat-file -p` imprime el texto del commit: tree, author, committer, línea vacía y mensaje.
- ✅ `-p` agrega una línea `parent` después de la línea `tree`.
- ✅ Varias opciones `-p` conservan su orden; invertirlas cambia el id.
- ✅ Author y committer salen de sus propias variables; las fechas se copian tal cual (`-0600`, `+0530`).
- ✅ Un mensaje de varias líneas se guarda tal cual, con exactamente un salto final.
- ✅ El commit se guarda como objeto suelto junto a su tree y su blob.
- ✅ Sin `GIT_AUTHOR_NAME`, `commit-tree` falla con código 1 y no escribe ningún commit.
- ✅ El id de un blob en lugar de un tree falla con código 1.
- ✅ Un id en `-p` sin objeto falla con código 1.
- ✅ `commit-tree` sin `-m` falla con código 1.
