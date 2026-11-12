## Tu lenguaje está completo; ahora hazlo agradable de usar

Tu intérprete tiene closures, llamadas de cola y macros. Le faltan dos cosas
para sentirse como un lenguaje real: una **biblioteca estándar** y **mensajes de
error que digan dónde** ocurrió el error. Esta etapa agrega ambas, y se
encuentran en un lugar interesante: la biblioteca está escrita en Lisp, así que
sus procedimientos aparecen en las trazas de error como cualquier procedimiento
del usuario.

## El preludio: una biblioteca escrita en Lisp

Antes de evaluar el programa, el intérprete evalúa el siguiente **preludio** en
el marco global, sin imprimir nada. Cópialo tal cual en tu intérprete (como
cadena) y ejecútalo con tu propio lector y evaluador. Su texto exacto es parte
del contrato, porque determina los nombres de los procedimientos y las líneas
de la traza.

```lisp
(define (foldl f acc xs)
  (if (null? xs)
      acc
      (foldl f (f acc (car xs)) (cdr xs))))

(define (map f xs)
  (if (null? xs)
      '()
      (cons (f (car xs)) (map f (cdr xs)))))

(define (filter keep? xs)
  (cond ((null? xs) '())
        ((keep? (car xs)) (cons (car xs) (filter keep? (cdr xs))))
        (else (filter keep? (cdr xs)))))

(define (reverse xs)
  (foldl (lambda (acc x) (cons x acc)) '() xs))

(define (append xs ys)
  (foldl (lambda (acc x) (cons x acc)) ys (reverse xs)))

(define (length xs)
  (foldl (lambda (n x) (+ n 1)) 0 xs))
```

Son procedimientos compuestos comunes: `map` se imprime como
`#<procedure:map>`, mientras que `car` sigue siendo `#<builtin:car>`. Un
programa puede redefinir cualquiera de ellos. El preludio solo usa lo que
construiste en las etapas 4 a 9, así que si no carga, alguna función anterior
está incompleta.

```lisp
(map (lambda (x) (* x x)) '(1 2 3))
(filter (lambda (x) (> x 1)) '(1 2 3))
(foldl + 0 '(1 2 3 4))
```

```text
(1 4 9)
(2 3)
10
```

## Lanzar errores desde los programas

| Nombre  | Argumentos                         | Efecto                                                                                                                  |
| ------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `error` | una cadena y luego cualquier valor | lanza un error de ejecución; el mensaje es la cadena seguida de cada valor en **forma escrita**, separados por espacios |

`(error "cannot divide" 1 "by zero")` lanza
`error: cannot divide 1 "by zero"`. Un primer argumento que no es cadena es un
error de tipo: `error: error: expected string, got oops`.

## Trazas

A partir de esta etapa, el reporte de un error de ejecución en stderr continúa
después de la línea `error:` con la **traza**: una línea por cada marco activo,
del más interno al más externo, y una línea final para la forma de nivel
superior.

```text
error: <mensaje>
  at <etiqueta>
  …
  at top level (line <N>)
```

Cada línea de marco lleva dos espacios, `at` y la etiqueta del procedimiento
(su nombre, o `lambda`). `N` es la línea donde empieza la forma de nivel
superior que se estaba evaluando (la línea de su primer token). Las etapas
anteriores solo revisaban la primera línea, así que todas sus pruebas siguen
pasando.

```lisp
(define (inv x) (/ 1 x))
(define (inv-all xs) (map inv xs))

(inv-all '(1 2 0))
```

```text
error: /: division by zero
  at inv
  at map
  at map
  at map
  at top level (line 4)
```

### Qué marcos están activos

- Se agrega un marco cuando un procedimiento compuesto empieza a ejecutarse,
  incluidos los del preludio y las `lambda`, y se quita cuando regresa
  normalmente.
- Una llamada en **posición de cola reemplaza** el marco del procedimiento en
  cuyo cuerpo ocurre (etapa 9). Si no hay ningún procedimiento ejecutándose
  (directamente en una forma de nivel superior), no hay nada que reemplazar y
  el marco se agrega.
- Las primitivas nunca tienen marco. El procedimiento que llama `apply` obtiene
  un marco nuevo: esa llamada nunca es de cola.
