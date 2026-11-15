## Ya evalúas átomos y enlaces; ahora llama procedimientos

Tu evaluador maneja átomos, símbolos, `quote`, `define` y `let`. Ahora cualquier
otra lista se vuelve una **llamada a procedimiento**, y el entorno global
empieza con las primeras **primitivas** del lenguaje: aritmética entera,
comparaciones y operaciones de listas. Todo lo de la etapa anterior sigue
funcionando.

## Llamar un procedimiento

Una lista que no es forma especial es una aplicación `(operador operando …)`:

1. Evalúa el operador. Es una expresión común: `+`, un símbolo enlazado a un
   procedimiento o `((car (list * +)) 6 7)`.
2. Evalúa los operandos de izquierda a derecha.
3. Si el valor del operador no es un procedimiento, falla con
   `error: not a procedure: <valor en forma escrita>`, por ejemplo
   `error: not a procedure: "f"`.
4. Revisa la aridad, luego los tipos de los argumentos y después calcula.

La lista vacía `()` sigue evaluándose a sí misma; no es una llamada.

## Primitivas

| Nombre                | Argumentos                    | Resultado                                                    |
| --------------------- | ----------------------------- | ------------------------------------------------------------ |
| `+`                   | cualquier cantidad de enteros | la suma; `(+)` es `0`                                        |
| `*`                   | cualquier cantidad de enteros | el producto; `(*)` es `1`                                    |
| `-`                   | al menos 1 entero             | `(- a)` es `−a`; si hay más, `a` menos cada uno de los demás |
| `/`                   | exactamente 2 enteros         | cociente truncado hacia cero                                 |
| `remainder`           | exactamente 2 enteros         | residuo con el signo del dividendo                           |
| `modulo`              | exactamente 2 enteros         | residuo con el signo del divisor                             |
| `=` `<` `>` `<=` `>=` | al menos 2 enteros            | `#t` si cada par adyacente cumple la relación                |
| `list`                | cualquier cantidad de valores | una lista nueva con los argumentos                           |
| `cons`                | un valor y una lista          | una lista nueva con el valor al frente                       |
| `car`                 | una lista no vacía            | su primer elemento                                           |
| `cdr`                 | una lista no vacía            | una lista nueva sin el primer elemento                       |
| `null?`               | cualquier valor               | `#t` solo para la lista vacía                                |

Las primitivas son valores. Se imprimen como `#<builtin:nombre>`, se pueden
pasar como argumento y enlazar a otros nombres; los mensajes de error siempre
usan el nombre propio de la primitiva.

```lisp
+
(define plus +)
(plus 2 3)
```

```text
#<builtin:+>
5
```

Todas las listas son listas _propias_: una secuencia que termina en `()`. Este
dialecto no tiene pares con punto, así que el segundo argumento de `cons` debe
ser una lista.

## Enteros exactos, iguales en todos los lenguajes

No hay números de punto flotante. Todo valor entero, incluido cada resultado
intermedio, debe estar dentro de ±(2^53 − 1), el rango en el que todos los
tracks representan enteros con exactitud. `+`, `-` y `*` combinan sus argumentos
de izquierda a derecha y revisan **cada** resultado intermedio; salirse del
rango es un error, nunca una pérdida silenciosa de precisión.

La división es donde los lenguajes anfitriones no se ponen de acuerdo, así que
el dialecto la define:

$$
\begin{aligned}
(/\ a\ b) &= \operatorname{trunc}(a / b) \\
(\mathrm{remainder}\ a\ b) &= a - b \cdot \operatorname{trunc}(a / b) \\
(\mathrm{modulo}\ a\ b) &= a - b \cdot \lfloor a / b \rfloor
\end{aligned}
$$

```lisp
(/ -7 2)
(remainder -7 2)
(modulo -7 2)
(modulo 7 -2)
```

```text
-3
-1
1
-1
```

[`//` y `%` de Python](ref:integer-division "Cómo redondea el lenguaje anfitrión la división entera y qué signo da a su residuo") redondean hacia menos infinito, mientras que el `%`
de JavaScript trunca. Úsalos solo donde coincidan con las definiciones de
arriba y prueba operandos negativos. En JavaScript, `Number.isSafeInteger`
después de cada operación detecta el desbordamiento sin falla: cuando el
resultado exacto sale del rango, el redondeado también.

## Errores

