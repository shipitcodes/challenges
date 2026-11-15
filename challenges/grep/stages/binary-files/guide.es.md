## Archivos binarios

`mygrep -r` ya recorre árboles completos, y en un árbol real hay imágenes,
binarios compilados y bases de datos. Imprimir sus "líneas" llenaría la terminal
de basura. Como GNU grep, `mygrep` detecta los archivos binarios y, en lugar de
sus líneas, imprime un aviso.

### Modelo mental: decidir antes de imprimir

Un archivo de texto casi nunca contiene el byte 0 (NUL); un binario casi
siempre lo tiene cerca del principio. La regla mira solo un **prefijo de tamaño
fijo**, para que la decisión se tome antes de imprimir nada y sin leer el
archivo completo:

```mermaid
---
title: Decisión de binario por entrada
---
flowchart LR
  open[Abrir la entrada] --> peek[Mirar los primeros 8192 bytes sin consumirlos]
  peek --> nul{¿Hay un byte 0?}
  nul -- no --> text[Texto: todo igual que antes]
  nul -- sí --> bin[Binario: líneas ocultas]
  bin --> sel{¿Primera línea seleccionada?}
  sel -- sí --> notice[Aviso en stderr y dejar de leer]
  sel -- no --> nothing[Nada]
```

GNU grep mira una ventana más grande, que depende de su implementación, y
además reacciona a los NUL que encuentra más adelante; desde la versión 3.5 su
aviso va a stderr. `mygrep` fija la ventana en 8192 bytes para que el resultado
sea siempre el mismo.

### Bytes, escapes y notación

En los escenarios, `printf 'x\000TODO\n'` crea un archivo de siete bytes: `x`,
el byte 0, `T`, `O`, `D`, `O` y el salto. `\000` es la notación octal de
`printf`; el archivo contiene el byte 0, no la barra ni los ceros. En el JSON de
las pruebas verás `\\000`, porque ahí la barra invertida también se escapa.

### El contrato de esta etapa

- **Entrada binaria:** aquella en la que aparece un byte 0 entre sus primeros
  8192 bytes (los bytes de las posiciones 0 a 8191), o en toda la entrada si es
  más corta. Se aplica a archivos, a archivos encontrados con `-r` y a stdin.
- **Modo normal** (sin `-c`, `-l` ni `-q`): las líneas de una entrada binaria
  nunca se imprimen. En la primera línea seleccionada, escribe en stderr
  exactamente `mygrep: NOMBRE: binary file matches` y deja de leer esa entrada.
  Si no se selecciona ninguna línea, no hay aviso.
- **El aviso no es un error:** la línea cuenta como seleccionada (código 0 si no
  hay errores), y `-s` no lo oculta.
- **`-c`, `-l` y `-q`** funcionan igual que con texto: el NUL es un byte más y
  las líneas se siguen separando por `\n`.
- **`-v`** usa el mismo aviso: si hay alguna línea que no coincide, se avisa.
- **Un NUL después del byte 8191** no convierte la entrada en binaria: es texto y
  sus líneas se imprimen como siempre.

### Ejemplos

```sh
printf 'TODO texto\n' > a.txt
printf '\000\001TODO\n' > b.bin
printf 'TODO otro\n' > c.txt
mygrep -n TODO a.txt b.bin c.txt 2>err.txt
cat err.txt
```

```text
a.txt:1:TODO texto
c.txt:1:TODO otro
mygrep: b.bin: binary file matches
```

El NUL aparece después de una línea que coincide, pero dentro de la ventana:
no se imprime ninguna línea.

```sh
printf 'TODO primero\n\000\nTODO despues\n' > mixto.dat
mygrep TODO mixto.dat 2>err.txt
cat err.txt
```

```text
mygrep: mixto.dat: binary file matches
```

El borde de la ventana: 1023 líneas `relleno` ocupan 8184 bytes, así que el NUL
de `dentro.log` cae en la posición 8191 y el de `fuera.log` en la 8192.

```sh
yes 'relleno' | head -n 1023 > dentro.log
printf 'abcdefg\000\nTODO\n' >> dentro.log
yes 'relleno' | head -n 1023 > fuera.log
printf 'abcdefgh\000\nTODO\n' >> fuera.log
mygrep TODO dentro.log fuera.log 2>err.txt
cat err.txt
```

```text
fuera.log:TODO
mygrep: dentro.log: binary file matches
```

### Cómo implementarlo

1. Antes de leer líneas, obtén hasta 8192 bytes de la entrada **sin perderlos**:
   esos mismos bytes son el principio de la primera línea.
   - Go: crea el `bufio.Reader` con un búfer mayor (por ejemplo 64 KiB) y usa
     `Peek(8192)`; con entradas cortas devuelve menos bytes junto con `io.EOF`.
   - Python: `head = f.read(8192)` lee hasta 8192 bytes o hasta el final; luego
     procesa `head` y continúa con el resto, uniendo la línea que quedó partida
     en el borde. No uses `peek()`: con tuberías puede devolver menos bytes de
     los que hay.
   - Zig: con un búfer de lectura de 64 KiB, `peek(8192)` devuelve
     `error.EndOfStream` si la entrada es más corta; en ese caso `buffered()`
     contiene todo lo que había.
2. Guarda "es binaria" para esa entrada y consúltalo solo en el modo normal.
3. Escribe el aviso como mensaje propio (no como error de archivo), para que `-s`
   no lo oculte y no cambie el código.

### Pruébalo en local

```sh
cat > s11.sh <<'EOF'
printf 'a\000b\n' | mygrep a 2>err.txt
cat err.txt
printf 'a\000\nTODO\nTODO\n' | mygrep -c TODO
EOF
sh harness/run.sh < s11.sh
```

Esperado: `mygrep: (standard input): binary file matches` y `2`.

### Si una prueba falla

- **Se imprime `TODO primero` antes del aviso:** decides línea por línea; la
  decisión se toma con los primeros 8192 bytes antes de imprimir.
- **`fuera.log` también avisa:** tu ventana es mayor o miras todo el archivo; son
  exactamente los bytes 0 a 8191.
- **El aviso sale en stdout** o con otro texto: va a stderr y su texto es fijo.
- **`-c` da 0 o `-l` no lista el binario:** esos modos no cambian con binarios.
- **El código es 2:** el aviso no es un error.
- **Falta la primera línea de un archivo de texto grande:** perdiste los bytes que
  miraste; deben seguir disponibles para la lectura de líneas.

### Criterios de aceptación

- `binary-match-message`: archivo con NUL y coincidencia: sin líneas, aviso
  exacto en stderr y código 0.
- `binary-without-match`: binario sin coincidencias: sin aviso y código 1.
- `text-and-binary-files`: los textos imprimen sus líneas y el binario solo
  avisa.
- `nul-after-matching-line`: un NUL posterior dentro de la ventana también
  cuenta.
- `window-is-first-8192-bytes`: NUL en la posición 8191 sí, en la 8192 no.
- `count-and-list-ignore-binary-mode`: `-c` y `-l` funcionan igual con binarios.
- `quiet-binary`: `-q` sobre un binario no imprime el aviso.
- `binary-stdin`: stdin binario se reporta como `(standard input)`.
- `inverted-binary`: `-v` también usa el aviso.
- `silent-keeps-binary-message`: `-s` no oculta el aviso.
- `binary-in-recursive-search`: `-r` imprime los textos y avisa por cada binario.
