## Alternancia y grupos

Tu motor ya repite átomos con `*`, `+` y `?`. Para cerrar la sintaxis
extendida faltan dos piezas: `|` (una alternativa u otra) y los paréntesis,
que agrupan para alternar o repetir varias cosas como una unidad. Con ellas la
secuencia plana de nodos se convierte en un **árbol**.

### Modelo mental: un árbol de expresiones

La precedencia, de mayor a menor, es: repetición, concatenación, alternancia.
Por eso `^ab|cd$` son dos alternativas completas (`^ab` o `cd$`), y para repetir
`ab` necesitas un grupo: `(ab)+`.

```mermaid
---
title: Árbol de ^(ab)+|cd$
---
flowchart TD
  alt["alternancia |"] --> s1["secuencia"]
  alt --> s2["secuencia"]
  s1 --> bol["^"]
  s1 --> plus["+ (una o más)"]
  plus --> grp["secuencia del grupo"]
  grp --> a["a"]
  grp --> b["b"]
  s2 --> c["c"]
  s2 --> d["d"]
  s2 --> eol["$"]
```

Una gramática que describe exactamente esa precedencia:

```text
alternancia := secuencia ( "|" secuencia )*
secuencia   := ( átomo cuantificador* )*
átomo       := byte | "." | corchetes | "\" byte | "^" | "$" | "(" alternancia ")"
```

Con conjuntos de posiciones, la alternancia es la **unión** de las posiciones
finales de cada rama, y un grupo se comporta como un átomo: sus posiciones
finales son las de la alternancia que contiene.

### Por qué los conjuntos evitan la explosión

Un motor que prueba caminos uno por uno ("backtracking" sin memoria) puede
tardar un tiempo exponencial. `(a|aa)*c` sobre 60 letras `a` sin `c` tiene más
de 2.5 billones de formas de partir la línea en trozos de `a` y `aa`, y el motor
las probaría todas antes de rendirse. Con conjuntos, cada posición entra una
sola vez al cierre de `*`, así que el trabajo crece como un polinomio pequeño
del largo de la línea. Si prefieres recursión, memoriza el resultado de cada
par (nodo, posición) y obtienes lo mismo.

### El contrato de esta etapa

Con `-E`:

- **`|`:** alternativas; es el operador de menor precedencia, también dentro de
  un grupo: `gr(a|e)y`.
- **`( )`:** agrupan. Un cuantificador después de `)` repite el grupo entero:
  `(ab)+`, `(https?://)?`, `((a|b)c)*`.
- **Anclas con `-E`:** `^` y `$` son anclas donde aparezcan: `^ab|cd$` ancla cada
  alternativa; `(^a)` también es válido.
- **Literales con `-E`:** `\(`, `\)` y `\|`.
- **Paréntesis sin cerrar** (`(ab`): patrón inválido, código 2, mensaje en
  stderr, sin leer entradas.
- **Fuera del contrato:** un `)` sin `(` (GNU grep lo trata como literal).
  Alternativas o grupos vacíos (`a|`, `()`) se aceptan y coinciden con la cadena
  vacía, pero no se prueban.
- **Varios `-e`** se analizan con la misma sintaxis; la línea coincide si
  coincide cualquiera.

Sin `-E`, `|`, `(` y `)` siguen siendo caracteres normales.

**Rendimiento:** `(a|aa)*c` sobre una línea de 60 `a` debe responder dentro del
tiempo de la prueba (8 segundos, con margen amplio).

### Ejemplos

```sh
printf 'abX\nXcd\nXabX\ncdX\n' | mygrep -E '^ab|cd$'
```

```text
abX
Xcd
```

```sh
printf 'ab\nabab\naba\n\n' | mygrep -nE '^(ab)+$'
```

```text
1:ab
2:abab
```

```sh
printf 'http://a\nhttps://b\nftp://c\nlocal\n' | mygrep -E '^(https?://)?[a-z]+$'
```

```text
http://a
https://b
local
```

### Cómo implementarlo

1. Convierte tu analizador en uno de **descenso recursivo** con una función por
   regla de la gramática. La función de `(` llama de nuevo a la de alternancia y
   luego exige `)`.
2. Una secuencia termina al llegar a `|`, a `)` o al final del patrón; la
   alternancia decide qué hacer con cada uno.
3. Agrega dos tipos de nodo: alternancia (lista de ramas) y grupo (o reutiliza la
   secuencia). La función de posiciones finales de la alternancia une las de sus
   ramas.
4. Comprueba que la repetición de un grupo que puede coincidir vacío
   (`(a*)*`) termina: el conjunto de posiciones visitadas lo garantiza.

### Pruébalo en local

```sh
cat > s9.sh <<'EOF'
printf 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n' > a60.txt
mygrep -E '(a|aa)*c' a60.txt || echo "exit=$?"
mygrep -E '(ab' a60.txt 2>err.txt || echo "exit=$?"
EOF
time sh harness/run.sh < s9.sh
```

Esperado: `exit=1` y `exit=2`, en mucho menos de un segundo.

### Si una prueba falla

- **`^ab|cd$` acepta `XabX`:** la alternancia quedó dentro de la secuencia;
  `|` tiene la menor precedencia.
- **`(ab)+` acepta `aba`:** el `+` se aplicó solo a `b`; tras `)` se repite el
  grupo.
- **`no-exponential-blowup` agota el tiempo:** tu motor explora caminos sin
  memoria; usa conjuntos o memoriza (nodo, posición).
- **`a|b` sin `-E` selecciona `a`:** sin `-E`, `|` es literal.
- **`f\(x\)` falla con `-E`:** los escapes de `(`, `)` y `|` son literales.

### Criterios de aceptación

- `alternation`: `|` acepta cualquiera de las alternativas.
- `alternation-has-lowest-precedence`: `^ab|cd$` son dos alternativas.
- `groups-with-quantifiers`: un grupo se repite como una unidad.
- `alternation-inside-group`: alternancia dentro de un grupo.
- `optional-group`: grupo opcional con un cuantificador dentro.
- `nested-groups`: grupos anidados y repetidos.
- `basic-syntax-keeps-them-literal`: sin `-E`, `|` y paréntesis son literales.
- `escaped-group-characters`: con `-E`, `\(`, `\)` y `\|` son literales.
- `unbalanced-parenthesis`: un `(` sin cerrar sale con 2.
- `alternation-with-ignore-case-and-anchors`: alternancia anclada con `-i`.
- `several-e-patterns-combine`: varios `-e` con sintaxis extendida.
- `no-exponential-blowup`: `(a|aa)*c` sobre 60 letras responde rápido.
