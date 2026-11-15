## Ya llamas primitivas; ahora deja que los programas definan procedimientos

Tu intérprete llama primitivas y controla la evaluación con formas especiales.
Ahora los programas crean sus propios procedimientos con `lambda`. Un
procedimiento de usuario es un valor como cualquier otro: se puede enlazar con
`define`, pasar a otro procedimiento o devolver. Esta etapa cubre crearlos y
llamarlos; la siguiente explora lo que capturan.

## `lambda` crea un procedimiento compuesto

```lisp
((lambda (x) (* x x)) 5)
```

```text
25
```

`(lambda (parámetro …) cuerpo …)` no ejecuta nada. Devuelve un **procedimiento
compuesto** que recuerda tres cosas: su lista de parámetros, su cuerpo (una o
más expresiones) y el entorno en el que se evaluó la `lambda`.

Al llamar un procedimiento compuesto:

1. La llamada funciona como en la etapa 5: el operador y luego los operandos de
   izquierda a derecha.
2. Revisa la aridad.
3. Crea un **marco nuevo** cuyo padre es el entorno que recuerda el
   procedimiento y enlaza cada parámetro a su argumento.
4. Evalúa las expresiones del cuerpo en orden en ese marco; el valor de la
   llamada es el de la última.

```mermaid
---
title: La llamada (square 6)
---
flowchart LR
  call["marco de la llamada: x = 6"] -->|padre| def["entorno donde se creó square (global)"]
```

El cuerpo se ejecuta en **cada llamada**, nunca al definir el procedimiento, y
los nombres del cuerpo se buscan en ese momento. Por eso funciona la recursión:
cuando `fact` se ejecuta, `fact` ya está enlazado en el marco global.

```lisp
(define (fact n) (if (= n 0) 1 (* n (fact (- n 1)))))
(fact 18)
```

```text
6402373705728000
```

## La forma corta de define y los nombres de procedimientos

`(define (nombre parámetro …) cuerpo …)` es una abreviatura de
`(define nombre (lambda (parámetro …) cuerpo …))` y le da al procedimiento el
nombre `nombre`. En general, cuando `define` enlaza un procedimiento compuesto
que todavía no tiene nombre, el procedimiento toma ese nombre. Un procedimiento
que ya tiene nombre lo conserva, y `let` nunca nombra nada.

| Valor                              | Se imprime como       |
| ---------------------------------- | --------------------- |
| procedimiento compuesto con nombre | `#<procedure:square>` |
| procedimiento compuesto anónimo    | `#<procedure>`        |
| primitiva                          | `#<builtin:car>`      |

```lisp
(lambda (x) x)
(define id (lambda (x) x))
id
(let ((f (lambda () 1))) f)
```

```text
#<procedure>
#<procedure:id>
#<procedure>
```

## Parámetros, `&rest` y aridad

Una lista de parámetros contiene símbolos distintos. Puede terminar con
`&rest nombre`: el procedimiento acepta entonces cualquier cantidad de
argumentos extra y `nombre` queda enlazado a una lista nueva con ellos (puede
estar vacía).

```lisp
(define (first-and-more x &rest more) (list x more))
(first-and-more 1)
(first-and-more 1 2 3)
```

```text
(1 ())
(1 (2 3))
```

Los errores de aridad usan la **etiqueta** del procedimiento: su nombre, o
`lambda` cuando es anónimo. Se lanzan antes de que exista el marco nuevo.

| Situación             | Mensaje                                                    |
| --------------------- | ---------------------------------------------------------- |
| parámetros fijos      | `pair: arity mismatch: expected 2, got 1`                  |
| procedimiento anónimo | `lambda: arity mismatch: expected 1, got 0`                |
| con `&rest`           | `at-least-one: arity mismatch: expected at least 1, got 0` |

Una lista de parámetros que no sea una lista de símbolos distintos, que ponga
mal `&rest` (debe ir seguido de exactamente un símbolo, al final) o una `lambda`
sin cuerpo es `error: malformed lambda`. Los mismos problemas en la forma corta
son `error: malformed define`.

## `apply`

| Nombre  | Argumentos                   | Valor                                                                                 |
| ------- | ---------------------------- | ------------------------------------------------------------------------------------- |
| `apply` | un procedimiento y una lista | el resultado de llamar el procedimiento con los elementos de la lista como argumentos |

```lisp
(apply + '(1 2 3))
```

```text
6
```

`(apply + 1)` falla con `error: apply: expected list, got 1`, y un primer
argumento que no es procedimiento falla con
`apply: expected procedure, got <valor>`.

## Cómo abordarlo

- Agrega un tipo de procedimiento compuesto con parámetros, parámetro rest,
  cuerpo, entorno y un nombre opcional. Tu impresor y tu camino de llamada deben
  manejarlo junto a las primitivas.
- Reutiliza una sola función de "enlazar argumentos" para revisar la aridad y
  crear el marco; la etapa 10 la vuelve a usar para las macros.
- Los parámetros ocultan los globales solo dentro del marco de la llamada; el
  enlace global queda intacto después.
- La recursión que no es de cola nunca pasa de 100 llamadas pendientes en las
  pruebas. Aun así, el límite de recursión predeterminado de Python puede
  quedarse corto para un evaluador que usa varios marcos del anfitrión por
  llamada de Lisp; la plantilla de Python lo sube a 10,000.

## Pruébalo localmente

```sh
printf '(define (square x) (* x x))\n(square 6)\nsquare\n' | python3 main.py
printf '(define (pair a b) (list a b))\n(pair 1)\n' | python3 main.py; echo "exit=$?"
```

## Cuando una prueba falla

- **El `define` de un procedimiento imprimió algo:** sigue siendo void.
- **`id` se imprimió como `#<procedure>`:** `define` debe nombrar a un
  procedimiento anónimo.
- **La lambda enlazada con let mostró un nombre:** solo `define` da nombres.
- **`(f 1)` cambió el `x` global:** crea un marco nuevo en cada llamada.
- **`(all)` falló en vez de devolver `()`:** un parámetro rest acepta cero
  argumentos extra.
- **El cuerpo se ejecutó al definir el procedimiento:** `lambda` solo guarda el
  cuerpo.

## Criterios de aceptación

- [ ] Aplica una expresión lambda de inmediato.
- [ ] La forma corta de define crea un procedimiento con nombre.
- [ ] Define nombra un procedimiento anónimo; let no.
- [ ] Ejecuta un cuerpo de varias expresiones y devuelve la última.
- [ ] Llama procedimientos con cero y tres parámetros.
- [ ] La recursión calcula factoriales exactos.
- [ ] Pasa procedimientos, incluidas primitivas, como argumentos.
- [ ] `&rest` reúne los argumentos restantes en una lista.
- [ ] Apply llama un procedimiento con una lista de argumentos.
- [ ] Los parámetros ocultan globales solo durante la llamada.
- [ ] Evalúa el cuerpo solo cuando se llama al procedimiento.
- [ ] Reporta errores de aridad con el nombre del procedimiento.
- [ ] Etiqueta como lambda a los procedimientos anónimos en errores.
- [ ] Exige los parámetros fijos antes de `&rest`.
- [ ] Rechaza nombres de parámetro repetidos.
- [ ] Rechaza apply sin lista de argumentos.
