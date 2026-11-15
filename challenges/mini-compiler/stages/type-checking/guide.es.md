## Comprobación de tipos

Cada nombre ya apunta a su declaración. Ahora calculas el **tipo** de cada expresión y rechazas los programas que mezclan valores incompatibles, antes de generar una sola instrucción. Mini tiene [tipos estáticos](https://en.wikipedia.org/wiki/Type_system#Static_type_checking "Los tipos se revisan al compilar, no al ejecutar"): si el programa pasa esta fase, la VM nunca encontrará un `int` donde esperaba un `bool`. El modo nuevo `types` imprime el tipo de cada declaración.

### Los tipos

- `int` y `bool`.
- Tipos función `fn(P1, P2, ...) -> R`, o `fn(P1, ...)` si la función no devuelve valor. Dos tipos función son iguales si tienen los mismos parámetros, en el mismo orden, y el mismo retorno.
- Una llamada a una función sin retorno no produce **ningún valor**. Solo puede usarse como sentencia: `log(1);`.

Al imprimir: `int`, `bool`, `fn(int, int) -> int`, `fn(int)`, `fn()`, `fn(bool) -> fn(int) -> int`.

### Reglas

| Construcción            | Regla                                                             | Resultado               |
| ----------------------- | ----------------------------------------------------------------- | ----------------------- |
| entero · `true`/`false` | —                                                                 | `int` · `bool`          |
| nombre                  | el tipo de su declaración; una función tiene su tipo función      | ese tipo                |
| `+ - * / %`             | ambos `int`                                                       | `int`                   |
| `< <= > >=`             | ambos `int`                                                       | `bool`                  |
| `== !=`                 | ambos del **mismo** tipo (int, bool o función)                    | `bool`                  |
| `&& \|\|` · `!`         | `bool`                                                            | `bool`                  |
| `-` unario              | `int`                                                             | `int`                   |
| `f(a1, ...)`            | `f` es función; misma cantidad de argumentos; cada uno de su tipo | el retorno de `f`       |
| `let x = e;`            | `e` tiene valor                                                   | `x` toma el tipo de `e` |
| `let x: T = e;`         | `e` es de tipo `T`                                                | `x: T`                  |
| `x = e;`                | `e` es del tipo de `x`; no se puede asignar a una función         | —                       |
| `if e`, `while e`       | `e` es `bool`                                                     | —                       |
| `print e;`              | `e` tiene valor (cualquier tipo)                                  | —                       |
| `return e;` · `return;` | `e` es del tipo de retorno · la función no tiene tipo de retorno  | —                       |

### Salida del modo `types`

Una línea por declaración (funciones, parámetros y variables), ordenadas por posición:

```text
LÍNEA:COL tipo nombre: TIPO
```

```text
types
fn add(a: int, b: int) -> int {
  return a + b;
}
fn log(n: int) {
  print n;
}
let f = add;
let r = f(1, 2);
let same = f == add;
let l = log;
```

```text
1:4 fn add: fn(int, int) -> int
1:8 param a: int
1:16 param b: int
4:4 fn log: fn(int)
4:8 param n: int
7:5 var f: fn(int, int) -> int
8:5 var r: int
9:5 var same: bool
10:5 var l: fn(int)
```

Una variable sin valor inicial toma su anotación: `let d: int;` imprime `var d: int`.

### Errores

Cada mensaje es exacto. El span indica qué se subraya en la etapa 9.

| Situación                                                          | Mensaje                                          | Posición         |
| ------------------------------------------------------------------ | ------------------------------------------------ | ---------------- |
| Operador binario con tipos inválidos                               | `operator '+' cannot be applied to int and bool` | el operador      |
| Operador unario con tipo inválido                                  | `operator '!' cannot be applied to int`          | el operador      |
| Valor de otro tipo (let, asignación, condición, argumento, return) | `mismatched types: expected bool, found int`     | la expresión     |
| Llamar algo que no es función                                      | `cannot call a value of type int`                | lo que se llama  |
| Cantidad de argumentos                                             | `wrong number of arguments: expected 2, found 1` | lo que se llama  |
| Usar el resultado de una función sin retorno                       | `expression has no value`                        | la llamada       |
| `return;` en una función con retorno                               | `missing return value of type int`               | `return`         |
| `return e;` en una función sin retorno                             | `function 'log' has no return type`              | la expresión `e` |
| Asignar a una función                                              | `cannot assign to function 'f'`                  | el nombre        |

"La expresión" empieza en su primer token: en `let flag: bool = 1 + 2;` el error es `1:18: error: mismatched types: expected bool, found int` (el `1`). Un ejemplo con tipos función:

```text
types
fn add(a: int, b: int) -> int {
  return a + b;
}
let g: fn(int) -> int = add;
```

```text
4:25: error: mismatched types: expected fn(int) -> int, found fn(int, int) -> int
```

"Sin valor" se revisa primero: si un operando es una llamada sin retorno, el error es `expression has no value` y no se reporta el operador. Cuando la cantidad de argumentos no coincide, no se revisan sus tipos uno por uno; el resultado de la llamada sigue siendo el retorno declarado.

### Cómo implementarlo

1. Escribe una función `tipo_de(expr)` que devuelva el tipo y reporte errores. Necesitas un valor especial **"sin valor"** para las llamadas sin retorno y otro **"error"** para expresiones que ya fallaron (la etapa 9 lo usa para no repetir errores).
2. Escribe `valor(expr)`: llama a `tipo_de` y, si obtiene "sin valor", reporta `expression has no value`. Úsala en todos los lugares que exigen un valor; la sentencia de expresión es el único lugar que acepta "sin valor".
3. Escribe `esperar(expr, T)`: usa `valor` y reporta `mismatched types` si el tipo no es `T`.
4. Lleva la función actual mientras recorres su cuerpo para revisar cada `return`.
5. Guarda el tipo de cada declaración: el modo `types` lo imprime y la generación de código lo necesita para decidir si una sentencia de expresión deja un valor en la pila.

### Prueba local

```sh
printf 'types\nlet a = 1;\nlet b = a < 2;\n' | ./.shipcode/app
```

Debe imprimir `1:5 var a: int` y `2:5 var b: bool`.

### Si algo falla

- **`fn(int)` se imprime `fn(int) -> void`**: una función sin retorno no lleva flecha.
- **El error de un argumento apunta a la llamada**: los `mismatched types` de argumentos apuntan al argumento.
- **`==` entre funciones falla**: la igualdad acepta cualquier par del mismo tipo, también funciones.
- **Dos errores para `let x = hello();`**: después de `expression has no value` la variable queda con tipo "error" y no se reporta nada más.

### Criterios de aceptación

- ✅ Infiere el tipo de `let` desde su valor inicial y respeta las anotaciones.
- ✅ Lista firmas, parámetros y los tipos de los valores función.
- ✅ Tipa funciones que reciben y devuelven funciones.
- ✅ Rechaza operadores binarios y unarios con tipos inválidos.
- ✅ Exige que el valor coincida con la anotación, que las condiciones sean `bool` y que cada argumento coincida.
- ✅ Revisa la cantidad de argumentos y que solo se llamen funciones.
- ✅ Rechaza usar el resultado de una función sin retorno.
- ✅ Revisa `return` con valor incorrecto, `return;` en una función con retorno y `return e;` en una sin retorno.
- ✅ Rechaza asignar a una función y tipos función distintos.
