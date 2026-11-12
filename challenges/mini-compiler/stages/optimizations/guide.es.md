## Optimizaciones medibles

Tu compilador y tu VM ya ejecutan cualquier programa de Mini. La última etapa los hace **mejores** sin cambiar lo que hacen: un optimizador que reescribe el árbol antes de generar código y un generador que evita instrucciones inútiles. Se activa con `-O`: los modos `bytecode -O` y `run -O`. Sin `-O`, todo sigue exactamente igual que antes, y las pruebas anteriores lo comprueban. El efecto se **mide** en el encabezado de cada chunk: `instructions=` y `bytes=` bajan.

```chart
type: bar
title: Instrucciones totales sin y con -O en tres pruebas
unit: instrucciones
plegado sin -O: 15
plegado con -O: 7
poda sin -O: 19
poda con -O: 5
código muerto sin -O: 12
código muerto con -O: 6
```

### El pipeline con `-O`

1. Corre todas las fases de revisión **sin cambios** (los errores se reportan igual, con o sin `-O`).
2. Reescribe el árbol con las reglas 1 a 3.
3. Genera código del árbol reescrito con las reglas de la etapa 13, más las omisiones de la regla 4. Las ranuras y `locals=` se calculan sobre el árbol reescrito.

### Regla 1: plegado de constantes

El [plegado de constantes](https://en.wikipedia.org/wiki/Constant_folding "Calcular al compilar las operaciones cuyos operandos ya se conocen") recorre cada expresión de abajo hacia arriba:

- `-` sobre un entero literal y `!` sobre un booleano literal se vuelven un literal.
- Un operador binario con **dos enteros literales** se calcula con la aritmética de 32 bits de la etapa 14. Las comparaciones producen un booleano. `==` y `!=` entre dos booleanos literales también se pliegan.
- **Excepción**: `/` y `%` con un divisor `0` literal **no** se pliegan; el error debe ocurrir al ejecutar, en su línea.
- `&&` y `||` con el operando **izquierdo** literal: `true && e` → `e`, `false && e` → `false`, `true || e` → `true`, `false || e` → `e`. Esto respeta el cortocircuito: `e` no se habría evaluado de todas formas. Con el literal a la derecha (`x && true`) no se simplifica nada.

```text
bytecode -O
print 2 * 3 + 4;
print -(5);
print !(1 < 2);
```

```text
chunk <main> params=0 locals=0 instructions=7 bytes=11
0000 CONST 0 ; 10
0003 PRINT
0004 CONST 1 ; -5
0007 PRINT
0008 FALSE
0009 PRINT
0010 HALT
```

Un entero plegado puede ser negativo y entra al pool como cualquier constante.

### Regla 2: poda de ramas

Después de plegar la condición:

- `if true { A } else { B }` → el bloque `A`. `if false { A } else { B }` → la rama else (un bloque u otro `if`, también optimizado). `if false { A }` sin else desaparece.
- `while false { ... }` desaparece.
- `while true { A }` se conserva, pero ver la regla 4.

### Regla 3: sentencias muertas

En cada bloque, en cada cuerpo de función y en el nivel superior, se eliminan las sentencias que siguen a una que **no puede terminar normalmente**: un `return`, un bloque que contiene una, o un `if` con else cuyas dos ramas no pueden terminar. Un `while` siempre puede terminar (las condiciones no se evalúan, igual que en la etapa 8). La regla se aplica después de podar, así que `if true { return 1; }` vuelve muerto lo que le sigue.

### Regla 4: saltos y retornos inútiles

- En un `if/else`, si la rama then no puede terminar normalmente, no se emite el `JUMP` que salta la rama else.
- En una función sin tipo de retorno, el `RETURN` implícito final se omite si el cuerpo no puede terminar normalmente.
- Un `while` cuya condición es el literal `true` se compila como cuerpo y `JUMP` al inicio, sin evaluar condición ni `JUMP_IF_FALSE`.

```text
bytecode -O
fn pick(c: bool) -> int {
  if c {
    return 1;
  } else {
    return 2;
  }
}
print pick(true);
```

```text
chunk <main> params=0 locals=0 instructions=5 bytes=9
0000 FUNC 0 ; pick
0003 TRUE
0004 CALL 1
0007 PRINT
0008 HALT

chunk pick params=1 locals=1 instructions=6 bytes=14
0000 GET_LOCAL 0 ; c
0003 JUMP_IF_FALSE 0010
0006 CONST 0 ; 1
0009 RETURN_VALUE
0010 CONST 1 ; 2
0013 RETURN_VALUE
```

Sin `-O`, la rama then termina con `JUMP 0017`, un salto al final del chunk que nunca se ejecuta (etapa 13); con `-O` desaparece. Estas reglas no eliminan todo el código inalcanzable: después de un `while true` que solo sale con `return`, la sentencia siguiente se conserva porque, para las reglas, un `while` puede terminar.

### `run -O`

Ejecuta el código optimizado con la misma VM. La salida, los errores y las trazas deben ser **idénticos** a los de `run`: las instrucciones `DIV`, `MOD` y `CALL` conservan la línea de su operador o de su `(`. Esa es la garantía de cualquier optimizador: el programa se ve igual desde afuera.

### Cómo implementarlo

1. Escribe el optimizador como una función que recibe el árbol y devuelve un árbol **nuevo**; no modifiques el original. Así `bytecode` y `bytecode -O` comparten todo lo demás.
2. `plegar(expr)`: pliega primero los hijos y después mira si el nodo quedó con literales.
3. `puede_terminar(stmt)` es una función pequeña y recursiva; la usan las reglas 3 y 4.
4. Pasa una bandera `optimizar` al generador solo para las omisiones de la regla 4.

### Prueba local

```sh
printf 'bytecode -O\nif 1 > 2 { print 0; } else { print 1; }\n' | ./.shipcode/app
printf 'run -O\nprint 10 / (5 - 5);\n' | ./.shipcode/app; echo "salida: $?"
```

El primero debe quedar en `CONST 0 ; 1`, `PRINT`, `HALT`. El segundo debe fallar con `division by zero` en la línea 1 y código 70.

### Si algo falla

- **`print 10 / 0;` falla al compilar**: no pliegues divisiones entre cero.
- **`x && true` se vuelve `x`**: solo se simplifica con el literal a la izquierda.
- **`locals=` no baja tras podar**: calcula las ranuras sobre el árbol optimizado.
- **`bytecode` sin `-O` cambió**: el optimizador solo corre con `-O`.
- **`run -O` muestra otra línea en la traza**: un nodo plegado no debe cambiar la línea de un `DIV` o un `CALL` que sobrevive.

### Criterios de aceptación

- ✅ Pliega expresiones constantes en una sola instrucción.
- ✅ El plegado usa la misma vuelta de 32 bits que la VM.
- ✅ La división entre un cero constante se deja para la ejecución.
- ✅ Simplifica `&&` y `||` cuando el operando izquierdo es constante.
- ✅ Conserva solo la rama que elige una condición constante y elimina `while false`.
- ✅ `while true` se compila sin evaluar la condición.
- ✅ Elimina el salto después de una rama que retorna.
- ✅ Omite el `RETURN` implícito si el cuerpo no puede llegar al final.
- ✅ Elimina sentencias después de una rama podada que retorna.
- ✅ El código optimizado imprime la misma salida y conserva las líneas de los errores.
- ✅ Sin `-O` la salida sigue sin optimizar.
