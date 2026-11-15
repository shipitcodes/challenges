## Tus procedimientos recuerdan un entorno; ahora apóyate en eso

En la etapa anterior cada procedimiento compuesto guardaba el entorno donde se
evaluó su `lambda`, y cada marco de llamada lo usaba como padre. Casi todas las
pruebas definían procedimientos en el nivel superior, donde ese entorno es
simplemente el marco global. Esta etapa trata de procedimientos creados
**dentro de otras llamadas**: mantienen vivo el marco de la llamada que los
creó, aun después de que esa llamada terminó. Un procedimiento junto con su
entorno capturado es una
[closure](<https://en.wikipedia.org/wiki/Closure_(computer_programming)> "Una función empaquetada con el entorno del que vienen sus variables libres").

Si tu implementación de la etapa 7 ya usaba el entorno guardado como padre de
cada marco de llamada, casi toda esta etapa pasa de inmediato. Las pruebas fijan
los comportamientos que un atajo rompería.

## Las reglas, con precisión

- **Las variables libres se resuelven léxicamente.** Un nombre que no es
  parámetro ni definición local se busca a partir del marco donde se **creó**
  el procedimiento, nunca desde el marco de quien lo llama.
- **Los marcos se comparten, no se copian.** Una closure guarda una referencia
  a su marco. Si después un `define` o un `set!` cambia ese marco, la closure ve
  el cambio. Dos closures creadas por la misma llamada comparten el mismo marco.
- **Cada llamada crea un marco nuevo.** Dos llamadas al mismo constructor
  producen closures independientes.
- **La búsqueda ocurre cuando se ejecuta el cuerpo.** Una variable libre sin
  enlace solo es un error cuando se llama el procedimiento y el cuerpo llega a
  ella.

```mermaid
---
title: add5 conserva el marco de la llamada (make-adder 5)
---
flowchart LR
  call["marco de (add5 10): x = 10"] -->|padre| made["marco de (make-adder 5): n = 5"]
  made -->|padre| global["marco global: make-adder, add5"]
```

```lisp
(define (make-adder n) (lambda (x) (+ x n)))
(define add5 (make-adder 5))
(add5 10)
add5
```

```text
15
#<procedure:add5>
```

`add5` se imprime con nombre porque `define` nombra al procedimiento anónimo que
devolvió `make-adder` (etapa 7).

### Léxico, no dinámico

```lisp
(define x 'global)
(define (show-x) x)
(let ((x 'local)) (show-x))
(define (call-with-x x) (show-x))
(call-with-x 'param)
```

```text
global
global
```

`show-x` se creó en el marco global, así que su `x` es el global sin importar
qué enlaces existan donde se le llama. Un intérprete que buscara `x` en el
marco de quien llama imprimiría `local` y `param`: eso es _ámbito dinámico_, y
este lenguaje no lo tiene.

### Estado privado y mutable

```lisp
(define (make-counter) (let ((n 0)) (lambda () (set! n (+ n 1)) n)))
(define c1 (make-counter))
(define c2 (make-counter))
(c1)
(c1)
(c2)
```

```text
1
2
1
```

Cada llamada a `make-counter` crea un marco de `let` nuevo con su propio `n`;
`set!` actualiza el marco que capturó la closure. Un `define` interno funciona
igual: vive en el marco de la llamada y es invisible desde afuera, así que
después de `(define (make-greeter g) (define (greet name) (list g name)) greet)`
el símbolo `greet` sigue sin enlace en el nivel superior.

## Cómo abordarlo

- Asegúrate de que el padre de cada marco de llamada sea el entorno **del
  procedimiento**, no el entorno donde se evalúa la llamada.
- Nunca copies entornos al crear una closure ni al llamarla: guarda
  referencias. Copiar rompe el estado compartido y las definiciones
  posteriores.
- Mantén los marcos mutables: `define` y `set!` escriben en ellos después de que
  la closure existe.
- Nada de esto requiere formas especiales ni primitivas nuevas; las pruebas
  reutilizan las etapas 4 a 7.

## Pruébalo localmente

```sh
printf "(define x 'global)\n(define (show-x) x)\n(let ((x 'local)) (show-x))\n" | python3 main.py
```

Debe imprimir `global`.

## Cuando una prueba falla

- **`(show-x)` imprimió `local`:** resolviste la variable libre en el entorno
  de quien llama.
- **Los dos contadores comparten la cuenta:** el marco se creó una sola vez en
  lugar de una por llamada, o la closure capturó el marco global.
- **Un contador siempre devuelve 1:** `set!` actualizó una copia del marco.
- **`(get-y)` falló después de `(define y 1)`:** la closure copió el entorno al
  crearse en lugar de referenciarlo.
- **`greet` se veía en el nivel superior:** un `define` interno escribió en el
  marco global.

## Criterios de aceptación

- [ ] Una lambda devuelta conserva las variables de su marco.
- [ ] Cada llamada crea una closure independiente.
- [ ] Los contadores conservan estado privado entre llamadas.
- [ ] Resuelve variables libres léxicamente, no dinámicamente.
- [ ] Ve definiciones y cambios posteriores en el marco capturado.
- [ ] Dos closures de la misma llamada comparten estado.
- [ ] Los procedimientos currificados capturan un argumento a la vez.
- [ ] Compone procedimientos, incluidas primitivas.
- [ ] Mantiene privadas las definiciones internas de la llamada.
- [ ] Un procedimiento interno se llama a sí mismo y lee parámetros externos.
- [ ] Una lambda creada dentro de let conserva su marco.
- [ ] Reporta una variable libre sin enlace solo al llamar.
