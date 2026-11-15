## Salida a color

`mygrep` ya busca en archivos, árboles y flujos con tu propio motor. Para
terminar agregas lo que más se nota en una terminal: resaltar las coincidencias
con color, con las mismas secuencias que usa GNU grep, y saber cuándo **no**
usarlo.

### Modelo mental: bytes de control dentro de la salida

El color en una terminal son bytes normales que la terminal interpreta: una
**secuencia SGR** empieza con el byte ESC (27, `\033` en octal), sigue con `[`,
unos números y `m`. `ESC[01;31m` activa negritas en rojo y `ESC[m` vuelve a lo
normal. GNU grep agrega `ESC[K` (borrar hasta el final de la línea) después de
cada una, para que un fondo de color no se extienda
([códigos de consola](https://man7.org/linux/man-pages/man4/console_codes.4.html "Secuencias de control de la terminal: SGR para atributos y color, EL para borrar la línea")).

Si stdout no es una terminal (un archivo, una tubería), esos bytes estorban:
`--color=auto` colorea solo cuando stdout es una terminal
([isatty](https://man7.org/linux/man-pages/man3/isatty.3.html "Indica si un descriptor de archivo es una terminal")).
En las pruebas stdout nunca es una terminal.

### El contrato de esta etapa

- **`--color=always`:** colorea. **`--color=never`:** no colorea.
  **`--color=auto`** y **`--color`** sin valor: colorea solo si stdout es una
  terminal. **Sin la opción:** no colorea. `--colour` es un sinónimo. Cualquier
  otro valor es un error de uso (código 2).
- **Secuencias exactas** (ESC es el byte 27):

| Elemento          | Antes             | Después      |
| ----------------- | ----------------- | ------------ |
| coincidencia      | `ESC[01;31mESC[K` | `ESC[mESC[K` |
| nombre de archivo | `ESC[35mESC[K`    | `ESC[mESC[K` |
| número de línea   | `ESC[32mESC[K`    | `ESC[mESC[K` |
| separador `:`     | `ESC[36mESC[K`    | `ESC[mESC[K` |

- **Qué se resalta** en cada línea impresa: recorre la línea de izquierda a
  derecha. Desde la posición actual, busca la coincidencia que empieza **más a
  la izquierda**; entre las que empiezan ahí, la **más larga**. Si es vacía, no
  se resalta nada y se avanza un byte; si no, se resalta y se continúa justo
  después de ella. Las coincidencias no se solapan.
- **Anclas:** `^` solo coincide en la posición 0 de la línea y `$` solo al final,
  aunque la búsqueda continúe más adelante: `^a` sobre `aaa` resalta una sola
  `a`.
- **Varios `-e`:** se resaltan coincidencias de cualquiera de los patrones, con la
  misma regla.
- **`-i`:** se resalta el texto original, con su caja.
- **`-v`:** las líneas impresas no llevan resaltado (no tienen coincidencias),
  pero nombre, número y separadores sí llevan color.
- **`-c` y `-l`:** se colorean el nombre y el separador; el conteo va sin color.
  Sin nombre, la línea de `-c` es solo el número.
- **Sin color** en stderr: mensajes de error y aviso de binario se quedan igual.

En los escenarios, la salida pasa por `tr '\033' '~'` para que ESC se vea como
`~`. Una línea `hola mundo` con `mundo` resaltado se ve así:

```text
hola ~[01;31m~[Kmundo~[m~[K
```

### Ejemplos

```sh
printf 'uno\nTODO aqui\n' > a.txt
printf 'TODO\n' > b.txt
mygrep --color=always -n TODO a.txt b.txt | tr '\033' '~'
```

```text
~[35m~[Ka.txt~[m~[K~[36m~[K:~[m~[K~[32m~[K2~[m~[K~[36m~[K:~[m~[K~[01;31m~[KTODO~[m~[K aqui
~[35m~[Kb.txt~[m~[K~[36m~[K:~[m~[K~[32m~[K1~[m~[K~[36m~[K:~[m~[K~[01;31m~[KTODO~[m~[K
```

La coincidencia más larga entre las que empiezan más a la izquierda, y las
vacías sin resaltar:

```sh
printf 'abcd\n' | mygrep -E --color=always 'a|ab' | tr '\033' '~'
printf 'abxxc\n' | mygrep --color=always 'x*' | tr '\033' '~'
```

```text
~[01;31m~[Kab~[m~[Kcd
ab~[01;31m~[Kxx~[m~[Kc
```

### Cómo implementarlo

1. Agrega `--color` a tu analizador de opciones largas y decide una sola vez si
   hay color: `always`, o `auto` con stdout en una terminal
   ([¿es una terminal?](ref:is-terminal "Cómo saber si stdout es una terminal en tu lenguaje")).
2. Escribe una función "buscar desde la posición `p`" que devuelva el inicio y el
   final de la coincidencia más a la izquierda y más larga. Con tus conjuntos de
   posiciones, el final más largo es el **máximo** del conjunto; la primera
   posición de inicio con un conjunto no vacío es la más a la izquierda.
3. Arma la línea resaltada con el ciclo descrito en el contrato y reutiliza las
   funciones de prefijo para colorear nombre, número y separador.
4. Sin color, todo debe quedar byte a byte como en las etapas anteriores.

### Pruébalo en local

En una terminal, prueba con color real:

```sh
printf 'hola mundo\n' | ./.shipcode/mygrep --color=always mundo
```

(en Python: `python3 main.py --color=always mundo`). Y con el arnés:

```sh
cat > s13.sh <<'EOF'
printf 'aaaa a\n' | mygrep --color=always aa | tr '\033' '~'
printf 'hola\n' | mygrep --color=auto hola | tr '\033' '~'
EOF
sh harness/run.sh < s13.sh
```

Esperado: `~[01;31m~[Kaa~[m~[K~[01;31m~[Kaa~[m~[K a` y `hola`.

### Si una prueba falla

- **Falta `~[K`:** GNU grep escribe `ESC[K` después de cada secuencia.
- **`a|ab` resalta solo `a`:** tomas la primera alternativa que coincide; usa la
  más larga.
- **`^a` resalta las tres `a`:** el ancla mira la posición en la línea, no la
  posición donde continúa la búsqueda.
- **Aparecen `~[01;31m~[K~[m~[K` vacíos con `x*`:** no resaltes coincidencias
  vacías.
- **`auto` colorea en la prueba:** stdout no es una terminal en el sandbox;
  revisa tu detección.
- **`-v` resalta algo** o **`-c` colorea el número:** revisa la tabla de qué se
  colorea en cada modo.

### Criterios de aceptación

- `color-always-highlights-match`: `--color=always` resalta con las secuencias
  exactas.
- `every-match-in-line`: resalta todas las coincidencias de la línea.
- `filename-and-line-number-colors`: colorea nombre, número y separadores.
- `never-and-auto-print-plain-text`: `never`, `auto` sin terminal, `--color` solo
  y el valor por defecto no colorean.
- `ignore-case-keeps-original-text`: con `-i` resalta el texto original.
- `inverted-lines-are-not-highlighted`: con `-v` las líneas no llevan resaltado.
- `count-and-list-colors`: `-c` y `-l` colorean nombre y separador.
- `anchored-pattern-highlights-once`: `^a` y `a$` resaltan una sola vez.
- `empty-matches-are-not-highlighted`: las coincidencias vacías no se resaltan.
- `leftmost-longest-highlight`: resalta la coincidencia más a la izquierda y más
  larga.
- `non-overlapping-matches`: las coincidencias resaltadas no se solapan.
- `multiple-patterns-highlight`: resalta coincidencias de varios `-e`.
- `invalid-color-value`: un valor de `--color` desconocido es un error de uso.
- `color-in-pipelines`: la salida coloreada sigue siendo texto en una tubería;
  `auto` no colorea.
