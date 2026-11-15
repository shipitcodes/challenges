## Lectura en flujo

`mygrep` ya hace todo lo que promete grep para archivos de prueba pequeños.
Ahora le pides lo que hace que grep sirva en el mundo real: archivos con cientos
de miles de líneas, líneas de un megabyte, entradas que **nunca terminan** y
tuberías donde el comando siguiente deja de leer antes de tiempo.

### Modelo mental: memoria acotada, respuesta temprana

Un filtro en flujo solo guarda la línea que está procesando (y la ventana de
8192 bytes de la etapa de binarios). Así su memoria no depende del tamaño de la
entrada, y la salida aparece mientras la entrada sigue llegando.

```mermaid
---
title: Tres formas de terminar en una tubería
---
flowchart LR
  yes[yes] --> grep[mygrep]
  grep --> head[head -n 3]
  grep -.->|"-q o -l: ya sé la respuesta"| stop1[Termina]
  head -.->|"cerró la tubería"| stop2[La siguiente escritura falla: termina]
  yes -.->|"fin de la entrada"| stop3[Termina al leer todo]
```

`yes` escribe la misma línea para siempre. `yes 'y' | mygrep -q y` solo termina
si `mygrep` deja de leer en cuanto encuentra la primera línea. Si primero lees
toda la entrada (`read()`, `ReadAll`, `readAllAlloc`), esperarás para siempre.

Cuando el siguiente comando cierra la tubería (`head -n 3` ya tiene sus tres
líneas), la próxima escritura de `mygrep` falla con
[EPIPE o la señal SIGPIPE](https://man7.org/linux/man-pages/man7/pipe.7.html "Escribir en una tubería sin lector produce la señal SIGPIPE o el error EPIPE").
Lo correcto es terminar. El código de salida de `mygrep` en ese caso no importa:
el shell usa el del último comando de la tubería.

### El contrato de esta etapa

- **Sin límite de tamaño:** archivos grandes y líneas de cualquier longitud se
  procesan completos. Una línea de 1 000 003 bytes se imprime entera.
- **Sin cargar toda la entrada:** con `-q` y `-l`, una entrada infinita termina en
  cuanto se conoce la respuesta (`-l` deja de leer esa entrada tras su primera
  línea seleccionada).
- **Tubería cerrada:** si la escritura en stdout falla porque el lector se fue,
  `mygrep` termina sin quedarse leyendo.
- **Salida completa:** todo lo que se selecciona llega al lector, incluida la
  última línea; vacía el búfer al terminar.
- **Números exactos:** `-n` y `-c` cuentan bien aunque las líneas crucen los
  bordes de tus bloques de lectura.
- Cada prueba de esta etapa tiene 20 segundos; las entradas grandes están
  pensadas para pasar con holgura en cualquiera de los tres lenguajes.

### Ejemplos

```sh
yes 'linea de relleno' | head -n 50000 > grande.txt
printf 'aguja\n' >> grande.txt
yes 'linea de relleno' | head -n 50000 >> grande.txt
mygrep -c relleno grande.txt
mygrep -n aguja grande.txt
```

```text
100000
50001:aguja
```

Una línea de un megabyte (100 000 copias de `abcdefghij` sin saltos, más `FIN`):

```sh
yes 'abcdefghij' | head -n 100000 | tr -d '\n' > larga.txt
printf 'FIN\ncorta FIN\n' >> larga.txt
mygrep -c FIN larga.txt
echo "bytes=$(( $(mygrep FIN larga.txt | wc -c) ))"
```

```text
2
bytes=1000014
```

Entradas infinitas:

```sh
yes 'y' | mygrep -q y && echo "exit=0"
yes 'abc' | mygrep -n abc | head -n 3
```

```text
exit=0
1:abc
2:abc
3:abc
```

### Cómo implementarlo

- **Go:** `bufio.Scanner` tiene un límite de 64 KiB por línea y falla con
  `token too long`; usa `bufio.Reader` con `ReadBytes('\n')` o
  `ReadSlice` acumulando. Escribe con `bufio.Writer`
  ([salida con búfer](ref:buffered-output "Acumula escrituras pequeñas y las envía en bloques")).
  Si stdout es una tubería cerrada, el runtime termina el programa con SIGPIPE al
  escribir, que es lo que quieres
  ([tuberías rotas](ref:broken-pipe "Qué pasa al escribir en una tubería que nadie lee")).
- **Python:** `for line in f` y `readline()` no tienen límite de longitud y leen
  por bloques. Al cerrarse la tubería, la escritura lanza `BrokenPipeError`:
  atrápala y termina; para evitar un segundo error al cerrar, redirige stdout a
  `os.devnull` antes de salir. Si te preocupa la velocidad, la búsqueda de
  subcadenas (`in`) para patrones sin metacaracteres ayuda mucho.
- **Zig:** `takeDelimiterExclusive` falla con `error.StreamTooLong` si la línea
  no cabe en el búfer del lector; copia la línea con `streamDelimiterEnding` a un
  `std.Io.Writer.Allocating`, como en el fragmento de la primera etapa. Zig
  ignora SIGPIPE por defecto, así que la escritura devuelve un error: no lo
  descartes; termina.
- **En todos:** no acumules la entrada ni la salida completas; con `-q` termina
  en la primera línea seleccionada y con `-l` pasa a la siguiente entrada.

### Pruébalo en local

```sh
cat > s12.sh <<'EOF'
yes 'abc' | mygrep -l b
yes 'dato' | head -n 40000 | mygrep -n dato | tail -n 1
EOF
time sh harness/run.sh < s12.sh
```

Esperado: `(standard input)` y `40000:dato`, en pocos segundos.

### Si una prueba falla

- **Se agota el tiempo con `yes`:** lees toda la entrada antes de procesar, o
  `-q`/`-l` no dejan de leer.
- **`stops-when-reader-closes` agota el tiempo:** ignoras el error de escritura
  y sigues leyendo de `yes`.
- **`token too long`** o **`StreamTooLong`:** tu lector tiene un límite de
  línea.
- **`bytes=` es menor de lo esperado:** truncaste la línea larga o no vaciaste la
  salida.
- **El conteo es mayor que 100000:** partiste líneas en los bordes de tus
  bloques.
- **Todo pasa pero muy lento:** evita copiar la línea varias veces por byte y
  considera la búsqueda de subcadenas para patrones literales.

### Criterios de aceptación

- `large-file-count-and-number`: archivo de 100 001 líneas con conteo y número
  de línea exactos.
- `very-long-line`: una línea de 1 MB se imprime completa.
- `infinite-input-quiet`: `-q` termina con una entrada infinita.
- `infinite-input-list`: `-l` termina con una entrada infinita.
- `stops-when-reader-closes`: termina cuando el siguiente comando cierra la
  tubería.
- `large-stdin-to-pipe`: 40 000 líneas de stdin a una tubería sin perder la
  última.
- `redirected-stdin`: stdin redirigido desde un archivo grande.
- `many-empty-lines`: 100 000 líneas vacías.
- `chained-filters`: tres `mygrep` encadenados.
