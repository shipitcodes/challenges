## Recorre el historial

Cada commit conoce a sus padres, así que el historial es un grafo que puedes recorrer hacia atrás desde cualquier commit: un **grafo dirigido acíclico** (DAG). Las ramas solo son puntos de entrada a ese grafo. En esta etapa imprimes ese recorrido como lo hace [`git log`](https://git-scm.com/docs/git-log "Muestra el historial de commits"), empezando en `HEAD` o en cualquier nombre que entienda `rev-parse`.

### Modelo mental

```mermaid
---
title: log sigue al primer padre
---
flowchart RL
  merge["7b3a8ef Merge side work"] -->|primer padre| main["49f5b5a Main work"]
  merge -.->|segundo padre| side["47a703b Side work"]
  main --> base["bd47358 Base"]
  side --> base
```

Un commit de merge tiene dos (o más) padres. `git log` real muestra todos los commits alcanzables ordenados por fecha, lo que requiere una cola de prioridad y reglas de desempate. `mygit log` hace el recorrido más simple y totalmente determinista de `git log --first-parent`: desde el commit inicial, lo imprime y pasa a su **primer** padre, hasta llegar a un commit sin padres. La rama lateral (`Side work` arriba) no se imprime; el commit de merge sigue listando ambos padres.

### Formato de salida

`mygit log` imprime exactamente lo que imprime `git log --first-parent --date=raw`. Para cada commit:

```text
commit <id de 40 hex>
Merge: <primeros 7 hex de cada padre, separados por espacios>     (solo en commits de merge)
Author: <nombre del autor> <<email del autor>>
Date:   <fecha del autor, tal como está guardada>

    <línea 1 del mensaje>
    <línea 2 del mensaje>
```

- `Date:` va seguido de **tres** espacios y muestra la fecha del **autor** tal como está en el commit (`1700000300 +0000`), no la del committer.
- Cada línea del mensaje lleva cuatro espacios de sangría, incluidas las líneas vacías dentro del mensaje (quedan como cuatro espacios). El salto final del mensaje no produce una línea extra.
- Los commits se separan con una línea vacía; después del último no hay línea vacía.

### El contrato: `mygit log [<nombre>]`

- Sin argumentos empieza en `HEAD`. En una rama sin commits falla con código 1 (`your current branch 'main' does not have any commits yet`).
- Con `<nombre>` empieza en `rev-parse <nombre>`: un nombre de rama, `refs/heads/…`, `HEAD` o un id de commit completo.
- Errores (código 1): un nombre desconocido o un objeto que no es commit.

### Ejemplos

Tres commits hechos con `mygit commit` en fechas crecientes:

```text
commit c7d84d43a1664b33b5e0489f4472fea01e9ce4b8
Author: Ada Lovelace <ada@example.com>
Date:   1700000200 +0000

    Third

commit d52ad75ecbe06f96dc80b4dfd586f674dd135f9c
Author: Ada Lovelace <ada@example.com>
Date:   1700000100 +0000

    Second

commit 20a714e8b1939bd75d5019f2055abd46aa199fb3
Author: Ada Lovelace <ada@example.com>
Date:   1700000000 +0000

    First
```

El merge del diagrama (hecho con `commit-tree -p "$main" -p "$side"` y `update-ref`):

```text
commit 7b3a8ef4b91b3d18a3b82aca2f5f0e7e31643620
Merge: 49f5b5a 47a703b
Author: Ada Lovelace <ada@example.com>
Date:   1700000300 +0000

    Merge side work

commit 49f5b5a78211383655cd676e9bb164a036d1984a
Author: Ada Lovelace <ada@example.com>
Date:   1700000100 +0000

    Main work

commit bd47358083de2feb6c25e38c088d7d8f5c3db918
Author: Ada Lovelace <ada@example.com>
Date:   1700000000 +0000

    Base
```

Una prueba incluye tres commits escritos por Git real, con distintos autores, zonas horarias y un mensaje con cuerpo, y espera que tu log coincida con el de Git.

### Por qué fechas crudas

Git normalmente muestra fechas como `Tue Nov 14 22:13:20 2023 +0000`. Producirlas requiere aritmética de calendario y manejo de zonas horarias que cambian entre lenguajes y no tienen nada que ver con el modelo de datos de Git, así que este proyecto usa la forma `--date=raw` de Git: la marca de tiempo exactamente como está guardada en el commit.

### Cómo implementarlo

- Interpreta los encabezados del commit en el tree, la lista de padres y la línea del autor; el mensaje es todo lo que sigue a la primera línea vacía.
- Divide la línea del autor en su **último** `>`: antes queda `nombre <email>`, después la fecha.
- Usa un ciclo, no recursión: los historiales pueden ser largos.

### Prueba local

```sh
sh harness/run.sh <<'EOF'
export GIT_AUTHOR_NAME='Ada Lovelace' GIT_AUTHOR_EMAIL='ada@example.com' GIT_AUTHOR_DATE='1700000000 +0000'
export GIT_COMMITTER_NAME='Ada Lovelace' GIT_COMMITTER_EMAIL='ada@example.com' GIT_COMMITTER_DATE='1700000000 +0000'
mygit init
printf 'one\n' > file.txt
mygit commit -m 'First' > /dev/null
printf 'two\n' > file.txt
mygit commit -m 'Add greeting

Explain why the greeting matters.' > /dev/null
mygit log
EOF
```

Con Git instalado, compara con `git log --first-parent --date=raw` en el mismo repositorio.

### Depuración

- **`Date:  ` con dos espacios**: Git lo alinea con `Author:`; usa tres.
- **Aparece el committer**: `Author:` y `Date:` salen ambos de la línea `author`.
- **Línea vacía del mensaje impresa sin espacios**: aplica sangría a todas las líneas, incluso a las vacías.
- **Aparecen commits de la rama lateral**: sigue solo al primer padre.
- **Línea vacía de más al final**: imprime el separador antes de cada entrada excepto la primera.

### Criterios de aceptación

- ✅ `log` imprime las líneas `commit`, `Author` y `Date`, una línea vacía y el mensaje con sangría.
- ✅ `log` recorre los padres desde `HEAD` hasta la raíz, del más nuevo al más viejo, con una línea vacía entre entradas.
- ✅ `log <nombre>` empieza en esa rama o id de commit en lugar de `HEAD`.
- ✅ `Author` y `Date` muestran la identidad y la fecha del autor, no las del committer.
- ✅ Un commit de merge muestra una línea `Merge:` con padres de 7 hex y `log` sigue solo al primer padre.
- ✅ Cada línea del mensaje, incluida la vacía, lleva cuatro espacios de sangría.
- ✅ `log` lee un historial de tres commits escrito por Git real.
- ✅ `log` en una rama sin commits falla con código 1.
