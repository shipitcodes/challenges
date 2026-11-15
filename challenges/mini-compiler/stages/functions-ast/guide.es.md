## Funciones en el árbol

Tu parser ya reconoce todo el programa principal. Ahora completa la gramática con **funciones**: declaraciones con parámetros tipados, tipos de retorno, `return`, llamadas y **tipos función**. Al terminar esta etapa tu parser acepta cualquier programa de Mini.

### Declaraciones

```text
fn add(a: int, b: int) -> int {
  return a + b;
}
fn hello() {          // sin "->": la función no devuelve un valor
  print 1;
  return;             // return sin valor
}
```

- Las funciones solo se declaran en el **nivel superior**. Dentro de un bloque, `fn` no inicia ninguna sentencia y produce `expected expression, found 'fn'`.
- Cada parámetro es `nombre: tipo`. No se permite una coma final.
- `-> tipo` es opcional. El cuerpo es un bloque obligatorio.
- `return expr;` y `return;` son sentencias. Esta etapa solo las parsea; la etapa 6 rechaza `return` fuera de una función y la 7 revisa el valor.

### Tipos función

Un tipo función describe parámetros y retorno: `fn(int, bool) -> int`, `fn()` (sin parámetros ni retorno), `fn(int) -> fn(int) -> int` (devuelve otra función: la flecha asocia a la derecha). Se usan en parámetros, retornos y `let`.

### Llamadas

Una llamada es un operador **postfijo**: cualquier expresión primaria seguida de `( argumentos )`, y puede encadenarse: `g(x)(y)` llama al resultado de `g(x)`. Liga más fuerte que cualquier operador unario: `-f(1)` es `-(f(1))`.

### Cómo se imprimen

| Construcción                      | Forma                                          |
| --------------------------------- | ---------------------------------------------- |
| `fn add(a: int, b: int) -> int B` | `(fn add ((a int) (b int)) int` / cuerpo / `)` |
| sin retorno, sin parámetros       | `(fn hello () _` / cuerpo / `)`                |
| `return e;` · `return;`           | `(return e)` · `(return)`                      |
| `f(1, x)` · `f()`                 | `(call f 1 x)` · `(call f)`                    |
| `g(x)(y)`                         | `(call (call g x) y)`                          |
| tipo `fn(int, bool) -> int`       | `(fn (int bool) int)`                          |
| tipo `fn(int)`                    | `(fn (int) _)`                                 |

```text
ast
fn apply(f: fn(int) -> int, x: int) -> int {
  return f(x);
}
fn make() -> fn() -> int {
  return zero;
}
let g: fn(int, bool) = h;
```

```text
(fn apply ((f (fn (int) int)) (x int)) int
  (block
    (return (call f x))))
(fn make () (fn () int)
  (block
    (return zero)))
(let g (fn (int bool) _) h)
```

El cuerpo de la función se imprime como cualquier bloque, dos espacios a la derecha. Las funciones y las sentencias del nivel superior aparecen en el orden del código.

### Errores nuevos

| Entrada                  | Diagnóstico                                           |
| ------------------------ | ----------------------------------------------------- |
| `fn f(a) {}`             | `1:7: error: expected ':', found ')'`                 |
| `print f(1, );`          | `1:12: error: expected expression, found ')'`         |
| `print f(1 2);`          | `1:11: error: expected ')', found integer 2`          |
| `fn f() -> int;`         | `1:14: error: expected '{', found ';'`                |
| `let f: fn int;`         | `1:11: error: expected '(', found 'int'`              |
| `fn` dentro de un bloque | `expected expression, found 'fn'` en el `fn` interior |

Tras cada argumento o parámetro, una `,` continúa la lista; cualquier otra cosa debe ser `)`. Por eso `f(1 2)` dice `expected ')'`. Lo mismo vale para las listas de parámetros y de tipos dentro de `fn(...)`. Otras expectativas posibles: `expected identifier` (nombre de la función o de un parámetro), `expected '('` después del nombre y `expected type`.

### Cómo implementarlo

1. El nivel superior decide con un token: `fn` lleva a la declaración; todo lo demás es una sentencia. `sentencia()` no debe aceptar `fn`.
2. Amplía `tipo()` con el caso `fn ( tipos ) [-> tipo]`. Como `tipo()` se llama a sí misma para el retorno, `fn() -> fn() -> int` sale solo.
3. En el nivel unario, después de parsear una primaria, repite mientras el token actual sea `(`: parsea los argumentos y envuelve la expresión en un nodo de llamada. Guarda el token `(`: la VM lo usará para saber la línea de cada llamada.
4. Para el span de una llamada, usa desde el inicio del callee hasta el `)` final.

### Prueba local

```sh
printf 'ast\nprint -f(1) + g(2)(3) * 2;\n' | ./.shipcode/app
```

Debe imprimir `(print (+ (- (call f 1)) (* (call (call g 2) 3) 2)))`.

### Si algo falla

- **`-f(1)` sale como `(call (- f) 1)`**: el ciclo de llamadas va dentro del nivel de la primaria, antes de aplicar el unario.
- **El tipo de retorno se pierde**: imprime `_` cuando no hay `->`, tanto en funciones como en tipos función.
- **`fn` dentro de un bloque se acepta**: solo el ciclo del nivel superior debe reconocer `fn`.

### Criterios de aceptación

- ✅ Imprime una función con parámetros tipados y tipo de retorno.
- ✅ Usa `_` si no hay tipo de retorno e imprime `return` sin valor.
- ✅ Parsea llamadas con argumentos, sin argumentos y encadenadas.
- ✅ Parsea tipos función en parámetros, retornos y `let`.
- ✅ Una llamada liga más fuerte que el menos unario.
- ✅ Combina funciones, control de flujo y código del nivel superior.
- ✅ Exige un tipo en cada parámetro y rechaza una coma final.
- ✅ Reporta `expected ')'` entre argumentos sin separador.
- ✅ Rechaza funciones anidadas, funciones sin cuerpo y tipos función sin paréntesis.
