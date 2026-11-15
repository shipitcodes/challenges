## Diagnósticos útiles

Tu compilador ya rechaza programas inválidos, pero se detiene en el primer problema y solo da una posición. Un buen compilador muestra **todos** los errores semánticos de una vez, ordenados, señala la línea con un subrayado y evita los **errores en cascada**: un solo error de origen no debe producir diez mensajes. Esta etapa no agrega modos; cambia cómo se ve stderr en todos.

### El formato completo

Cada diagnóstico ocupa tres líneas y al final va un resumen:

```text
LÍNEA:COL: error: MENSAJE
    LÍNEA DE CÓDIGO
    ^^^^
N errors
```

- La primera línea es la misma de las etapas anteriores, así que las pruebas previas siguen pasando.
- La segunda: cuatro espacios y la línea del código **tal como está**. Si termina en `\r`, quítalo. Si la posición está después de la última línea (un error en el fin de la entrada), la línea es vacía y se imprimen solo los cuatro espacios.
- La tercera: cuatro espacios, `COL - 1` espacios y tantos `^` como mida el span. Si el span sigue en otra línea, subraya hasta el final de la línea inicial. Mide al menos un `^`.
- El resumen es `1 error` o `N errors`.

```text
check
let a = 1;
let ok: bool = a * (a + 2);
```

```text
2:16: error: mismatched types: expected bool, found int
    let ok: bool = a * (a + 2);
                   ^^^^^^^^^^^
1 error
```

### Qué mide cada span

| Diagnóstico                                                         | Span subrayado                              |
| ------------------------------------------------------------------- | ------------------------------------------- |
| Errores léxicos                                                     | el carácter o el literal                    |
| Errores de sintaxis                                                 | el token encontrado (`end of input` mide 1) |
| `undefined name`, `already declared`, `cannot assign to function`   | el nombre                                   |
| `return outside of a function`, `missing return value`              | la palabra `return`                         |
| `operator ... cannot be applied`                                    | el operador                                 |
| `mismatched types`, `expression has no value`, `has no return type` | la expresión completa                       |
| `cannot call`, `wrong number of arguments`                          | la expresión que se llama                   |
| `use of possibly uninitialized variable`                            | el uso                                      |
| `missing return in function`                                        | el nombre de la función                     |
| `unreachable code`                                                  | el primer token de la sentencia             |

Una expresión va del inicio de su primer token al fin del último, y una expresión entre paréntesis incluye sus paréntesis. Por eso guardaste spans desde la etapa 2.

### Todos los errores, en orden

- Un **error léxico o de sintaxis** detiene todo: se reporta solo ese (con contexto y `1 error`).
- Si el programa se parsea, corren **todas** las fases semánticas (nombres, tipos y flujo) aunque haya errores, y se reportan todos juntos.
- Se ordenan por línea y luego por columna. Si dos comparten posición, va primero el de nombres, luego el de tipos y luego el de flujo; dentro de una fase, en el orden en que se encontraron.

```text
check
fn f() -> int {
  let x: int;
  print x;
  return true;
}
let y = 1 + false;
print z;
```

```text
3:9: error: use of possibly uninitialized variable 'x'
      print x;
            ^
4:10: error: mismatched types: expected int, found bool
      return true;
             ^^^^
6:11: error: operator '+' cannot be applied to int and bool
    let y = 1 + false;
              ^
7:7: error: undefined name 'z'
    print z;
          ^
4 errors
```

El error de flujo de la línea 3 se descubre al final, pero se imprime primero.

### Sin errores en cascada

La técnica es un tipo especial **error**: cuando una expresión ya produjo un diagnóstico, su tipo es _error_ y las reglas que lo reciben como operando o como valor **callan**.

- Un nombre no definido tiene tipo _error_.
- Un operador, una comparación, un `mismatched types` o una condición con un operando _error_ no reportan nada y su resultado también es _error_.
- Una variable declarada con un valor _error_ tiene tipo _error_; sus usos posteriores no reportan nada.
- Una llamada a algo de tipo _error_ no reporta la llamada, pero **sí revisa** sus argumentos.
- El análisis de flujo ignora los nombres no definidos.

```text
check
let a = missing + 1;
print a + true;
print a * 2;
```

```text
1:9: error: undefined name 'missing'
    let a = missing + 1;
            ^^^^^^^
1 error
```

En cambio, `print nope(1, true + 1);` da dos errores: `undefined name 'nope'` en 1:7 y el operador `+` del argumento en 1:20.

### Cómo implementarlo

1. Junta los diagnósticos en una lista en vez de terminar en el primero. Cada uno guarda span, mensaje, fase y un número de orden.
2. Corre nombres, tipos y flujo siempre que el parser termine bien. Después, si la lista no está vacía, ordénala, imprímela y sal con 65.
3. Para el contexto, divide el código fuente original por `\n` y toma la línea del inicio del span.
4. Revisa cada regla de tipos: si algún tipo de entrada es _error_, devuelve _error_ sin reportar.

### Prueba local

```sh
printf 'check\nprint first + second;\n' | ./.shipcode/app
```

Debe reportar los dos nombres no definidos con sus subrayados y terminar con `2 errors`.

### Si algo falla

- **Los subrayados se corren**: cuenta columnas en bytes y no cambies los espacios de la línea original.
- **Falta un error de tipos cuando hay errores de nombres**: no te detengas después de resolver nombres.
- **Aparece `operator '+' cannot be applied to error and bool`**: ese caso debe callar.
- **El resumen dice `1 errors`**: el singular es `1 error`.

### Criterios de aceptación

- ✅ Imprime la línea de código y un subrayado bajo el error, y termina con el resumen.
- ✅ Subraya la expresión completa que falla.
- ✅ Reporta todos los errores semánticos ordenados por posición, mezclando errores de flujo y de tipos.
- ✅ Los errores en la misma línea se ordenan por columna.
- ✅ Un tipo desconocido no genera errores en cascada.
- ✅ Los argumentos de una función desconocida se siguen revisando.
- ✅ Un error de sintaxis se detiene en el primer diagnóstico.
- ✅ Un error al final de la entrada muestra una línea vacía.
- ✅ Los errores léxicos también muestran contexto.
- ✅ Un span que cruza líneas se subraya hasta el final de su primera línea.
- ✅ Termina con el número correcto de errores.
