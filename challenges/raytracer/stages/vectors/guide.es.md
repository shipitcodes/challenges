## Tu renderizador empieza como una calculadora de vectores

Al terminar el proyecto, tu programa leerá una **escena** en texto (cámara,
esferas, planos, materiales, luces) e imprimirá una imagen. Cada etapa añade
comandos al mismo lenguaje de escena y los comandos anteriores siguen
funcionando. Esta primera etapa construye la pieza de la que depende todo lo
demás: vectores de tres componentes y la aritmética que usarás para
posiciones, direcciones y colores.

La construyes como una calculadora pequeña. Cada línea de entrada es un
comando y cada consulta imprime una línea de números. Como las pruebas
comparan el texto byte por byte, esta etapa también fija las **reglas
numéricas** de todo el proyecto: cómo se leen, cómo se calculan y cómo se
imprimen los números.

## Cómo se ejecuta el programa

- La prueba envía la escena completa por la **entrada estándar**. Tu programa
  la lee hasta el final, procesa las líneas en orden y escribe los resultados
  en la **salida estándar**.
- Una línea, un comando: el nombre del comando en minúsculas seguido de sus
  argumentos, separados por uno o más espacios o tabuladores. Se ignoran los
  espacios al principio y al final, y también un `\r` final (fin de línea de
  Windows).
- Las líneas vacías se ignoran. Una línea cuya primera palabra empieza con
  `#` es un comentario.
- Las consultas imprimen su resultado en el orden de la entrada. Si todas las
  líneas son válidas, sal con código 0.
- En la primera línea inválida **no** imprimas nada en stdout, escribe
  `error: line N: <mensaje>` en stderr y sal con código 1. `N` cuenta cada
  línea física desde 1, incluidos comentarios y líneas vacías. El mensaje
  después de los dos puntos es libre. Lo más sencillo: acumula la salida en
  memoria y escríbela solo al final.

El starter de tu lenguaje ya lee la entrada, separa líneas y palabras, omite
comentarios e imprime los errores. Todos los comandos responden
`error: line 1: implementa el comando 'add'`, así que el starter **falla todas
las pruebas a propósito** hasta que implementes los comandos. Prueba un
escenario desde la raíz del proyecto (en C++ y Rust ejecuta antes el comando
`build` de `shipcode.yml`):

```sh
printf 'add 1 2 3 4 5 6\nunit 1 2 2\n' | ./.shipcode/app      # C++, Rust
printf 'add 1 2 3 4 5 6\nunit 1 2 2\n' | node src/index.ts    # TypeScript
```

## Números de entrada y de salida

Los **números de entrada** siguen una gramática pequeña: un `-` opcional, uno
o más dígitos y, opcionalmente, un `.` seguido de uno o más dígitos. `3`,
`-0.5` y `12.25` son números; `+1`, `.5`, `1.`, `1e3`, `nan` e `inf` no lo
son y producen un error. Valida primero el texto y luego conviértelo con el
[analizador numérico estándar](ref:parse-double "Convierte texto decimal al double más cercano")
de tu lenguaje. Los tres tracks redondean el texto decimal al double más
cercano. Las pruebas usan valores entre −1000 y 1000, así que nunca tendrás
que manejar desbordamientos.