- El procedimiento de una macro obtiene un marco, con el nombre de la macro,
  mientras calcula la expansión; la expansión se ejecuta sin él.
- Un error de aridad ocurre antes de que el procedimiento llamado empiece, así
  que este no aparece en la traza.

En el ejemplo, `inv-all` llama a `map` en posición de cola, así que `map` lo
reemplaza. Cada nivel de `map` se llama a sí mismo dentro de `cons`, que no es
una llamada de cola, así que tres marcos de `map` siguen activos cuando falla
`inv`. Compara un ciclo de cola con una recursión que no es de cola:

```lisp
(define (f n) (if (= n 0) (car '()) (f (- n 1))))
(f 3)
```

```text
error: car: expected non-empty list, got ()
  at f
  at top level (line 2)
```

```lisp
(define (g n) (if (= n 0) (car '()) (+ 1 (g (- n 1)))))
(g 2)
```

```text
error: car: expected non-empty list, got ()
  at g
  at g
  at g
  at top level (line 2)
```

Un error lanzado directamente por una forma de nivel superior solo tiene la
última línea; por ejemplo, `(car '())` sola da `  at top level (line 1)`
después del mensaje.

## Cómo abordarlo

- Lleva tu propia pila de etiquetas de marcos en el intérprete, separada de la
  pila de llamadas del anfitrión. Agrega cuando un procedimiento compuesto
  empieza, sobrescribe el tope en una llamada de cola que ocurre dentro de un
  procedimiento en ejecución y quita al regresar normalmente.
- Cuando un error se propaga, el anfitrión deshace su pila; asegúrate de que tu
  pila de marcos siga describiendo el momento del error. O no quites marcos
  mientras se propaga un error, o copia la pila cuando el error se lanza.
- Vacía la pila antes de cada forma de nivel superior y recuerda la línea
  inicial de cada forma desde el lector (etapa 2).
- Carga el preludio por el mismo camino `leer` + `evaluar` que el programa. No
  reimplementes `map` y compañía como primitivas: sus nombres y marcos saldrían
  mal.

## Pruébalo localmente

```sh
printf "(define (inv x) (/ 1 x))\n(map inv '(1 0))\n" | python3 main.py; echo "exit=$?"
```

stderr muestra la línea del error, `at inv`, dos líneas `at map` y
`at top level (line 2)`; luego `exit=1`.

## Cuando una prueba falla

- **`map` se imprimió como `#<builtin:map>`:** carga el preludio como código
  Lisp.
- **Una traza muestra `f` cuatro veces en un ciclo de cola:** las llamadas de
  cola deben reemplazar el marco en lugar de agregarlo.
- **`inv-all` aparece en la traza:** su llamada a `map` está en posición de
  cola.
- **La traza está vacía o solo dice `top level`:** tu pila se deshizo antes de
  imprimirla.
- **Aparece el procedimiento de un error de aridad:** revisa la aridad antes de
  agregar el marco.
- **El número de línea no coincide:** usa la línea del primer token de la
  forma, contando líneas en blanco y de comentario.
- **El valor `"by zero"` perdió sus comillas:** los valores extra usan forma
  escrita; solo la cadena del mensaje se imprime cruda.

## Criterios de aceptación

- [ ] Ofrece map, filter, foldl, reverse, append y length.
- [ ] Los procedimientos del preludio son de Lisp, no primitivas.
- [ ] El código del usuario puede redefinir el preludio.
- [ ] Un error fuera de procedimientos muestra solo el marco superior.
- [ ] Error reporta un mensaje seguido de valores escritos.
- [ ] Rechaza error sin mensaje de cadena.
- [ ] Lista los marcos activos del más interno al externo, incluido el preludio.
- [ ] Una llamada de cola reemplaza el marco de quien llama.
- [ ] Las llamadas que no son de cola permanecen en la traza.
- [ ] Muestra procedimientos anónimos y transformadores de macro como marcos.
- [ ] Un error de aridad ocurre antes de que el llamado tenga marco.
- [ ] El procedimiento llamado con apply obtiene su propio marco.
- [ ] El marco superior da la línea donde empieza la forma.
