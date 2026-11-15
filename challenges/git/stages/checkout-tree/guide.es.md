## Checkout seguro

La última pieza: cambiar de lugar. [`git checkout`](https://git-scm.com/docs/git-checkout "Cambia de rama o separa HEAD, actualizando el directorio de trabajo") te lleva a otra rama o commit reescribiendo el directorio de trabajo para que coincida con su foto y apuntando `HEAD` al nuevo lugar. Ya tienes las partes (`resolve`, `flatten`, escribir archivos con modos desde `restore`). Lo nuevo es la **seguridad**: checkout nunca debe destruir trabajo que no esté guardado en ningún commit.

### Qué tiene que cambiar

Compara la foto en la que estás (`HEAD`, llámala **H**) con el destino (**T**), ruta por ruta. Solo cambian las rutas donde difieren; todo lo demás, incluidos tus cambios locales en esos archivos y los archivos no registrados, se queda igual.

| H vs T para una ruta | Copia de trabajo de la ruta                   | Resultado                                     |
| -------------------- | --------------------------------------------- | --------------------------------------------- |
| iguales              | cualquiera                                    | sin tocar (los cambios locales sobreviven)    |
| distintas            | no existe                                     | tomar T (escribirla, o nada si T no la tiene) |
| distintas            | igual a H (contenido y modo)                  | tomar T: escribirla o borrarla                |
| distintas            | distinta de H, o no registrada (no está en H) | **conflicto**: abortar                        |

"Igual" compara el modo y el id del blob; para la copia de trabajo, calcula el hash del archivo como lo haría `hash-object` (sin escribirlo) y toma el modo de su permiso de ejecución. Es la regla que aplica Git real cuando el índice coincide con `HEAD`, incluidos dos casos que sorprenden y que las pruebas revisan: un cambio local que ya es igual a la versión del destino también bloquea (checkout solo confía en lo que está en commits), y un archivo que borraste localmente nunca bloquea.

```mermaid
---
title: La decisión para cada ruta que difiere entre H y T
---
flowchart TD
  p["la ruta difiere entre H y T"] --> exists{"¿existe el archivo de trabajo?"}
  exists -->|no| take["tomar T"]
  exists -->|sí| clean{"¿igual a H?"}
  clean -->|sí| take
  clean -->|"no, o no está en H"| conflict["conflicto: reportarlo"]
```

### El contrato: `mygit checkout <destino>`

1. **Destino**: si existe `.git/refs/heads/<destino>`, es una rama. Si no, debe ser el id completo de 40 hex de un commit existente (checkout separado). Cualquier otra cosa falla con código 1.
2. Si `<destino>` es la rama a la que ya apunta `HEAD`, imprime `Already on '<destino>'` y no cambia nada.
3. Calcula H (vacía si la rama actual no tiene commits) y T como trees aplanados, y el conjunto de rutas que difieren.
4. **Revisa antes de cambiar nada.** Para cada ruta en conflicto, en orden, imprime en stderr:

```text
error: your local changes to '<ruta>' would be overwritten by checkout
```

y termina con código 1. No cambia ningún archivo ni ninguna ref.

5. **Aplica**: primero borra los archivos que T no tiene, eliminando los directorios que queden vacíos (nunca la raíz del espacio de trabajo); después escribe los archivos que T tiene, con el contenido y los permisos de su modo, creando directorios.
6. **Mueve HEAD**: para una rama escribe `ref: refs/heads/<destino>\n` e imprime `Switched to branch '<destino>'`; para un id de commit escribe el id y `\n` e imprime `HEAD is now at <primeros 7 hex> <asunto>`.

### Ejemplo

`feature` cambió `app.txt`, borró `old/legacy.txt`, agregó `new.txt` y volvió ejecutable `run.sh`. Desde `feature`:

```sh
mygit checkout main
find . -path ./.git -prune -o -type f -print | sort
cat app.txt
cat .git/HEAD
```

```text
Switched to branch 'main'
./app.txt
./old/legacy.txt
./run.sh
./shared.txt
v1
ref: refs/heads/main
```

`new.txt` desapareció, `old/` regresó y `run.sh` ya no es ejecutable. Volver a `feature` elimina `old/` por completo, porque queda vacío.

Con trabajo sin guardar en un archivo que difiere entre las ramas:

```sh
printf 'unsaved work\n' > app.txt
mygit checkout main || echo "exit=$?"
cat .git/HEAD
cat app.txt
```

```text
exit=1
ref: refs/heads/feature
unsaved work
```

y stderr contiene `error: your local changes to 'app.txt' would be overwritten by checkout`.

### Todo el proyecto, de principio a fin

La última prueba usa todo lo que construiste: después de `checkout main`, `commit` avanza `main` (no `feature`), `log` muestra solo el historial de `main` y volver a `feature` trae de vuelta sus archivos. Si tienes Git instalado, pruébalo a mano en un directorio de prueba y luego ejecuta `git log`, `git fsck --strict` y `git status` sobre el resultado (ejecuta antes `git reset`: `mygit` no escribe el índice de Git, y sin él `git status` muestra cada archivo como preparado para borrarse y no registrado a la vez).

### Cómo implementarlo

- Junta los conflictos en una sola pasada sobre las rutas que difieren antes de escribir nada; eso hace que checkout sea atómico desde el punto de vista de quien lo usa.
- Reutiliza `flatten` y el escritor de archivos de `restore`.
- Después de borrar un archivo, sube por sus directorios padres y [elimínalos](ref:remove-dir "Elimina un directorio solo si está vacío") mientras estén vacíos.

### Prueba local

```sh
sh harness/run.sh <<'EOF'
export GIT_AUTHOR_NAME='Ada Lovelace' GIT_AUTHOR_EMAIL='ada@example.com' GIT_AUTHOR_DATE='1700000000 +0000'
export GIT_COMMITTER_NAME='Ada Lovelace' GIT_COMMITTER_EMAIL='ada@example.com' GIT_COMMITTER_DATE='1700000000 +0000'
mygit init
printf 'v1\n' > app.txt
mygit commit -m 'Main version' > /dev/null
mygit update-ref refs/heads/feature "$(mygit rev-parse HEAD)"
mygit symbolic-ref HEAD refs/heads/feature
printf 'v2\n' > app.txt
printf 'new\n' > new.txt
mygit commit -m 'Feature version' > /dev/null
mygit checkout main
ls
mygit checkout feature
ls
EOF
```

### Depuración

- **Cambiaron archivos aunque el comando falló**: escribiste mientras revisabas; junta primero los conflictos.
- **Desaparecieron archivos no registrados**: borraste rutas que no están en H; solo borra rutas que H tiene y T no.
- **Se perdieron cambios locales en archivos ajenos**: reescribiste todos los archivos de T en lugar de solo los que difieren.
- **Quedaron directorios vacíos**: elimina los padres después de borrar archivos.
- **No se actualizó el modo**: un cambio solo de modo (`100644` ↔ `100755`) también es una diferencia.

### Criterios de aceptación

- ✅ `checkout <rama>` reescribe los archivos al commit de esa rama, apunta `HEAD` a la rama e imprime `Switched to branch`.
- ✅ Los archivos que no están en el destino se borran y los directorios que quedan vacíos se eliminan.
- ✅ `checkout` ajusta el permiso de ejecución según el tree destino (`100644` ↔ `100755`).
- ✅ `checkout <id de commit>` separa `HEAD` e imprime `HEAD is now at <7 hex> <asunto>`.
- ✅ `checkout` de la rama actual imprime `Already on '<rama>'` y no cambia nada.
- ✅ Los cambios locales en archivos iguales en ambos commits, y los archivos no registrados, sobreviven al cambio.
- ✅ Si un archivo que difiere entre los commits tiene cambios locales, `checkout` falla con código 1 y no cambia nada.
- ✅ Un archivo no registrado donde el destino tiene un archivo bloquea el checkout.
- ✅ Un archivo editado localmente que el destino no tiene bloquea el checkout.
- ✅ Un cambio local que ya es igual a la versión del destino también bloquea el checkout.
- ✅ Un archivo borrado localmente no es un conflicto: `checkout` escribe la versión del destino.
- ✅ `checkout` de algo que no es rama ni commit falla con código 1.
- ✅ Después de `checkout`, `commit` avanza la rama activa y `log` muestra solo su historial.
