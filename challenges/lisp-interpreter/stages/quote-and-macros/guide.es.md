## Tu código es datos; ahora deja que los programas escriban código

Desde la etapa 2 tu lector produce datos comunes, y desde la etapa 4 `quote`
entrega esos datos a los programas. Esta etapa cierra el círculo: los programas
construyen código con plantillas de **quasiquote** y definen **macros**,
procedimientos que trabajan sobre código sin evaluar y devuelven código nuevo
para que el evaluador lo ejecute en su lugar.

## Quasiquote: plantillas con huecos

`` `d `` (es decir, `(quasiquote d)`) funciona como `quote`, salvo que partes de
la plantilla se pueden calcular:

- `,e` (`(unquote e)`) se reemplaza por el valor de `e`.
- `,@e` (`(unquote-splicing e)`), como elemento de una lista, se reemplaza por
  los **elementos** del valor de `e`, que debe ser una lista.

```lisp
(define xs '(1 2))
`(0 ,@xs 3)
`(sum ,(+ 1 2) (nested ,(car xs)))
```

```text
(0 1 2 3)
(sum 3 (nested 1))
```

La plantilla se procesa de izquierda a derecha y los errores se reportan al
llegar a ellos:

| Situación                                             | Mensaje                                  |
| ----------------------------------------------------- | ---------------------------------------- |
| `,@` de un valor que no es lista                      | `unquote-splicing: expected list, got 2` |
| `,@` como plantilla completa, no dentro de una lista  | `malformed unquote-splicing`             |
| `(unquote)` o `(unquote a b)` dentro de una plantilla | `malformed unquote`                      |
| `quasiquote` sin exactamente un operando              | `malformed quasiquote`                   |

Una simplificación respecto a Scheme: los quasiquote **no se anidan**. Un
`quasiquote` dentro de una plantilla se procesa como cualquier otra lista, así
que sus `unquote` también se evalúan. Fuera de una plantilla, `unquote` y
`unquote-splicing` no son especiales: `,x` por sí solo es una llamada a un
símbolo sin enlace.

## Macros

`(defmacro nombre (parámetro …) cuerpo …)` enlaza `nombre`, en el marco actual,
a una **macro**. Su lista de parámetros sigue las reglas de `lambda`, incluido
`&rest`. Su valor es void y la macro se imprime como `#<macro:nombre>`.

Cuando el evaluador encuentra una lista cuyo primer elemento es un símbolo
enlazado a una macro, la **expande**:

1. Llama al procedimiento de la macro con los operandos **sin evaluar** como
   argumentos (son datos: símbolos, listas, números…). Se aplica la revisión de
   aridad habitual, con el nombre de la macro como etiqueta:
   `two: arity mismatch: expected 2, got 1`.
2. El valor que devuelve es código nuevo. Evalúa ese código **en lugar de** la
   forma original, en el entorno de quien la usa y en la misma posición. Si el
   uso de la macro estaba en posición de cola, su expansión también (la etapa 9
   sigue vigente).

```mermaid
---
title: Expansión de (when (> 3 1) (display "yes ") 'done)
---
flowchart LR
  use["(when (> 3 1) ...)"] -->|"llama la macro con operandos sin evaluar"| exp["(if (> 3 1) (begin ...) #f)"]
  exp -->|"evalúa en lugar de la forma original"| val["yes done"]
```

```lisp
(defmacro when (test &rest body) `(if ,test (begin ,@body) #f))
(when (> 3 1) (display "yes ") 'done)
(when (< 3 1) (car '()))
```

```text
yes done
#f
```

El segundo uso nunca evalúa `(car '())`: el `if` de la expansión lo salta. Un
procedimiento no podría hacerlo, porque una llamada evalúa primero todos sus
operandos. Esa es la diferencia esencial entre macros y funciones.

La expansión ocurre **cada vez que se evalúa la forma**, en tiempo de
ejecución. Una macro cuyo cuerpo imprime algo lo imprime en cada evaluación de
la forma, y definir un procedimiento que usa la macro todavía no expande nada.
Las formas especiales se reconocen antes que las macros, así que una macro no
puede reemplazar a `if` ni a `define`.

Un `defmacro` mal formado (sin símbolo de nombre, sin lista de parámetros, con
parámetros inválidos o sin cuerpo) es `error: malformed defmacro`.

## Primitivas para macros

| Nombre          | Argumentos | Valor                                                                                                                                          |
| --------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `macroexpand-1` | 1 forma    | si la forma es una lista cuyo primer elemento nombra una macro **del marco global**, el resultado de expandirla una vez; si no, la forma misma |
| `gensym`        | ninguno    | un símbolo nuevo llamado `#:g1`, luego `#:g2`, `#:g3`…, contando desde 1 en cada ejecución                                                     |

```lisp
(defmacro swap! (a b) `(let ((tmp ,a)) (set! ,a ,b) (set! ,b tmp)))
(macroexpand-1 '(swap! x y))
(macroexpand-1 '(+ 1 2))
```

```text
(let ((tmp x)) (set! x y) (set! y tmp))
(+ 1 2)
```

`macroexpand-1` expande un solo paso; una macro recursiva vuelve a mostrar su
propio nombre en el resultado. `gensym` resuelve la **captura de variables**:
una macro que introduce una variable como `tmp` podría chocar con una variable
del mismo nombre en el código del usuario. Un símbolo de `gensym` no se puede
escribir en un programa (`#:` no es sintaxis válida), así que nunca choca. Un
gensym solo es igual a sí mismo.

## Cómo abordarlo

- Agrega un valor de macro que envuelva un procedimiento compuesto. Tu
  impresor, `defmacro` y el caso de listas del evaluador deben conocerlo.
- En el evaluador, después de revisar las formas especiales: si la cabeza es un
  símbolo enlazado a una macro, llama a su procedimiento con los operandos
  **tal como están** y continúa el ciclo de evaluación con el resultado. No
  evalúes la expansión con una llamada anidada, o las llamadas de cola a través
  de macros volverán a crecer la pila.
- Escribe quasiquote como una pequeña función recursiva sobre la plantilla. El
  caso de listas se encarga de insertar: revisa cada elemento antes de recurrir.
- Lleva un solo contador de `gensym` por ejecución del intérprete.

## Pruébalo localmente

```sh
printf '(defmacro when (test &rest body) `(if ,test (begin ,@body) #f))\n(when #t (display "yes ") 1)\n' | python3 main.py
```

Salida esperada: `yes 1`.

## Cuando una prueba falla

- **Se evaluó el argumento de una macro:** pasa los operandos como datos, antes
  de cualquier evaluación.
- **Una macro imprimió `(if …)` en lugar de un valor:** devolviste la expansión
  en vez de evaluarla.
- **`[expand]` se imprimió una vez en lugar de dos:** expande cada vez que se
  evalúa la forma, sin guardar resultados.
- **`` `(,@xs) `` imprimió `((1 2))`:** inserta los elementos, no la lista.
- **El ciclo de 50,000 pasos con `my-if` se cayó:** evalúa la expansión en
  posición de cola.
- **`(my-or2 #f v)` imprimió `#f`:** la macro capturó la `v` del usuario; la
  macro de la prueba usa `gensym`, así que revisa que cada llamada a `gensym`
  devuelva un símbolo nuevo.

## Criterios de aceptación

- [ ] Quasiquote evalúa las partes con unquote de una plantilla.
- [ ] Unquote-splicing inserta los elementos de una lista.
- [ ] Una plantilla sin unquote se comporta como quote.
- [ ] Una macro recibe sus argumentos como código sin evaluar.
- [ ] Define when con un cuerpo `&rest`.
- [ ] Una macro puede omitir un argumento que una función evaluaría.
- [ ] Macroexpand-1 muestra un solo paso de expansión.
- [ ] Evalúa la expansión donde se usó la macro.
- [ ] Expande una macro cada vez que se evalúa su forma.
- [ ] Expande una macro recursiva paso a paso.
- [ ] Usa gensym para no capturar variables de quien llama.
- [ ] Conserva la posición de cola a través de una expansión.
- [ ] Rechaza insertar con `,@` un valor que no es lista.
- [ ] Revisa la aridad de una macro como la de un procedimiento.
- [ ] Rechaza un defmacro sin lista de parámetros.
