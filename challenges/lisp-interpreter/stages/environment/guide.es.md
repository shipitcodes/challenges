## Ya lees programas; ahora ejecútalos

Tu lector convierte cualquier programa en datos o en un error de sintaxis
preciso. A partir de esta etapa, la entrada **sin** directiva de modo se
evalúa. Esta es la interfaz real del intérprete y ya no cambia hasta el final
del proyecto:

1. Lee el programa completo (tokeniza y luego lee). Un error de sintaxis se
   reporta como antes (stdout vacío, código 2) y **no se evalúa nada**, ni
   siquiera las formas anteriores.
2. Evalúa las formas de nivel superior en orden, en el entorno global.
3. Después de cada forma, imprime su valor en forma escrita seguido de LF,
   salvo que el valor sea _void_ (ver abajo). Es un
   [ciclo leer–evaluar–imprimir](https://en.wikipedia.org/wiki/Read%E2%80%93eval%E2%80%93print_loop "Lee una forma, la evalúa, imprime el resultado y repite")
   no interactivo, el ciclo que Lisp hizo famoso.
4. Si al evaluar una forma ocurre un **error de ejecución**, detente: las formas
   restantes no se evalúan, todo lo ya impreso se queda en stdout, stderr
   recibe `error: <mensaje>` y el código de salida es 1.

```lisp
1
missing
2
```

stdout es `1` y un salto de línea; stderr empieza con
`error: unbound symbol: missing`; el código de salida es 1.

### Los tres resultados posibles

| Resultado          | stdout                               | stderr                             | Código |
| ------------------ | ------------------------------------ | ---------------------------------- | ------ |
| éxito              | todos los valores impresos           | vacío                              | 0      |
| error de ejecución | los valores impresos antes del error | `error: <mensaje>` (primera línea) | 1      |
| error de sintaxis  | vacío                                | `syntax error at L:C: <mensaje>`   | 2      |

La **primera línea** de stderr tras un error de ejecución siempre es
`error: <mensaje>`. En la etapa 11 se agregan líneas de traza después de ella;
las pruebas anteriores solo revisan la primera línea.

Cualquier otra cosa es un _error del proceso_: que tu intérprete se caiga, una
función todavía sin implementar o que el lenguaje anfitrión se quede sin pila o
memoria. Eso no es parte del lenguaje y ninguna prueba lo espera. Las pruebas
mantienen los programas pequeños: como máximo 64 niveles de anidación, 100
llamadas pendientes que no son de cola y listas de 1,000 elementos.

## Los valores y cómo se imprimen

El impresor escribe un valor en su **forma escrita**, la misma de los volcados:

| Valor    | Forma escrita                                                           |
| -------- | ----------------------------------------------------------------------- |
| entero   | decimal canónico, por ejemplo `-7`                                      |
| cadena   | entre comillas dobles, escapando `\\`, `\"`, `\n`, `\t`: `"say \"hi\""` |
| símbolo  | su nombre, sin comillas: `sym`                                          |
| booleano | `#t` o `#f`                                                             |
| lista    | `(` elementos separados por un espacio `)`; la lista vacía es `()`      |
| void     | nada en el nivel superior; `#<void>` cuando aparece dentro de una lista |

Las etapas siguientes agregan procedimientos y macros a esta tabla. Observa que
cadenas y símbolos se imprimen distinto: `'(a "b")` imprime `(a "b")`. El
impresor nunca debe poner comillas a un símbolo ni quitárselas a una cadena.

_Void_ es el valor de las formas que se evalúan solo por su efecto, como
`define`. Una forma de nivel superior cuyo valor es void no imprime nada, ni
siquiera un salto de línea.

## Reglas de evaluación de esta etapa

- **Enteros, cadenas, booleanos y la lista vacía** se evalúan a sí mismos.
- **Un símbolo** se evalúa al valor enlazado en el marco más cercano que lo
  tenga. Si ningún marco lo tiene: `error: unbound symbol: <nombre>`.
- **`(quote d)`**, escrito `'d`, devuelve el dato `d` sin evaluarlo.
- **`(define nombre expr)`** evalúa `expr` y luego enlaza `nombre` en el marco
  **actual** (crea el enlace o lo reemplaza). Su valor es void.
- **`(let ((nombre expr) …) cuerpo …)`** evalúa cada `expr` en el entorno
  actual, de izquierda a derecha; luego crea un **marco nuevo** cuyo padre es el
  entorno actual, enlaza ahí los nombres, evalúa las formas del cuerpo en orden
  y devuelve el valor de la última.

Una lista cuyo primer elemento es una de estas palabras clave es una **forma
especial**, reconocida por el propio símbolo, sin importar a qué esté enlazado.
Las llamadas a procedimientos llegan en la siguiente etapa; ninguna prueba de
esta etapa evalúa otro tipo de lista.

### Los entornos son cadenas de marcos

```mermaid
---
title: La búsqueda va del marco más interno hacia afuera
---
flowchart LR
  inner["marco de let: x = inner"] -->|padre| outer["marco de let: x = outer"]
  outer -->|padre| global["marco global: x = global"]
```

```lisp
(define x "global")
(let ((x "outer")) (let ((x "inner")) x))
x
```

```text
"inner"
"global"
```

Como los inicializadores de `let` corren en el entorno externo, no se ven entre
sí:

```lisp
(define x 1)
(let ((x 2) (y x)) y)
```

```text
1
```

Un `define` dentro del cuerpo de un `let` escribe en el marco del let, así que
el enlace desaparece cuando el `let` termina:

```lisp
(let ((x 1)) (define y 2) y)
y
```

stdout es `2`; stderr empieza con `error: unbound symbol: y`; código 1.

### Formas especiales mal formadas

Cada forma especial revisa **su forma completa antes de evaluar cualquier
parte**. Una forma incorrecta es un error de ejecución con el mensaje
`malformed <palabra clave>`:

| Forma    | Forma requerida                                                                          |
| -------- | ---------------------------------------------------------------------------------------- |
| `quote`  | exactamente un operando                                                                  |
| `define` | `(define símbolo expr)`, exactamente                                                     |
| `let`    | una lista de pares `(símbolo expr)` con nombres distintos y al menos una forma de cuerpo |

Así, `(define x)` falla con `error: malformed define` y `(let ((x)) x)` con
`error: malformed let`. Son errores de ejecución (código 1), no de sintaxis: el
lector aceptó el texto y solo el evaluador sabe lo que `let` requiere.

## Cómo abordarlo

- Escribe `evaluar(dato, entorno)` que decida según el tipo del dato. Para una
  lista, mira su primer elemento para reconocer una forma especial.
- Un marco es una tabla de enlaces más una referencia a su padre. La búsqueda
  recorre esas referencias; `define` escribe solo en la tabla actual.
- Escribe el impresor una sola vez como `escribir(valor)` y reutilízalo en los
  volcados.
- Escribe cada valor en cuanto termina su forma, o acumúlalo y vacíalo antes de
  reportar un error: de cualquier forma, la salida anterior debe llegar a stdout.
- Lanza un solo tipo de error para los errores de ejecución; la plantilla ya
  imprime `error: <mensaje>` y termina con 1.
- La [sección 4.1 de SICP](https://mitp-content-server.mit.edu/books/content/sectbyfn/books_pres_0/6515/sicp.zip/full-text/book/book-Z-H-26.html "Structure and Interpretation of Computer Programs: el evaluador metacircular") describe a fondo este diseño (un
  evaluador sobre entornos encadenados).

## Pruébalo localmente

```sh
printf '(define x 10)\nx\n(quote (a "b"))\n' | python3 main.py
printf '1\nmissing\n2\n' | python3 main.py; echo "exit=$?"
```

El primero imprime `10` y `(a "b")`. El segundo imprime `1`, el error en stderr
y `exit=1`.

## Cuando una prueba falla

- **`define` imprimió algo:** su valor es void y void no imprime nada.
- **Una cadena salió sin comillas, o un símbolo con ellas:** revisa cómo
  distingue el impresor los dos tipos.
- **`(let ((x 2) (y x)) y)` devolvió 2:** evalúa los inicializadores en el
  entorno externo, antes de crear el marco nuevo.
- **Un global cambió después de un `let`:** `let` debe crear un marco nuevo en
  lugar de escribir en el actual.
- **Desapareció la salida anterior a un error:** vacía stdout antes de salir.
- **Un error de sintaxis aun así imprimió valores:** lee todo el programa
  primero.

## Criterios de aceptación

- [ ] Los átomos y la lista vacía se evalúan a sí mismos.
- [ ] Quote devuelve datos: cadenas entre comillas, símbolos sin ellas.
- [ ] Imprime cadenas con comillas, diagonales, saltos y tabuladores escapados.
- [ ] Define enlaza sin imprimir; el símbolo luego da su valor.
- [ ] Un segundo define reemplaza el enlace.
- [ ] Let evalúa su cuerpo con los nuevos enlaces.
- [ ] El enlace más interno oculta a los externos sin cambiarlos.
- [ ] La búsqueda recorre los marcos padre.
- [ ] Los inicializadores de let ven el entorno externo, no entre sí.
- [ ] Define dentro de let se queda en ese marco.
- [ ] Un símbolo sin enlace conserva la salida previa y detiene el programa.
- [ ] Un error de sintaxis en cualquier parte impide toda evaluación.
- [ ] Rechaza un define sin valor.
- [ ] Rechaza un enlace de let sin inicializador.
- [ ] Un programa con solo comentarios no imprime nada.
