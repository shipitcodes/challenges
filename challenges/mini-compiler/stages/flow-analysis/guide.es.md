## Análisis de flujo

Tu compilador ya sabe a qué se refiere cada nombre y qué tipo tiene cada expresión. Falta una pregunta que los tipos no responden: **¿por qué caminos puede pasar la ejecución?** El análisis de flujo recorre esos caminos para detectar tres problemas: leer una variable que quizá no tiene valor, una función que puede terminar sin devolver nada y código que nunca se ejecuta. El modo nuevo `check` corre **todas** las fases semánticas e imprime `ok` cuando el programa es válido.

### Modelo mental: dos datos por punto del programa

Mientras recorres las sentencias en orden, lleva dos datos:

- **vivo**: si la ejecución puede llegar a este punto.
- **asignadas**: el conjunto de variables que tienen valor **en todos** los caminos que llegan aquí. Es la [asignación definitiva](https://docs.oracle.com/javase/specs/jls/se21/html/jls-16.html "Regla de Java para garantizar que una variable tenga valor antes de leerla") de Java, simplificada.

Reglas por sentencia:

| Sentencia                  | Efecto                                                                                                                                  |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `let x = e;`               | revisa los usos de `e`; `x` queda asignada                                                                                              |
| `let x: T;`                | `x` existe pero **no** está asignada                                                                                                    |
| `x = e;`                   | revisa `e` primero; después `x` queda asignada                                                                                          |
| `print e;`, `e;`           | revisa los usos de `e`                                                                                                                  |
| `return ...;` (en función) | revisa el valor; después ya **no** está vivo                                                                                            |
| bloque                     | sus sentencias en orden                                                                                                                 |
| `if c A else B`            | revisa `c`; analiza A y B desde el mismo estado; vivo si alguna rama sigue viva; asignadas = intersección de las ramas que siguen vivas |
| `if c A` sin else          | como si B fuera un bloque vacío                                                                                                         |
| `while c A`                | revisa `c`; analiza A; **después** del ciclo, el estado es el de antes del ciclo (puede correr cero veces)                              |

Puntos clave:

- **Las condiciones no se evalúan**. `if true` y `while true` se tratan como cualquier otra condición. Así, una función cuyo único `return` está dentro de `while true { ... }` sigue reportando que le falta un retorno.
- Una rama que ya no está viva **no limita** la intersección: en `if c { x = 1; } else { return 0; }`, después del `if` la variable `x` está asignada.
- Los parámetros siempre están asignados. Los nombres de función no son variables.
- Un `return` en el nivel superior ya es un error de la etapa 6; el análisis de flujo lo trata como si no existiera, para no sumar errores.

### Los tres errores

| Situación                                                        | Mensaje                                      | Posición                        |
| ---------------------------------------------------------------- | -------------------------------------------- | ------------------------------- |
| Leer una variable que no está en _asignadas_                     | `use of possibly uninitialized variable 'x'` | cada uso                        |
| Una función con tipo de retorno sigue viva al final de su cuerpo | `missing return in function 'f'`             | el nombre de la función         |
| Una sentencia en un punto que ya no está vivo                    | `unreachable code`                           | el primer token de la sentencia |

Solo se reporta la **primera** sentencia inalcanzable de cada bloque; el resto del bloque no se analiza.

```text
check
let c = true;
let x: int;
if c {
  x = 1;
}
print x;
```

```text
6:7: error: use of possibly uninitialized variable 'x'
```

```text
check
fn f(c: bool) -> int {
  if c {
    return 1;
  } else {
    return 2;
  }
  print 3;
}
```

```text
7:3: error: unreachable code
```

Y un programa válido:

```text
check
fn f(c: bool) -> int {
  let x: int;
  if c {
    x = 1;
  } else {
    return 0;
  }
  return x;
}
```

```text
ok
```

### El modo `check` corre todo

`check` ejecuta nombres, tipos y flujo. Si hay errores de cualquier fase, los reporta (con código 65); si no, imprime `ok`. Por ejemplo, `let b = true; print b + 1;` en modo `check` reporta `2:9: error: operator '+' cannot be applied to bool and int`. A partir de aquí, `bytecode` y `run` también corren el análisis de flujo antes de generar código.

### Cómo implementarlo

1. Representa el estado como `(vivo, asignadas)`. Para una rama, copia el conjunto, analiza y combina al final.
2. Necesitas las anotaciones de la etapa 6: un uso de `x` debe saber **qué** declaración `x` es, porque una variable interna y otra externa con el mismo nombre son distintas.
3. Analiza cada función por separado, empezando vivo y con los parámetros asignados. Al final de su cuerpo, si sigue vivo y tiene tipo de retorno, reporta `missing return`.
4. Al recorrer un bloque, antes de cada sentencia pregunta si sigue vivo. Si no, reporta `unreachable code` en ella y deja de recorrer ese bloque.

### Prueba local

```sh
printf 'check\nlet x: int;\nprint x;\n' | ./.shipcode/app; echo "salida: $?"
```

Debe reportar `2:7: error: use of possibly uninitialized variable 'x'` en stderr y salir con 65.

### Si algo falla

- **`while true { return 1; }` se acepta sin `return` final**: no evalúes condiciones.
- **Una variable asignada solo en el ciclo cuenta después de él**: el ciclo puede no ejecutarse.
- **`x = x + 1;` no reporta nada con `x` sin valor**: revisa el lado derecho antes de marcar `x`.
- **Un `if` cuyas ramas retornan deja el código siguiente vivo**: vivo = rama then viva **o** rama else viva.

### Criterios de aceptación

- ✅ Un programa válido imprime `ok`.
- ✅ Asignar en ambas ramas inicializa la variable.
- ✅ Una rama que retorna no impide la inicialización.
- ✅ Una cadena `else if` donde cada rama retorna está completa.
- ✅ Reporta leer una variable que nunca se asignó.
- ✅ Un `if` sin else no garantiza la inicialización.
- ✅ Un ciclo puede ejecutarse cero veces.
- ✅ El lado derecho se revisa antes de la asignación.
- ✅ Reporta una función que puede llegar al final sin retornar, también con `while true`.
- ✅ Reporta la primera sentencia después de `return` y después de un `if` cuyas ramas retornan.
- ✅ `check` también reporta errores de nombres y tipos.
