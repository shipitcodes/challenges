## Conjunto de instrucciones

El frontend está completo: tu compilador acepta solo programas válidos y explica bien los inválidos. Empieza el **backend**. Antes de traducir el árbol defines el idioma de destino: el **bytecode** de una máquina de pila, su codificación en bytes, el pool de constantes y un **desensamblador** que lo vuelve legible. El modo nuevo `bytecode` imprime ese desensamblado. En esta etapa solo compilas literales, `print` y sentencias de expresión; las siguientes agregan el resto.

### Modelo mental: chunks de bytes

El programa compilado es una lista de **chunks**: primero `<main>` (las sentencias del nivel superior) y luego uno por función, en orden de declaración (etapa 13). Cada chunk tiene:

- su código: un arreglo de **bytes**;
- su **pool de constantes**: los enteros que usa, en orden de primer uso y sin repetidos;
- `params` y `locals`: cuántas ranuras de variables necesita (etapas 11 y 13).

Una instrucción ocupa **1 byte** de opcode y, si tiene operando, **2 bytes más** (entero sin signo de 16 bits). Así el índice de constantes llega a 65535 y los saltos pueden ir a cualquier byte del chunk. El valor numérico de cada opcode y el orden de los dos bytes son decisión tuya; lo que se observa es el tamaño.

### El conjunto completo

Este es todo el bytecode de Mini. Defínelo completo ahora; los generadores de las etapas 11 a 13 lo irán usando.

| Instrucción                   | Bytes | Efecto en la pila                                       |
| ----------------------------- | ----- | ------------------------------------------------------- |
| `CONST k`                     | 3     | apila la constante `k` del pool                         |
| `TRUE`, `FALSE`               | 1     | apila un booleano                                       |
| `POP`                         | 1     | descarta el tope                                        |
| `GET_LOCAL s`                 | 3     | apila la ranura `s` del marco actual                    |
| `SET_LOCAL s`                 | 3     | desapila un valor y lo guarda en la ranura `s`          |
| `FUNC f`                      | 3     | apila la función número `f` como valor                  |
| `ADD` `SUB` `MUL` `DIV` `MOD` | 1     | desapila `b`, desapila `a`, apila `a op b`              |
| `NEG`, `NOT`                  | 1     | desapila `a`, apila `-a` o `!a`                         |
| `EQ` `NE` `LT` `LE` `GT` `GE` | 1     | desapila `b` y `a`, apila el booleano de la comparación |
| `JUMP t`                      | 3     | continúa en el byte `t` del chunk                       |
| `JUMP_IF_FALSE t`             | 3     | desapila la condición; si es falsa, continúa en `t`     |
| `CALL n`                      | 3     | llama la función que está debajo de los `n` argumentos  |
| `RETURN`                      | 1     | regresa sin valor                                       |
| `RETURN_VALUE`                | 1     | desapila el resultado y regresa con él                  |
| `PRINT`                       | 1     | desapila e imprime                                      |
| `HALT`                        | 1     | termina el programa (último byte de `<main>`)           |

Es una [máquina de pila](https://en.wikipedia.org/wiki/Stack_machine "Las instrucciones toman sus operandos de una pila y dejan ahí su resultado"): las instrucciones no nombran registros; toman y dejan valores en la pila de operandos.

### Formato del desensamblado

Para cada chunk, una línea de encabezado y una línea por instrucción. Los chunks se separan con una línea vacía.

```text
chunk NOMBRE params=P locals=L instructions=N bytes=B
OOOO MNEMÓNICO [OPERANDO] [; COMENTARIO]
```

- `instructions` cuenta instrucciones y `bytes` el tamaño del código. Son la medida que la etapa 16 reducirá.
- `OOOO` es el desplazamiento en bytes, en decimal con cuatro dígitos (`0000`, `0003`, `1044`).
- El operando va en decimal. El destino de `JUMP` y `JUMP_IF_FALSE` se escribe también con cuatro dígitos.
- Comentarios: `CONST` muestra el valor de la constante; `GET_LOCAL` y `SET_LOCAL`, el nombre de la variable; `FUNC`, el nombre de la función. Las demás no llevan comentario.

### Lo que se compila en esta etapa

| Sentencia o expresión | Código                             |
| --------------------- | ---------------------------------- |
| entero                | `CONST k`, con `k` en el pool      |
| `true` · `false`      | `TRUE` · `FALSE` (no usan el pool) |
| `print e;`            | código de `e`, `PRINT`             |
| `e;` (con valor)      | código de `e`, `POP`               |
| fin de `<main>`       | `HALT`                             |

```text
bytecode
print 7;
print 8;
print 7;
```

```text
chunk <main> params=0 locals=0 instructions=7 bytes=13
0000 CONST 0 ; 7
0003 PRINT
0004 CONST 1 ; 8
0007 PRINT
0008 CONST 0 ; 7
0011 PRINT
0012 HALT
```

El segundo `7` reutiliza el índice `0`. Un programa vacío compila a `chunk <main> params=0 locals=0 instructions=1 bytes=1` seguido de `0000 HALT`. Con 260 constantes distintas, la última es `CONST 259`: el operando de dos bytes lo permite.

### Errores

`bytecode` corre todas las fases anteriores. Si hay cualquier error, no se genera código: se imprimen los diagnósticos y el código de salida es 65. Por ejemplo, con `print 1;` y luego `print nope;`, stdout queda vacío.

### Cómo implementarlo

1. Define los opcodes como constantes o como un enum y una tabla con su nombre y si llevan operando.
2. Escribe `emitir(op)` y `emitir(op, operando)`: agregan bytes al chunk actual y devuelven el desplazamiento donde empezó la instrucción. Lo necesitarás para parchear saltos en la etapa 12.
3. Escribe `constante(valor)`: busca el valor en el pool y, si no está, lo agrega.
4. Escribe el desensamblador **leyendo los bytes**, no una lista aparte de instrucciones: así compruebas que la codificación es correcta. Para comentar `GET_LOCAL` con el nombre de la variable puedes guardar una nota por desplazamiento al emitir.
5. Guarda también, por instrucción, la línea del código que la generó: la VM la usará en sus mensajes de error (etapa 14).

### Prueba local

```sh
printf 'bytecode\nprint 42;\n' | ./.shipcode/app
```

Debe imprimir el encabezado `chunk <main> params=0 locals=0 instructions=3 bytes=5` y las líneas `0000 CONST 0 ; 42`, `0003 PRINT` y `0004 HALT`.

### Si algo falla

- **Desplazamientos que avanzan de uno en uno**: las instrucciones con operando ocupan 3 bytes.
- **Índices de constantes repetidos o saltados**: el pool se llena en orden de primer uso y nunca repite un valor.
- **El índice 259 sale como 3**: guardaste el operando en un solo byte.
- **Falta la línea vacía entre chunks o sobra al final**: solo va **entre** chunks; la salida termina con el salto de línea de la última instrucción.

### Criterios de aceptación

- ✅ Compila `print` con una constante y termina `<main>` con `HALT`.
- ✅ Un programa vacío compila a `HALT`.
- ✅ Reutiliza el índice del pool para una constante repetida.
- ✅ Los booleanos usan `TRUE` y `FALSE` en lugar del pool.
- ✅ Las sentencias de expresión descartan su valor con `POP`.
- ✅ Guarda cero y el mayor `int` en el pool.
- ✅ Los índices mayores que 255 usan el operando de dos bytes.
- ✅ Los programas con errores no producen bytecode.
