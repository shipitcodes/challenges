## Ya llamas procedimientos; ahora controla qué se evalúa

Una llamada a procedimiento evalúa **todos** sus operandos antes de ejecutarse.
Eso es justo lo incorrecto para una condicional: `(if (= d 0) 0 (/ n d))` no
debe dividir cuando `d` vale cero. Las formas especiales deciden cuáles de sus
partes se evalúan y cuándo. En esta etapa agregas las formas que eligen,
secuencian y asignan, además de los dos primeros procedimientos de salida.

## La verdad: solo `#f` es falso

Todas las condicionales del lenguaje usan una regla: **`#f` es falso y
cualquier otro valor es verdadero**, incluidos `0`, `()` y `""`. Esto es
distinto de Python y JavaScript, donde `0` y `""` cuentan como falsos; no dejes
que la regla del lenguaje anfitrión se cuele en el intérprete.

```lisp
(if 0 'true 'false)
(if '() 'true 'false)
(not 0)
```

```text
true
true
#f
```

## Formas especiales nuevas

| Forma                        | Evaluación                                                                               | Valor                                                         |
| ---------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `(if prueba entonces si-no)` | evalúa `prueba` y luego **solo una** de `entonces` / `si-no`                             | el valor de la rama elegida                                   |
| `(cond (prueba expr …) …)`   | prueba las cláusulas en orden; la primera con `prueba` verdadera ejecuta sus expresiones | la última expresión de esa cláusula; void si ninguna coincide |
| `(begin expr …)`             | evalúa las expresiones en orden                                                          | la última                                                     |
| `(and expr …)`               | de izquierda a derecha, se detiene en el primer `#f`                                     | `#f` o el último valor; `(and)` es `#t`                       |
| `(or expr …)`                | de izquierda a derecha, se detiene en el primer valor verdadero                          | ese valor, o `#f`; `(or)` es `#f`                             |
| `(set! nombre expr)`         | evalúa `expr` y luego actualiza el enlace **existente más cercano** de `nombre`          | void                                                          |

- `if` exige las dos ramas: `(if c x)` está mal formado. Usa `cond` cuando solo
  importa una rama.
- Una cláusula de `cond` es una lista con una prueba y al menos una expresión.
  La prueba de la última cláusula puede ser el símbolo `else`, que siempre
  coincide. `else` en cualquier otra cláusula está mal formado.
- `begin` necesita al menos una expresión y **no** crea un marco.
- `set!` nunca crea un enlace: un nombre sin enlace es
  `error: unbound symbol: <nombre>`.

Como en la etapa 4, cada forma especial revisa su forma completa antes de
evaluar algo, y una forma incorrecta es `error: malformed <palabra clave>`
(`malformed if`, `malformed cond`, `malformed begin`, `malformed set!`).

```lisp
(cond ((display "evaluated?") 1) oops)
```

stdout queda vacío y stderr empieza con `error: malformed cond`: la segunda
cláusula no es válida, así que la primera prueba nunca se ejecuta.

## Primitivas nuevas

| Nombre    | Argumentos | Efecto y valor                                                    |
| --------- | ---------- | ----------------------------------------------------------------- |
| `not`     | 1 valor    | `#t` si el valor es `#f`; si no, `#f`                             |
| `equal?`  | 2 valores  | `#t` si tienen el mismo tipo y contenido (ver abajo)              |
| `display` | 1 valor    | escribe el valor en **forma de despliegue** en stdout; valor void |
| `newline` | ninguno    | escribe un salto de línea en stdout; valor void                   |

`equal?` compara enteros, cadenas, símbolos y booleanos por valor, listas
elemento por elemento y procedimientos por identidad. Una cadena nunca es igual
a un símbolo.

### Forma de despliegue frente a forma escrita

`display` escribe como el impresor, salvo que las cadenas, a cualquier
profundidad, aparecen como su texto crudo: sin comillas ni escapes. No agrega
salto de línea. Los resultados de nivel superior se siguen imprimiendo en forma
escrita, así que puedes ver ambas lado a lado:

```lisp
(display "a\"b")
(newline)
"a\"b"
(display '("x" y 1))
```

```text
a"b
"a\"b"
(x y 1)
```

La salida de `display` y los resultados impresos comparten stdout, en el orden
en que ocurren. Los valores void (de `display`, `newline`, `define`, `set!` o un
`cond` sin coincidencia) no imprimen nada en el nivel superior, pero son
valores reales:

```lisp
(list (cond (#f 1)) (define z 0))
```

```text
(#<void> #<void>)
```

## El orden de evaluación es parte del contrato

Con `display` el orden se vuelve visible, así que aquí está con precisión: en
una llamada, **primero el operador, luego los operandos de izquierda a
derecha**, y solo después la revisión de que el operador sea un procedimiento.

```lisp
((begin (display "f") list) (begin (display "a") 1) (begin (display "b") 2))
```

```text
fab(1 2)
```

`(5 (display "evaluated"))` imprime `evaluated` y luego falla con
`error: not a procedure: 5`.

## Cómo abordarlo

- Cada forma es una rama de tu evaluador que decide qué evaluar. Escribe una
  sola función de verdad, `el valor no es #f`, y úsala en todas partes. En
  Python compara con `is False`, porque `0 == False`.
- `set!` recorre los marcos como una búsqueda y luego escribe en el marco donde
  encontró el nombre.
- `display` necesita el mismo impresor con una opción para las cadenas.
- Estructura `if`, `cond`, `and`, `or` y `begin` para que su última expresión se
  evalúe "en lugar" de la forma completa. La etapa 9 depende de eso.

## Pruébalo localmente

```sh
printf '(define x 1)\n(let ((x 10)) (set! x 20) (display x) (newline))\nx\n' | python3 main.py
```

Salida esperada: `20` en la primera línea (de `display` más `newline`) y luego
`1`.

## Cuando una prueba falla

- **`(if 0 …)` tomó la rama si-no:** usaste la noción de verdad del lenguaje
  anfitrión.
- **`(not 0)` devolvió `#t`:** la misma causa.
- **`(and 1 2 3)` devolvió `#t`:** `and` devuelve el último valor, no un
  booleano.
- **`display` imprimió comillas:** las cadenas aparecen crudas en forma de
  despliegue.
- **Un `display` de nivel superior agregó una línea vacía:** void no imprime
  nada.
- **`set!` creó una variable:** debe fallar con nombres sin enlace.
- **Apareció salida antes de `malformed cond`:** revisa primero la forma
  completa.

## Criterios de aceptación

- [ ] If elige una rama.
- [ ] Solo `#f` es falso: `0`, `()` y `""` cuentan como verdaderos.
- [ ] Nunca evalúa la rama que no se toma.
- [ ] Display escribe texto crudo y los resultados se imprimen escapados.
- [ ] Begin evalúa en orden y devuelve el último valor.
- [ ] Cond ejecuta la primera cláusula cuya prueba es verdadera.
- [ ] Un cond sin coincidencia da void, que el nivel superior no imprime.
- [ ] And/or devuelven el valor decisivo y se detienen antes.
- [ ] Set! cambia el enlace existente más cercano.
- [ ] Rechaza set! de un símbolo sin enlace.
- [ ] Equal? compara valores estructuralmente.
- [ ] Evalúa el operador y luego los operandos de izquierda a derecha.
- [ ] Evalúa los operandos antes de rechazar algo que no es procedimiento.
- [ ] Rechaza un if sin alternativa.
- [ ] Revisa la forma completa antes de evaluarla.
