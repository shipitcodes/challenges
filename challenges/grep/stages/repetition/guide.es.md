## Repetición con *, + y ?

Tu motor ya entiende bytes, `.`, corchetes y anclas, y representa cada paso
como un conjunto de posiciones. Ahora agregas **repetición**: `*` en la
sintaxis básica, y la **sintaxis extendida** (`-E`) con `+` y `?`. Aquí es
donde los conjuntos de posiciones pagan: un átomo repetido puede terminar en
muchos lugares a la vez.

### Modelo mental: repetir es cerrar un conjunto

`b*` desde la posición `p` puede terminar en `p` (cero repeticiones), en
`p + 1` si hay una `b`, en `p + 2` si hay dos, y así. Calcúlalo como un
**cierre**: empieza con `{p}`, aplica el átomo a cada posición nueva y agrega lo
que salga, hasta que el conjunto deje de crecer.

```mermaid
---
title: ab*c sobre la línea abbc
---
flowchart LR
  s0["inicio {0}"] -->|a| s1["{1}"]
  s1 -->|"b* (cierre)"| s2["{1, 2, 3}"]
  s2 -->|c| s3["{4}: coincide"]
```

Con un conjunto no hace falta adivinar cuántas `b` tomar: se prueban todas a la
vez. Eso también resuelve casos donde una estrategia "tomar lo más posible y
nunca devolver" fallaría, como `^x=.*;$` sobre `x=1;y=2;`: `.*` puede terminar
antes o después del primer `;`, y solo una de esas opciones deja un `;` al
final.

### El contrato de esta etapa

- **`*`** (ambas sintaxis): cero o más repeticiones del **átomo anterior**: un
  byte, `.`, unos corchetes o un carácter escapado (`\.*`). `ab*c` es `a`,
  `b*`, `c`.
- **`-E` activa la sintaxis extendida.** Todo lo de la etapa anterior sigue
  igual, más:
  - `+`: una o más repeticiones del átomo anterior;
  - `?`: cero o una;
  - `\+` y `\?` son los caracteres literales `+` y `?`.
- **Sin `-E`**, `+` y `?` son caracteres normales: `a+b` busca el texto `a+b`.
- **`-E` y `-F` juntos** (en cualquier orden o grupo, como `-FE`) son un error de
  uso: código 2 y mensaje en stderr. Repetir la misma (`-E -E`) está bien.
- **Coincidencias vacías:** un patrón que acepta la cadena vacía (`z*`) coincide
  con cualquier línea.
- **Fuera del contrato** (no se prueban): cuantificadores apilados (`a**`,
  `a+?`), un cuantificador sin nada antes con `-E` (`*a`, `+a`) y las llaves
  `{n,m}`. En sintaxis básica, un `*` al inicio del patrón (o justo después del
  `^` inicial) es un `*` literal, como en grep.

### Ejemplos

```sh
printf 'ac\nabc\nabbbc\nadc\n' | mygrep 'ab*c'
```

```text
ac
abc
abbbc
```

```sh
printf 'a+b\naab\nab?\nab\n' > f.txt
mygrep 'a+b' f.txt
mygrep 'ab?' f.txt
```

```text
a+b
ab?
```

```sh
printf 'a+b\naab\nab\nb\n' | mygrep -E 'a+b'
printf 'color\ncolour\ncolouur\n' | mygrep -E '^colou?r$'
```

```text
aab
ab
color
colour
```

### Cómo implementarlo

1. En el analizador, después de leer un átomo, mira si le sigue `*` (o, con
   `-E`, `+` o `?`). Si es así, envuelve el átomo en un nodo de repetición.
2. Las posiciones finales de `?` son `{p}` más las del átomo. Las de `*` son el
   cierre descrito arriba; las de `+` son el mismo cierre sin incluir `{p}` de
   entrada.
3. Para el cierre, lleva un conjunto de "ya visitadas": así terminas aunque el
   átomo pueda no consumir bytes.
4. Pasa la sintaxis (básica o extendida) al analizador como un parámetro: la
   misma función decide si `+` es operador o carácter.

### Pruébalo en local

```sh
cat > s8.sh <<'EOF'
printf 'x=1;y=2;\nx=1\n' | mygrep '^x=.*;$'
printf 'x\n' | mygrep -FE x 2>err.txt || echo "exit=$?"
EOF
sh harness/run.sh < s8.sh
```

Esperado: `x=1;y=2;` y `exit=2`.

### Si una prueba falla

- **`^x=.*;$` no coincide:** tu `.*` toma todo y no considera terminar antes;
  usa el conjunto de posiciones completo.
- **`ab*c` no acepta `ac`:** `*` incluye cero repeticiones.
- **`a+b` sin `-E` encuentra `aab`:** en sintaxis básica `+` es literal.
- **El programa no termina con `z*`:** el cierre necesita recordar qué
  posiciones ya visitó.
- **`a\.*b` falla:** el átomo anterior a `*` puede ser un carácter escapado.

### Criterios de aceptación

- `star-zero-or-more`: `*` repite el átomo anterior cero o más veces.
- `dot-star`: `.*` acepta cualquier secuencia, también vacía.
- `star-needs-backtracking`: varias repeticiones obligan a considerar más de una
  división.
- `star-on-bracket-and-escape`: `*` se aplica a corchetes y a caracteres
  escapados.
- `star-can-match-empty`: un patrón que acepta la cadena vacía selecciona todas
  las líneas.
- `plus-and-question-are-literal-in-basic`: sin `-E`, `+` y `?` son normales.
- `extended-plus`: con `-E`, `+` repite una o más veces.
- `extended-question`: con `-E`, `?` hace opcional el átomo anterior.
- `extended-escaped-operators`: con `-E`, `\+` y `\?` son literales.
- `extended-with-other-flags`: `-E` se combina con `-i`, `-c`, `-v` y `-n`.
- `conflicting-matchers`: `-E` y `-F` juntos son un error de uso.
