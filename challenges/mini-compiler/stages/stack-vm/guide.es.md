## La máquina virtual de pila

Tu compilador ya produce bytecode para programas completos. Ahora construyes la máquina que lo **ejecuta**. El modo nuevo `run` compila el programa y lo corre en tu VM; stdout recibe exactamente lo que imprime el programa. En esta etapa la VM ejecuta `<main>`: aritmética, variables, saltos y `print`. Las llamadas a funciones llegan en la etapa 15.

### Modelo mental: buscar, decodificar, ejecutar

La VM mantiene un **puntero de instrucción** (`ip`) y una **pila de valores**. En cada vuelta del ciclo lee el opcode en `ip`, lee su operando si tiene, avanza `ip` y ejecuta el efecto descrito en la etapa 10. Un `JUMP` simplemente cambia `ip`. El ciclo termina en `HALT`.

```text
mientras verdadero:
  op = código[ip]
  si op tiene operando: arg = código[ip+1..ip+2]
  ip = ip + tamaño(op)
  según op: ...
```

Las variables viven **en la misma pila**: al empezar, reserva `locals` ranuras para `<main>` en la base de la pila. `GET_LOCAL s` lee `pila[base + s]` y `SET_LOCAL s` escribe ahí. Los valores temporales de las expresiones se apilan encima.

Un valor es un `int`, un `bool` o una función (etapa 15). El análisis de tipos garantiza que cada instrucción recibe el tipo correcto, así que la VM no necesita revisarlo.

### Enteros de 32 bits

| Operación         | Regla exacta                                                                              |
| ----------------- | ----------------------------------------------------------------------------------------- |
| `+ - *` y `-x`    | resultado módulo 2³², interpretado en complemento a dos: `2147483647 + 1` = `-2147483648` |
| `/`               | trunca hacia cero: `-7 / 2` = `-3`; `-2147483648 / -1` = `-2147483648`                    |
| `%`               | signo del dividendo: `7 % -3` = `1`, `-7 % 3` = `-1`; `-2147483648 % -1` = `0`            |
| `/` o `%` entre 0 | error de ejecución `division by zero`                                                     |

Cada lenguaje lo logra de forma distinta; consulta [la aritmética entera de tu lenguaje](ref:wrapping "Cómo dar la vuelta en 32 bits sin comportamiento indefinido"):

- **Rust**: `wrapping_add`, `wrapping_sub`, `wrapping_mul`, `wrapping_div`, `wrapping_rem` y `wrapping_neg` sobre `i32`. Revisa el cero **antes** de dividir: `wrapping_div` entre cero también falla.
- **C++**: el desbordamiento de `int32_t` es comportamiento indefinido. Opera en `uint32_t`, donde la vuelta está definida, y convierte de regreso: `static_cast<int32_t>(static_cast<uint32_t>(a) + static_cast<uint32_t>(b))`. Trata aparte `b == -1` en `/` (resultado `-a` con vuelta) y en `%` (resultado `0`).
- **TypeScript**: los números son dobles. `(a + b) | 0` regresa a 32 bits; para multiplicar usa `Math.imul`, porque `a * b` puede perder precisión antes del `| 0`. La división es `(a / b) | 0`. El resultado de `%` puede ser `-0`: aplícale `| 0`.

### `print` y los errores de ejecución

`print` escribe el valor y un salto de línea: enteros en decimal (con `-` si son negativos) y booleanos como `true` o `false`.

Si una división falla, la VM se detiene. Lo que el programa ya imprimió **se conserva** en stdout, stderr recibe el error y el código de salida es `70`:

```text
run
print 1;
let zero = 0;
print 10 / zero;
print 2;
```

stdout:

```text
1
```

stderr:

```text
runtime error: division by zero
  at <main> (line 3)
```

La segunda línea es una **traza**: el nombre del chunk y la línea del operador `/` o `%` que falló. En la etapa 15 la traza tendrá una línea por cada llamada activa.

### Cómo implementarlo

1. Separa la VM del compilador: recibe la lista de chunks y no mira el árbol.
2. Representa los valores con una unión etiquetada (enum en Rust, `std::variant` o struct en C++, objeto con etiqueta en TypeScript).
3. Implementa el ciclo con un `switch`/`match` sobre el opcode. Desapila el operando derecho **primero**: `b = pop(); a = pop();`.
4. Usa la tabla de líneas que guardaste al emitir para construir la traza.
5. Acumula la salida o escribe con búfer, y vacíalo antes de terminar, también cuando hay error.

### Prueba local

```sh
printf 'run\nprint 7 / 2;\nprint -7 %% 3;\nprint 2147483647 + 1;\n' | ./.shipcode/app
```

Debe imprimir `3`, `-1` y `-2147483648`. En `printf`, `%%` escribe un solo `%`.

### Si algo falla

- **`SUB` o `DIV` con resultados invertidos**: desapila `b` antes que `a`.
- **`-7 / 2` da `-4`**: usaste división con piso; Mini trunca hacia cero.
- **TypeScript imprime números enormes**: falta `| 0` o `Math.imul`.
- **C++ da resultados distintos con `-O2`**: hay un desbordamiento con signo; opera en `uint32_t`.
- **Falta la salida previa al error**: vacía stdout antes de salir con 70.

### Criterios de aceptación

- ✅ Ejecuta aritmética e imprime resultados.
- ✅ Lee y escribe ranuras locales.
- ✅ La división trunca hacia cero y `%` toma el signo del dividendo.
- ✅ Los enteros dan la vuelta como complemento a dos de 32 bits.
- ✅ Dividir el mínimo `int` entre `-1` da la vuelta en lugar de fallar.
- ✅ Imprime los booleanos como `true` y `false`.
- ✅ Ejecuta ciclos, `if/else` y ciclos anidados con variables de bloque.
- ✅ Una variable interna no sobrescribe la externa.
- ✅ La división y el módulo entre cero terminan con `runtime error: division by zero`, la traza y el código 70, conservando la salida previa.
