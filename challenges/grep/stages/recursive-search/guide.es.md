## Búsqueda recursiva

Ya tienes un grep completo para archivos sueltos. Con `-r`, `mygrep` recorre
directorios enteros, como `grep -r TODO src`. El reto no es recorrer, sino
hacerlo de forma **determinista**: el orden de salida debe ser siempre el
mismo.

### Modelo mental: profundidad primero, nombres ordenados

GNU grep recorre los directorios en el orden en que el sistema los entrega
([readdir](https://man7.org/linux/man-pages/man3/readdir.3.html "Lee las entradas de un directorio en un orden que depende del sistema de archivos")),
que depende del sistema de archivos. Por eso en scripts se ve
`grep -rl x . | sort`. `mygrep` fija una regla: en cada directorio, las entradas
se ordenan por sus **bytes** (como `ls` con `LC_ALL=C`: las mayúsculas van antes
que las minúsculas) y se procesan en ese orden; un subdirectorio se recorre
completo **en el momento en que aparece**, antes de pasar a la entrada
siguiente.

```mermaid
---
title: Orden de visita de mygrep -rl x t
---
flowchart TD
  t["t/"] --> B["1. t/B.txt"]
  t --> a["t/a/"]
  a --> z["2. t/a/z.txt"]
  t --> ac["3. t/a-c.txt"]
  t --> b["4. t/b.txt"]
```

Observa que `t/a/z.txt` va antes que `t/a-c.txt`: se compara el **nombre de la
entrada** (`a` contra `a-c.txt`, y el más corto gana por ser prefijo), no la
ruta completa. Si ordenaras rutas completas, `-` (byte 45) quedaría antes que
`/` (byte 47) y el orden cambiaría.

### El contrato de esta etapa

- **`-r` con un operando directorio:** busca en todos los archivos regulares que
  contiene, a cualquier profundidad, en el orden descrito. Se incluyen las
  entradas ocultas (las que empiezan con `.`).
- **`-r` con un operando archivo:** se busca como siempre.
- **`-r` sin operandos:** recorre el directorio actual. Los nombres no llevan
  `./`: `sub/dos.txt`, no `./sub/dos.txt`. Con el operando explícito `.`, sí:
  `./uno.txt`.
- **Nombres:** el operando, `/` y la ruta relativa dentro de él. Si el operando ya
  termina en `/` (`docs/`), no se agrega otra: `docs/a.txt`.
- **Prefijo:** los archivos encontrados dentro de un directorio siempre llevan
  `NOMBRE:` (salvo `-h`). Un único operando archivo con `-r` no lleva prefijo;
  con dos o más operandos, como siempre, sí.
- **Modos:** `-c` imprime una línea por archivo recorrido, también con 0; `-l`
  lista los que tienen coincidencias; `-n`, `-h`, `-i` y los demás funcionan
  igual que antes.
- **Errores:** un operando inexistente da
  `mygrep: NOMBRE: No such file or directory`, se continúa con los demás y el
  código final es 2. Un subdirectorio que no se puede leer se informa igual y se
  continúa (no se prueba).
- **Enlaces simbólicos y archivos especiales** encontrados durante el recorrido
  se omiten (no se siguen). No se prueban.
- **Sin `-r`,** un directorio sigue siendo el error `Is a directory`.
- Un árbol sin archivos no selecciona nada: código 1.

### Ejemplos

```sh
mkdir -p src/net
printf 'package main\n// TODO: flags\n' > src/main.go
printf '// TODO: timeouts\n' > src/net/http.go
printf 'nada\n' > src/util.go
mygrep -r TODO src
```

```text
src/main.go:// TODO: flags
src/net/http.go:// TODO: timeouts
```

```sh
mkdir -p d/sub
printf 'foo\nfoo\n' > d/a.txt
printf 'bar\n' > d/b.txt
printf 'Foo\n' > d/sub/c.txt
mygrep -rc foo d
mygrep -ril foo d
```

```text
d/a.txt:2
d/b.txt:0
d/sub/c.txt:0
d/a.txt
d/sub/c.txt
```

La salida de `-r` se encadena con otras herramientas:

```sh
mkdir -p repo/lib repo/bin
printf 'x\n' > repo/lib/a.c
printf 'x\n' > repo/bin/b.c
mygrep -rl x . | sort
```

```text
./repo/bin/b.c
./repo/lib/a.c
```

### Cómo implementarlo

1. Escribe una función recursiva que reciba la ruta para abrir y el nombre para
   mostrar. Lista el directorio
   ([leer un directorio](ref:read-dir "Devuelve las entradas de un directorio")),
   ordena los nombres por bytes y, para cada entrada: si es directorio, recursión;
   si es archivo regular, búsqueda; si es otra cosa, nada.
2. Usa el tipo de la entrada **sin seguir enlaces** (`lstat` o el tipo que trae
   la lectura del directorio).
3. Cuidado con los atajos de cada lenguaje: `os.ReadDir` en Go ya devuelve los
   nombres ordenados por bytes; `os.walk` en Python lista los archivos de un
   directorio antes de entrar en sus subdirectorios, lo que da otro orden; en
   Zig, `Dir.iterate` entrega el orden del sistema y tienes que ordenar con
   `std.mem.lessThan`.
4. Calcula el nombre a mostrar con la regla de `/` y el caso especial de "sin
   operandos".

### Pruébalo en local

```sh
cat > s10.sh <<'EOF'
mkdir -p t/a
printf 'x\n' > t/a/z.txt
printf 'x\n' > t/a-c.txt
printf 'x\n' > t/B.txt
printf 'x\n' > t/b.txt
mygrep -rl x t
EOF
sh harness/run.sh < s10.sh
```

Esperado: `t/B.txt`, `t/a/z.txt`, `t/a-c.txt`, `t/b.txt`.

### Si una prueba falla

- **`t/a-c.txt` sale antes que `t/a/z.txt`:** ordenaste rutas completas; ordena
  nombres dentro de cada directorio y entra en el subdirectorio al encontrarlo.
- **`t/b.txt` sale antes que `t/B.txt`:** usaste un orden que ignora mayúsculas o
  depende del idioma; compara bytes.
- **Faltan `.env` o `.config`:** no filtres las entradas ocultas.
- **Aparece `./` sin operandos** o **`docs//a.txt`:** revisa la regla de nombres.
- **`-rc` no imprime los ceros:** cada archivo recorrido tiene su línea.

### Criterios de aceptación

- `recursive-search-names-files`: `-r` recorre un directorio y antepone la ruta.
- `depth-first-byte-order`: profundidad primero con nombres ordenados por bytes.
- `no-operand-searches-current-directory`: `-r` sin argumentos recorre `.` sin
  `./`.
- `dot-operand-keeps-prefix`: `-r .` conserva el prefijo `./`.
- `hidden-files-are-included`: se recorren archivos y directorios ocultos.
- `file-operand-with-r`: `-r` sobre un solo archivo no antepone el nombre.
- `trailing-slash-operand`: un argumento terminado en `/` no duplica la barra.
- `recursive-count-and-list`: `-rc` cuenta cada archivo (también ceros) y `-ril`
  lista coincidencias.
- `combined-flags-ric`: el grupo `-ric` funciona.
- `recursive-no-filename-and-numbers`: `-rh` oculta rutas y `-rn` agrega números.
- `missing-operand-with-r`: un argumento inexistente se informa y se continúa.
- `empty-directory`: un árbol sin archivos sale con 1.
- `pipeline-with-sort`: la salida de `-r` se encadena con `sort` y con otro
  `mygrep`.
