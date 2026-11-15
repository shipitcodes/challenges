## Tus procedimientos funcionan; ahora haz posibles los ciclos

Este lenguaje no tiene `while` ni `for`. La iteración se escribe como recursión:
un procedimiento que se llama a sí mismo con argumentos nuevos como última
acción.

```lisp
(define (count-down n) (if (= n 0) 'done (count-down (- n 1))))
(count-down 100000)
```

```text
done
```

Con el evaluador de las etapas anteriores, este programa probablemente se cae.
Cada llamada de Lisp anida unas cuantas llamadas de tu función `evaluar` dentro
del lenguaje anfitrión, así que 100,000 iteraciones necesitan cientos de miles
de marcos del anfitrión: Python lanza `RecursionError` y JavaScript `RangeError`
mucho antes. En esta etapa haces que esos ciclos corran con **pila constante
del anfitrión**, que es lo que significan las
[llamadas de cola propias](https://en.wikipedia.org/wiki/Tail_call "Una llamada hecha como última acción de un procedimiento, que puede reutilizar el marco de quien llama")
en Scheme y en este dialecto.

## Posición de cola

Una expresión está en **posición de cola** cuando su valor se vuelve, sin
cambios, el valor de la llamada a procedimiento que la contiene: después de
ella no queda nada por hacer. En este lenguaje, las posiciones de cola son:

| Forma                         | Posición de cola, si la forma misma está en posición de cola |
| ----------------------------- | ------------------------------------------------------------ |
| el cuerpo de un procedimiento | la última expresión                                          |
| `(if prueba entonces si-no)`  | `entonces` y `si-no`                                         |
| `(cond …)`                    | la última expresión de la cláusula elegida                   |
| `(and …)`, `(or …)`           | el último operando                                           |
| `(begin …)`                   | la última expresión                                          |
| `(let (…) cuerpo …)`          | la última expresión del cuerpo                               |

Todo lo demás **no** está en posición de cola: los operandos de una llamada, la
prueba de un `if` o de una cláusula de `cond`, los inicializadores de `let`, las
expresiones anteriores de un cuerpo y la llamada que hace `apply`. En
`(+ 1 (f x))` la llamada a `f` no es de cola, porque `+` todavía tiene trabajo
pendiente con su resultado.

```mermaid
---
title: Qué llamadas son de cola en este procedimiento
---
flowchart TD
  body["(define (loop n acc) …)"] --> ifn["(if (= n 0) acc (loop (- n 1) (+ acc n)))"]
  ifn --> test["prueba (= n 0): no es de cola"]
  ifn --> thenb["acc: de cola"]
  ifn --> elseb["(loop …): llamada de cola"]
  elseb --> ops["operandos (- n 1), (+ acc n): no son de cola"]
```

## El requisito

- Un programa puede hacer cualquier cantidad de llamadas en posición de cola
  sin hacer crecer la pila del anfitrión. Las pruebas ejecutan ciclos de 50,000
  y 100,000 iteraciones, por cada posición de cola de la tabla, incluida la
  recursión mutua entre dos procedimientos.
- Las llamadas que no están en posición de cola se siguen anidando normalmente:
  el trabajo pendiente se conserva y termina después. Las pruebas nunca dejan
  más de 100 llamadas que no son de cola pendientes.
- Los resultados, el orden de la salida y los errores son exactamente los de
  antes; solo cambia el uso de la pila. Un error lanzado tras 100,000 llamadas
  de cola se reporta como cualquier otro.

Cada prueba de esta etapa tiene 20 segundos. Un intérprete razonable que
recorre el árbol termina estos ciclos en unos cuantos segundos como mucho,
incluso en Python; si te acercas al límite, busca entornos o listas que se
copian en cada llamada.

## Cómo abordarlo

La técnica habitual convierte la recursión de cola del evaluador en un ciclo.
En lugar de **devolver el resultado de evaluar** la expresión en posición de
cola, reemplaza la expresión actual (y, en las llamadas, el entorno actual) y
vuelve a iterar:

```text
evaluar(expr, entorno):
  ciclo:
    …
    si expr es (if prueba entonces si-no):
      expr = entonces si verdadero(evaluar(prueba, entorno)) si no si-no   # sin recursión
      continuar
    …
```

Para una llamada a un procedimiento compuesto: evalúa operador y operandos como
siempre (esas son llamadas anidadas), enlaza el marco nuevo, evalúa con
llamadas anidadas todas las expresiones del cuerpo excepto la última, luego pon
en `expr` la última expresión del cuerpo y en `entorno` el marco nuevo, y vuelve
a iterar. Haz lo mismo con cada fila de la tabla de posiciones de cola. Las
primitivas siguen devolviendo su valor directamente.

Una alternativa es un
[trampolín](<https://en.wikipedia.org/wiki/Trampoline_(computing)> "Un ciclo que llama repetidamente funciones que devuelven el siguiente paso a ejecutar"):
devolver un objeto de "llamada de cola pendiente" a un ciclo conductor. En
cualquier caso, subir el límite de recursión del anfitrión no es una solución:
solo mueve la caída de lugar.

Lleva la cuenta de qué marco de llamada se está ejecutando, aunque todavía no
imprimas nada: en la etapa 11 los errores muestran una traza de procedimientos
activos, y ahí una llamada de cola **reemplaza** a quien la hizo en lugar de
sumarse.

## Pruébalo localmente

```sh
printf "(define (count-down n) (if (= n 0) 'done (count-down (- n 1))))\n(count-down 100000)\n" | python3 main.py
```

## Cuando una prueba falla

- **`RecursionError`, `Maximum call stack size exceeded` o una caída:** alguna
  posición de cola todavía usa recursión. Prueba cada forma de la tabla en un
  ciclo de 100,000 pasos para encontrar cuál.
- **Solo falla la versión con `cond`, `and`/`or` o `let`:** esa forma evalúa su
  última expresión con una llamada anidada en vez de iterar.
- **Falla el ciclo con un `define` interno:** la última expresión del cuerpo
  debe iterar aunque haya expresiones antes.
- **`(build 10)` devolvió una lista incorrecta:** trataste como de cola una
  llamada que no lo es y se perdió el `cons` pendiente.
- **Se agota el tiempo:** busca copias de marcos o de listas de argumentos en
  cada iteración.

## Criterios de aceptación

- [ ] Cuenta 100,000 llamadas de cola sin crecer la pila.
- [ ] Suma 1..100,000 con un acumulador.
- [ ] La recursión mutua de cola llega a 100,000 niveles.
- [ ] Trata el final de una cláusula de cond como posición de cola.
- [ ] Trata el último operando de and/or como posición de cola.
- [ ] Trata el final de let y begin como posición de cola.
- [ ] Mantiene la última expresión del cuerpo en posición de cola.
- [ ] Ejecuta un ciclo de cola que llama una closure en cada paso.
- [ ] La recursión ordinaria sigue construyendo resultados al regresar.
- [ ] Conserva el orden de la salida dentro de un ciclo de cola.
- [ ] Reporta un error lanzado tras 100,000 llamadas de cola.
