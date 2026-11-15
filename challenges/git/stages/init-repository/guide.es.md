## Inicializa el repositorio

En este proyecto construyes `mygit`, un programa de línea de comandos que lee y escribe repositorios con **exactamente el mismo formato que Git**: los mismos objetos, los mismos ids SHA-1, los mismos bytes. Al final, `git log`, `git cat-file` y `git fsck` reales pueden abrir lo que escribe tu programa. El primer comando es el que crea un repositorio vacío: [`init`](https://git-scm.com/docs/git-init "Crea un repositorio de Git vacío o reinicializa uno existente").

### Cómo se ejecuta tu programa

Cada prueba es un pequeño **script POSIX `sh`** (un _escenario_). El arnés de tu starter (`harness/run.sh`, no lo modifiques) hace esto en cada prueba:

1. crea un directorio temporal vacío y lo convierte en el directorio actual;
2. pone tu programa en el `PATH` con el nombre `mygit`;
3. define `LC_ALL=C`, `TZ=UTC` y un `HOME` temporal, y borra toda variable de identidad `GIT_*`;
4. ejecuta el escenario con `sh -e` (se detiene en el primer comando que falla) y stdin `/dev/null`;
5. borra el directorio y termina con el código de salida del escenario.

La prueba compara byte por byte **todo el stdout** del escenario y su código de salida. Así que `mygit` es una CLI de verdad: recibe sus argumentos en [argv](ref:argv "Argumentos que recibe el proceso"), trabaja con archivos del directorio actual y cada invocación es un proceso nuevo. Nada se queda en memoria entre comandos: todo el estado vive en `.git/`.

Cuando un escenario espera un fallo, escribe `mygit … || echo "exit=$?"`: tu error no detiene el escenario y en la salida aparece `exit=1`.

### Convenciones de todo el proyecto

- La salida correcta va a stdout y cada línea termina en `\n`.
- **Errores**: una línea que empieza con `error: ` en stderr, nada más en stdout y código de salida `1`. El texto después de `error: ` es libre salvo que una guía diga otra cosa.
- `mygit` siempre trabaja sobre `./.git` del **directorio actual**. No busca `.git` en directorios superiores (Git real sí; este proyecto no lo necesita).
- Ejecutar `mygit` sin comando, o con un comando que no existe, es un error.

### Qué es un repositorio

Git necesita muy poco para reconocer un repositorio:

```mermaid
---
title: El directorio .git mínimo
---
flowchart TD
  git[".git/"] --> head["HEAD<br/>ref: refs/heads/main"]
  git --> objects["objects/<br/>(almacén direccionado por contenido)"]
  git --> refs["refs/"]
  refs --> heads["heads/<br/>(un archivo por rama)"]
```

- `objects/` guardará cada blob, tree y commit, con su hash como nombre.
- `refs/heads/` guardará las ramas: archivos de texto pequeños con un id de commit.
- `HEAD` indica en qué rama estás. En un repositorio nuevo apunta a `main`, una rama que todavía no existe (una rama _sin nacer_).

`git init` real también crea `config`, `description`, `hooks/` e `info/`. Son opcionales y Git real abre un repositorio sin ellos. `mygit init` crea **exactamente** las cinco entradas de este contrato y nada más.

### El contrato: `mygit init`

`mygit init` no recibe argumentos y:

1. crea `.git/`, `.git/objects/`, `.git/refs/` y `.git/refs/heads/` si faltan;
2. escribe `.git/HEAD` con el contenido `ref: refs/heads/main\n` **solo si no existe**;
3. imprime `Initialized empty Git repository in .git/` cuando `.git` no existía, o `Reinitialized existing Git repository in .git/` cuando ya existía. Reinicializar nunca sobrescribe `HEAD` ni toca los objetos.

No debe modificar archivos fuera de `.git`.

### Ejemplo

```sh
mygit init
find .git | sort
cat .git/HEAD
```

```text
Initialized empty Git repository in .git/
.git
.git/HEAD
.git/objects
.git/refs
.git/refs/heads
ref: refs/heads/main
```

Ejecutarlo otra vez en un repositorio cuyo `HEAD` cambió a `ref: refs/heads/dev` imprime `Reinitialized existing Git repository in .git/` y deja `HEAD` como `ref: refs/heads/dev`.

Git real imprime la ruta absoluta del repositorio. `mygit` imprime `.git/` para que la salida no dependa del directorio temporal.

### Cómo implementarlo

- Despacha según el primer argumento y pasa el resto a una función por comando; agregarás un comando en casi todas las etapas.
- Decide entre "initialized" y "reinitialized" revisando si `.git` existía **antes** de crear nada.
- Crea directorios con la operación de tu lenguaje que "crea los padres y no falla si ya existe".
- Concentra el manejo de errores en un solo lugar: una función que imprime `error: …` en stderr y termina con `1`.

### Prueba local

Desde la raíz de tu proyecto (compila primero si tu track tiene una línea `build` en `shipcode.yml`):

```sh
sh harness/run.sh <<'EOF'
mygit init
find .git | sort
cat .git/HEAD
EOF
```

El starter sin terminar falla a propósito: responde a todo comando con `error: implementa el comando '…'` y código 1. Cuando tu salida coincida, ejecuta `shipcode test`; cuando pase, `shipcode submit`.

### Depuración

- **Salida vacía**: `mygit init` falló y `sh -e` detuvo el escenario. Revisa stderr.
- **Líneas de más en `find`**: creaste más de las cinco entradas (por ejemplo `config` o `refs/tags`).
- **HEAD sin salto final**: `cat` muestra el mismo texto pero los bytes difieren; escribe `ref: refs/heads/main\n`.
- **Falla la prueba de reinicialización**: sobrescribes `HEAD` siempre, o eliges el mensaje después de crear `.git`.

### Criterios de aceptación

- ✅ `init` crea exactamente `.git/HEAD`, `.git/objects`, `.git/refs` y `.git/refs/heads`, con `HEAD` apuntando a `main`.
- ✅ Un segundo `init` informa la reinicialización y conserva `HEAD` y los objetos existentes.
- ✅ `init` en un directorio con archivos no los toca.
- ✅ Un comando desconocido falla con `error:` en stderr y código 1, antes y después de `init`, sin crear `.git`.
- ✅ `mygit` sin comando falla de la misma forma.
