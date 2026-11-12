## Tu motor: punto, anclas y corchetes

Hasta ahora el patrón era texto fijo. Desde esta etapa es una **expresión
regular**, y la interpreta un motor que escribes tú. No uses el motor del
lenguaje (`regexp` en Go, `re` en Python; Zig no trae uno): el punto del
proyecto es entenderlo por dentro, y además sus reglas no son las de grep.
Por ejemplo, en `[\.]` grep ve dos caracteres posibles (`\` y `.`), mientras
que Python ve solo el punto.

En esta fase construyes la sintaxis de grep en tres pasos: ahora los átomos y
las anclas, luego la repetición y al final la alternancia con grupos.

### Modelo mental: átomos y posiciones

Un patrón se convierte en una secuencia de **nodos**. Cada nodo consume un byte
de la línea o comprueba una posición:

```mermaid
---
title: El patrón ^v[0-9]\. como secuencia de nodos
---
flowchart LR
  bol["^ inicio de línea"] --> v["byte v"]
  v --> digit["un byte de 0 a 9"]
  digit --> dot["byte . literal"]
```

Para saber si una línea coincide, pruebas la secuencia empezando en cada
posición `0, 1, ..., len(línea)`. Si desde alguna posición todos los nodos se
cumplen, la línea coincide.

Piensa cada nodo como una función: "si empiezo en la posición `p`, ¿en qué
posiciones puedo terminar?". Un byte del conjunto termina en `p + 1` o en
ninguna; un ancla termina en `p` o en ninguna. Una secuencia aplica sus nodos
en cadena sobre las posiciones que sobreviven. Por ahora cada paso deja como
máximo una posición, pero escríbelo con **conjuntos de posiciones**: en la
siguiente etapa `*` producirá varias, y este diseño seguirá funcionando sin
cambios de fondo.

Ejemplo con `c.t` sobre la línea `a cat` (posiciones de 0 a 5):

| Inicio  | `c`     | `.` | `t` | ¿Coincide? |
| ------- | ------- | --- | --- | ---------- |
| 0 (`a`) | ninguna |     |     | no         |
| 2 (`c`) | {3}     | {4} | {5} | sí         |

### El contrato de esta etapa: sintaxis básica

| Elemento                            | Significado                            |
| ----------------------------------- | -------------------------------------- |
| byte normal                         | coincide consigo mismo                 |
| `.`                                 | cualquier byte (exactamente uno)       |
| `[abc]`, `[a-z0-9_]`                | un byte del conjunto                   |
| `[^0-9]`                            | un byte que **no** está en el conjunto |
| `^` como primer carácter del patrón | inicio de la línea                     |
| `$` como último carácter del patrón | final de la línea                      |
| `\.` `\[` `\]` `\*` `\^` `\$` `\\`  | ese carácter, literal                  |

Reglas exactas:

- **Bytes:** todo se compara byte a byte (`LC_ALL=C`). `.` y `[^...]` consumen un
  byte, aunque sea parte de un carácter UTF-8: `é` necesita `..`.
- **Anclas:** `^` solo es ancla en la primera posición del patrón y `$` solo en
  la última. En cualquier otro lugar son caracteres normales: `a^b` busca el
  texto `a^b`.
- **Corchetes:**
  - `]` justo después de `[` o de `[^` es un miembro: `[]x]` contiene `]` y `x`.
  - `a-z` es un rango por valor de byte; si el inicio es mayor que el final
    (`[z-a]`) es un error.
  - `-` al inicio o al final es literal: `[x-]`.
  - Dentro de los corchetes, todo lo demás es literal, incluida la barra
    invertida: `[\.]` contiene `\` y `.`. Un `^` que no está al inicio también es
    literal.
- **Caracteres normales en sintaxis básica:** `+ ? | ( ) { }` coinciden consigo
  mismos (las etapas siguientes explican cuándo dejan de serlo con `-E`).
- **`*`** llega en la próxima etapa; las pruebas de esta etapa no lo usan.
- **`-i`:** también se aplica al patrón: `[a-c]` con `-i` acepta `B`. Primero se
  pliega el conjunto y después se niega, si lleva `^`.
- **`-F`:** el patrón es texto fijo; ningún carácter es especial, como en la
  fase 1. Se combina con `-i` y con varios `-e`.
- **Patrones inválidos** (código `2`, mensaje en stderr, nada en stdout, sin leer
  entradas): `[` sin cerrar, `\` al final del patrón y un rango invertido. Te
  sugerimos `mygrep: Unmatched [`, `mygrep: Trailing backslash` y
  `mygrep: Invalid range end`.
- **Fuera del contrato** (no se prueban; puedes rechazarlos con código 2): clases
  con nombre como `[[:digit:]]`, `\` seguido de otro carácter (`\w`, `\d`;
  en sintaxis básica también `\(` o `\+`) y llaves de intervalo.

Las reglas siguen la definición de
[expresiones regulares básicas de POSIX](https://pubs.opengroup.org/onlinepubs/9799919799/basedefs/V1_chap09.html "Capítulo POSIX que define las expresiones regulares básicas (BRE) y extendidas (ERE)"),
reducida a lo que soporta `mygrep`.

### Ejemplos

```sh
printf '123\n12a\n\n007\n' | mygrep -vn '[^0-9]'
```

Las líneas sin ningún byte que no sea dígito (la vacía incluida):

```text
1:123
3:
4:007
```

```sh
printf 'a]b\na-b\na^b\naxb\n' | mygrep 'a[]^-]b'
printf 'a\\b\na.b\naxb\n' | mygrep 'a[\.]b'
```

```text
a]b
a-b
a^b
a\b
a.b
```

```sh
printf 'caf\303\251\n' > f.txt
mygrep -c '^caf.$' f.txt || echo "exit=$?"
mygrep -c '^caf..$' f.txt
```

```text
0
exit=1
1
```

### Cómo implementarlo

1. **Analiza el patrón una sola vez**, antes de leer entradas, y conviértelo en
   nodos. Un nodo "conjunto" puede ser una tabla de 256 booleanos: sirve para
   un byte normal, para `.`, para corchetes y para `-i`.
2. **Errores primero:** si el análisis falla, termina con código 2 antes de abrir
   archivos.
3. **Coincidencia:** escribe la función "posiciones finales desde `p`" para cada
   tipo de nodo y otra que pruebe todas las posiciones de inicio. Incluye
   `len(línea)` como inicio: `^$` coincide con una línea vacía empezando ahí.
4. **`-F`:** genera solo nodos de byte (o usa tu búsqueda de subcadenas de la
   fase 1).
5. Varios `-e` son varios patrones analizados por separado: la línea coincide si
   coincide cualquiera.

Si quieres velocidad, un patrón sin metacaracteres y sin `-i` puede seguir
usando la búsqueda de subcadenas; es opcional.

### Pruébalo en local

```sh
cat > s7.sh <<'EOF'
printf 'v1.2\nv1x2\n' | mygrep 'v1\.2'
printf 'x\n' | mygrep '[abc' 2>err.txt || echo "exit=$?"
EOF
sh harness/run.sh < s7.sh
```

Esperado: `v1.2` y `exit=2`.

### Si una prueba falla

- **`a[\.]b` no acepta `a\b`:** dentro de corchetes la barra invertida es
  literal.
- **`a^b` o `x$y` no encuentran nada:** fuera de los extremos, `^` y `$` son
  caracteres normales.
- **`^caf.$` coincide con `café`:** estás comparando caracteres, no bytes.
- **`^$` no encuentra líneas vacías:** prueba también el inicio en la posición
  `len(línea)`.
- **`[z-a]` no da error** o **`[abc` busca algo:** valida el patrón completo
  antes de leer.

### Criterios de aceptación

- `dot-matches-one-byte`: `.` coincide con exactamente un byte.
- `caret-anchors-start`: `^` al inicio ancla al principio de la línea.
- `dollar-anchors-end`: `$` al final ancla al final de la línea.
- `whole-line-and-empty-lines`: `^...$` exige la línea completa y `^$` selecciona
  líneas vacías.
- `bracket-set-and-ranges`: corchetes con conjuntos y rangos.
- `negated-bracket`: `[^...]` niega el conjunto.
- `bracket-special-members`: `]` al inicio, `-` al final y `\` dentro de
  corchetes son literales.
- `backslash-escapes-metacharacters`: `\` vuelve literal un metacarácter.
- `anchors-are-literal-in-the-middle`: `^` y `$` en medio son literales.
- `fixed-strings-option`: `-F` trata el patrón como texto fijo.
- `ignore-case-in-brackets`: `-i` también aplica a los corchetes.
- `bytes-not-characters`: un carácter UTF-8 de dos bytes necesita dos puntos.
- `invalid-patterns-exit-2`: `[abc`, `abc\` y `[z-a]` salen con 2.