Primero se revisa la aridad; después los argumentos, de izquierda a derecha. Los
errores de ejecución terminan el programa con código 1 (etapa 4).

| Error                               | Mensaje                                               |
| ----------------------------------- | ----------------------------------------------------- |
| aridad fija                         | `car: arity mismatch: expected 1, got 2`              |
| aridad mínima                       | `<: arity mismatch: expected at least 2, got 1`       |
| tipo incorrecto                     | `+: expected integer, got "2"`                        |
| lista vacía en car/cdr              | `car: expected non-empty list, got ()`                |
| algo que no es lista en cons        | `cons: expected list, got 2`                          |
| divisor cero                        | `/: division by zero` (también `remainder`, `modulo`) |
| fuera de rango                      | `*: integer overflow` (también `+`, `-`)              |
| llamar algo que no es procedimiento | `not a procedure: 5`                                  |

Las palabras de tipo son `integer`, `list` y `non-empty list`. El valor
problemático se imprime en forma escrita, así que una cadena conserva sus
comillas. Las comparaciones revisan que todos los argumentos sean enteros antes
de comparar.

```lisp
(+ 1 1)
(/ 1 0)
(+ 2 2)
```

stdout es `2`; stderr empieza con `error: /: division by zero`; código 1.

## Cómo abordarlo

- Representa una primitiva como un valor con nombre, aridad (mínima y máxima
  opcional) y una función del lenguaje anfitrión. Pon todas en el marco global
  antes de evaluar el programa.
- Escribe la revisión de aridad una sola vez, para todas las primitivas.
- Mantén simple la representación de listas. Los arreglos o listas del
  anfitrión sirven; copiar en `cons` y `cdr` está bien con los tamaños de las
  pruebas (máximo 1,000 elementos).
- En Python, `True` también es `int`: `(+ 1 #t)` debe ser un error de tipo, así
  que revisa booleanos primero.
- En JavaScript, `(a - a % b) / b` calcula un cociente truncado sin problemas
  de redondeo.
- Revisa los [enteros seguros](ref:safe-integer "Enteros que todos los tracks representan con exactitud") después de cada paso, no solo en el resultado
  final.

## Pruébalo localmente

```sh
printf '(+ 1 (* 2 3))\n(/ -7 2)\n(cons 0 (list 1 2))\n' | python3 main.py
printf '(* 3 3002399751580331)\n' | python3 main.py; echo "exit=$?"
```

El primero imprime `7`, `-3` y `(0 1 2)`. El segundo reporta
`error: *: integer overflow` y `exit=1`.

## Cuando una prueba falla

- **`(/ -7 2)` dio `-4`:** usaste división con piso.
- **`(modulo -7 2)` dio `-1`:** el `%` de JavaScript es un residuo, no un
  módulo.
- **Se imprimió `9007199254740992` en lugar de un desbordamiento:** revisa el
  rango después de cada operación.
- **`(car 1 2)` reportó un error de tipo:** la aridad va antes que los tipos.
- **El error de tipo muestra `2` en lugar de `"2"`:** imprime el valor en forma
  escrita.
- **`#<builtin:+>` se ve distinto:** las primitivas se imprimen exactamente así,
  con el nombre con el que se crearon.

## Criterios de aceptación

- [ ] Evalúa `+`, `-`, `*` n-arios con identidades y negación.
- [ ] La división trunca hacia cero con cualquier signo.
- [ ] Remainder toma el signo del dividendo y modulo el del divisor.
- [ ] Las comparaciones se encadenan con varios argumentos.
- [ ] Construye y separa listas con `list`, `cons`, `car`, `cdr`, `null?`.
- [ ] Las primitivas son valores que se imprimen como `#<builtin:name>`.
- [ ] Evalúa la posición del operador como cualquier expresión.
- [ ] Mantiene exactos los resultados hasta 2^53 − 1.
- [ ] Reporta desbordamiento entero en lugar de perder precisión.
- [ ] Reporta la división entre cero.
- [ ] Un error de tipo nombra al procedimiento y muestra el valor.
- [ ] Rechaza `car` de la lista vacía.
- [ ] Rechaza `cons` sobre algo que no es lista.
- [ ] Revisa la aridad fija antes que los tipos.
- [ ] Revisa la aridad mínima de primitivas variádicas.
- [ ] Rechaza llamar un valor que no es procedimiento.