La **aritmética** usa
[doble precisión](https://standards.ieee.org/ieee/754/6210/ "El formato binario de 64 bits que usan double en C++, f64 en Rust y los números de JavaScript")
IEEE-754 (`double`, `f64`, `number`). Los cálculos evaluados solo usan
`+ − × ÷` y la
[raíz cuadrada](ref:sqrt "Raíz cuadrada de un double, redondeada correctamente").
IEEE 754 exige que esas cinco operaciones se redondeen correctamente, así que
C++, Rust y JavaScript obtienen los mismos bits. Evita `pow`, la
trigonometría, `fma` y `mul_add`. En C++ la compilación usa
`-ffp-contract=off` para que el compilador nunca fusione `a * b + c` en una
sola instrucción con otro redondeo.

Los **números de salida** llevan exactamente seis decimales, redondeados al
más cercano: `%.6f` con `snprintf` en C++, `format!("{:.6}", x)` en Rust y
`x.toFixed(6)` en TypeScript (consulta el
[formato con decimales fijos](ref:fixed-format "Imprime un número con una cantidad fija de decimales")).
Estas tres funciones solo difieren cuando un valor queda exactamente a la
mitad entre dos resultados de seis decimales, y todas las pruebas se
generaron para que eso nunca ocurra. Una regla extra: un resultado que se
imprime como `-0.000000` debe imprimirse como `0.000000` (en este proyecto
aparecen tanto el cero negativo como valores negativos diminutos).

Un vector se imprime como tres números separados por un espacio; un escalar,
como un solo número. Cada línea termina en `\n`.

## Comandos de esta etapa

Escribe $\mathbf{a} = (a_x, a_y, a_z)$ y $\mathbf{b} = (b_x, b_y, b_z)$. Cada
comando recibe exactamente los argumentos indicados; cualquier otra cantidad
es un error.

- `add ax ay az bx by bz` → $(a_x + b_x,\ a_y + b_y,\ a_z + b_z)$
- `sub ax ay az bx by bz` → $(a_x - b_x,\ a_y - b_y,\ a_z - b_z)$
- `mul ax ay az bx by bz` → $(a_x b_x,\ a_y b_y,\ a_z b_z)$, el producto
  componente a componente que usarás para teñir la luz con el color de una
  superficie
- `scale ax ay az s` → $(a_x s,\ a_y s,\ a_z s)$
- `dot ax ay az bx by bz` → $(a_x b_x + a_y b_y) + a_z b_z$, sumando de
  izquierda a derecha
- `cross ax ay az bx by bz` →
  $(a_y b_z - a_z b_y,\ a_z b_x - a_x b_z,\ a_x b_y - a_y b_x)$
- `length ax ay az` → $\sqrt{\mathbf{a} \cdot \mathbf{a}}$
- `unit ax ay az` → $(a_x / L,\ a_y / L,\ a_z / L)$ con
  $L = \text{length}(\mathbf{a})$. Cada componente se divide entre $L$. Si
  $L = 0$ la línea es un error.
- `lerp ax ay az bx by bz t` → por componente $(1 - t)\,a + t\,b$, es decir,
  `(1 - t) * ax + t * bx`. Con `t = 0` obtienes **a** y con `t = 1`, **b**. El
  cielo de la etapa 3 es un `lerp` entre dos colores.

El [producto punto](https://es.wikipedia.org/wiki/Producto_escalar "Suma de los productos de componentes; vale cero para vectores perpendiculares")
mide qué tan alineadas están dos direcciones. El
[producto cruz](https://es.wikipedia.org/wiki/Producto_vectorial "Un vector perpendicular a ambos, según la regla de la mano derecha")
construye una dirección perpendicular, que la cámara usa para encontrar
"derecha" y "arriba".

### Ejemplo

```text
add 1 2 3 4 5 6
scale 1 -2 3 0.5
dot 1 2 3 4 5 6
cross 1 0 0 0 1 0
length 1 2 2
unit 1 2 2
lerp 1 1 1 0.5 0.7 1 0.25
scale 0 1 0 -1
```

imprime

```text
5.000000 7.000000 9.000000
0.500000 -1.000000 1.500000
32.000000
0.000000 0.000000 1.000000
3.000000
0.333333 0.666667 0.666667
0.875000 0.925000 1.000000
0.000000 -1.000000 0.000000
```

La última línea muestra la regla del cero negativo: `0 × −1` es `−0` y se
imprime como `0.000000`.

Un error detiene todo:

```text
add 1 2 3 4 5 6
# un comentario
unit 0 0 0
```

no imprime nada en stdout, escribe `error: line 3: cannot normalize a
zero-length vector` (cualquier mensaje) en stderr y sale con código 1.

## Cómo implementarlo

- Crea un tipo de vector pequeño con las nueve operaciones. Más adelante las
  llamarás millones de veces, así que mantenlas como funciones o métodos
  simples sobre un tipo de valor (un struct con tres doubles, una clase
  pequeña o un objeto plano).
- Escribe una función que convierta un texto en double y rechace todo lo que
  esté fuera de la gramática, y otra que formatee un double con la regla del
  cero negativo. Todas las etapas siguientes reutilizan ambas.
- Comprueba la cantidad de argumentos antes de convertirlos.
- Sigue las fórmulas tal como están escritas, incluida la agrupación de `dot`.
  Las pruebas dejan un margen de seguridad, así que otra agrupación casi
  siempre imprime los mismos dígitos. El orden escrito es el que se usó para
  generar las salidas esperadas.

## Pistas de depuración

- ¿Aceptas `1e3`? Tu analizador es más permisivo que la gramática: revisa los
  caracteres tú antes de llamar al analizador de la biblioteca.
- ¿Aparece `-0.000000`? Aplica la regla del cero después de formatear.
- ¿Se esperaba `0.300000` e imprimes `0.30000000000000004`? Imprimiste la
  representación más corta en lugar de seis decimales fijos.
- ¿Una prueba de error falla porque hay salida en stdout? Las líneas válidas
  anteriores se imprimieron antes de la línea mala. Acumula la salida.
- ¿Número de línea incorrecto? Cuenta también comentarios y líneas vacías,
  empezando en 1.

## Criterios de aceptación

- `add` y `sub` operan componente a componente.
- `scale` multiplica por un número y `mul` multiplica componente a
  componente.
- `dot` maneja casos ortogonales y negativos.
- `cross` sigue la regla de la mano derecha y los vectores paralelos dan cero.
- `length` y `unit` son correctos, incluido `unit` de un vector sobre un eje.
- `lerp` devuelve los extremos en `t = 0` y `t = 1` y mezcla entre ellos.
- Todo número se imprime con exactamente seis decimales, bien redondeado.
- Nunca aparece `-0.000000`; se imprime `0.000000`.
- Se aceptan comentarios, líneas vacías, tabuladores, espacios repetidos y
  finales CRLF.
- Un comando desconocido, una cantidad incorrecta de argumentos, un número
  fuera de la gramática (`1e3`) y `unit 0 0 0` producen `error: line N`,
  stdout vacío y código de salida 1.
