## Compilar expresiones y variables

Ya tienes el conjunto de instrucciones, el pool de constantes y el desensamblador. Ahora traduces **expresiones** completas y **variables** a instrucciones de pila. Aquí aparecen dos ideas centrales del backend: el recorrido en postorden y la asignación de **ranuras** (_slots_) para las variables.

### Expresiones: postorden

En una máquina de pila, un operador encuentra sus operandos ya apilados. Por eso se compila primero el operando izquierdo, después el derecho y al final el operador: un [recorrido en postorden](https://en.wikipedia.org/wiki/Tree_traversal#Post-order,_LRN "Primero los hijos, luego el nodo"). El resultado es la [notación polaca inversa](https://en.wikipedia.org/wiki/Reverse_Polish_notation "Los operadores van después de sus operandos") de la expresión.

| Expresión | Instrucción final |     | Expresión | Instrucción final |
| --------- | ----------------- | --- | --------- | ----------------- |
| `a + b`   | `ADD`             |     | `a == b`  | `EQ`              |
| `a - b`   | `SUB`             |     | `a != b`  | `NE`              |
| `a * b`   | `MUL`             |     | `a < b`   | `LT`              |
| `a / b`   | `DIV`             |     | `a <= b`  | `LE`              |
| `a % b`   | `MOD`             |     | `a > b`   | `GT`              |
| `-a`      | `NEG`             |     | `a >= b`  | `GE`              |
| `!a`      | `NOT`             |     | nombre    | `GET_LOCAL s`     |

`&&` y `||` necesitan saltos: llegan en la etapa 12. Sin el optimizador **no se pliega nada**: `-2147483647 - 1` compila a `CONST`, `NEG`, `CONST`, `SUB`.

```text
bytecode
print 2 * (3 + 4);
```

```text
chunk <main> params=0 locals=0 instructions=7 bytes=13
0000 CONST 0 ; 2
0003 CONST 1 ; 3
0006 CONST 2 ; 4
0009 ADD
0010 MUL
0011 PRINT
0012 HALT
```

### Variables: ranuras

Cada variable vive en una **ranura** numerada del marco del chunk. La regla de asignación es una pila:

- La ranura de una variable nueva es el **número de variables vivas** del chunk en ese momento (0, 1, 2, ...).
- Al cerrar un bloque, sus variables mueren y sus ranuras quedan libres para lo que siga.
- `locals=` en el encabezado es el **máximo** de variables vivas al mismo tiempo.

Y las sentencias:

| Sentencia    | Código                                                                                |
| ------------ | ------------------------------------------------------------------------------------- |
| `let x = e;` | código de `e`, luego `SET_LOCAL s` (la ranura se reserva **después** de compilar `e`) |
| `let x: T;`  | ningún código; solo reserva la ranura                                                 |
| `x = e;`     | código de `e`, `SET_LOCAL s`                                                          |
| uso de `x`   | `GET_LOCAL s`                                                                         |

`SET_LOCAL` **desapila** el valor. Reservar la ranura después del valor inicial importa con el ocultamiento:

```text
bytecode
let x = 1;
{
  let x = x + 1;
  print x;
}
print x;
```

```text
chunk <main> params=0 locals=2 instructions=11 bytes=25
0000 CONST 0 ; 1
0003 SET_LOCAL 0 ; x
0006 GET_LOCAL 0 ; x
0009 CONST 0 ; 1
0012 ADD
0013 SET_LOCAL 1 ; x
0016 GET_LOCAL 1 ; x
0019 PRINT
0020 GET_LOCAL 0 ; x
0023 PRINT
0024 HALT
```

La `x` interior obtiene la ranura 1; su valor inicial lee la ranura 0. Dos bloques hermanos reutilizan las mismas ranuras: en `let a = 1; { let b = 2; } { let c = 3; let d = 4; } let e = 5;`, `b`, `c` y `e` usan la ranura 1, `d` la 2, y `locals=3`.

Una sentencia de expresión con valor, como `a + 1;`, termina con `POP`.

### Cómo implementarlo

1. Escribe `compilar_expr(e)` recursivo: literales y nombres emiten una instrucción; los operadores compilan sus hijos y luego emiten su opcode.
2. Lleva un contador `vivas` por chunk. En un `let`: compila el valor, asigna `ranura = vivas`, incrementa `vivas` y actualiza el máximo. Guarda la ranura **en la declaración** (la anotación de la etapa 6) para que cada uso la encuentre.
3. Al compilar un bloque, guarda `vivas` al entrar y restáuralo al salir.
4. Anota en cada `GET_LOCAL` y `SET_LOCAL` el nombre de la variable para el comentario del desensamblado.

### Prueba local

```sh
printf 'bytecode\nlet a = 7;\nprint -a;\n' | ./.shipcode/app
```

Debe mostrar `locals=1` y la secuencia `CONST`, `SET_LOCAL 0 ; a`, `GET_LOCAL 0 ; a`, `NEG`, `PRINT`, `HALT`.

### Si algo falla

- **`SUB` con los operandos invertidos**: compila siempre el izquierdo primero.
- **`locals=` demasiado grande**: libera las ranuras al cerrar cada bloque.
- **La `x` interior lee su propia ranura**: compila el valor inicial antes de reservar la ranura.
- **`let x: int;` emite algo**: una declaración sin valor no genera instrucciones.

### Criterios de aceptación

- ✅ Emite los operandos antes que su operador.
- ✅ Asigna a cada operador binario su opcode.
- ✅ Compila `-` y `!` unarios a `NEG` y `NOT`.
- ✅ Asigna una ranura por variable; un `let` sin valor no emite código.
- ✅ Bloques hermanos reutilizan ranuras y `locals` es el máximo.
- ✅ Una variable que oculta recibe ranura nueva y su valor inicial lee la anterior.
- ✅ Una sentencia de expresión con valor termina con `POP`.
- ✅ Sin `-O` el compilador emite cada operación.
