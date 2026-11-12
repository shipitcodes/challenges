## Saltos y parcheo

Ya compilas expresiones y variables en línea recta. Ahora el código debe **elegir** y **repetir**: `if`, `while` y los operadores de cortocircuito `&&` y `||` se traducen a saltos. El reto clásico es que, al emitir un salto hacia adelante, todavía no sabes a dónde va. La solución se llama [backpatching](https://en.wikipedia.org/wiki/Backpatching "Emitir un salto con un destino provisional y corregirlo cuando el destino se conoce"): emites el salto con un destino provisional y lo corriges después.

### Los destinos son absolutos

El operando de `JUMP` y `JUMP_IF_FALSE` es el **desplazamiento en bytes** de la instrucción destino dentro del chunk, y el desensamblador lo imprime con cuatro dígitos. `JUMP_IF_FALSE` desapila la condición siempre, salte o no. Un destino puede ser el byte justo después de la última instrucción de una rama, incluido el `HALT` final.

### Las cinco plantillas

Cada construcción se compila exactamente así (`L` marca el desplazamiento al que apunta un salto):

```text
if c { A }                 if c { A } else { B }        while c { A }
  <c>                        <c>                         L0: <c>
  JUMP_IF_FALSE L1           JUMP_IF_FALSE L1                JUMP_IF_FALSE L1
  <A>                        <A>                             <A>
L1:                          JUMP L2                         JUMP L0
                         L1: <B>                         L1:
                         L2:

a && b                     a || b
  <a>                        <a>
  JUMP_IF_FALSE L1           JUMP_IF_FALSE L1
  <b>                        TRUE
  JUMP L2                    JUMP L2
L1: FALSE                L1: <b>
L2:                      L2:
```

`a && b` es "si `a` entonces `b`, si no `false`", y `a || b` es "si `a` entonces `true`, si no `b`". Las dos son la misma plantilla de `if/else` aplicada a expresiones, y garantizan que `b` no se evalúe cuando no hace falta. Una cadena `else if` es un `if` dentro de la rama else: cada salto `JUMP` de una rama terminada apunta al final de **su** `if`, que en una cadena coincide con el final de toda la cadena.

```mermaid
---
title: if/else en bytecode
---
flowchart TB
  c["condición"] --> jif{"JUMP_IF_FALSE"}
  jif -- verdadera --> a["rama then"]
  jif -- falsa --> b["rama else"]
  a --> j["JUMP al final"]
  j --> fin["siguiente instrucción"]
  b --> fin
```

### Ejemplos

```text
bytecode
let x = 1;
if x > 0 {
  print 1;
} else {
  print 2;
}
```

```text
chunk <main> params=0 locals=1 instructions=12 bytes=28
0000 CONST 0 ; 1
0003 SET_LOCAL 0 ; x
0006 GET_LOCAL 0 ; x
0009 CONST 1 ; 0
0012 GT
0013 JUMP_IF_FALSE 0023
0016 CONST 0 ; 1
0019 PRINT
0020 JUMP 0027
0023 CONST 2 ; 2
0026 PRINT
0027 HALT
```

```text
bytecode
let i = 0;
while i < 3 {
  i = i + 1;
}
print i;
```

```text
chunk <main> params=0 locals=1 instructions=14 bytes=34
0000 CONST 0 ; 0
0003 SET_LOCAL 0 ; i
0006 GET_LOCAL 0 ; i
0009 CONST 1 ; 3
0012 LT
0013 JUMP_IF_FALSE 0029
0016 GET_LOCAL 0 ; i
0019 CONST 2 ; 1
0022 ADD
0023 SET_LOCAL 0 ; i
0026 JUMP 0006
0029 GET_LOCAL 0 ; i
0032 PRINT
0033 HALT
```

El ciclo vuelve a `0006`, donde empieza la condición, no a `0000`. Las variables declaradas dentro de un cuerpo siguen las reglas de ranuras de la etapa 11: el cuerpo es un bloque.

### Cómo implementarlo

1. `emitir(JUMP_IF_FALSE, 0)` devuelve el desplazamiento de la instrucción. Guárdalo.
2. Cuando llegues al destino, `parchear(desplazamiento)`: escribe el tamaño actual del código en los dos bytes del operando.
3. Para un salto hacia atrás (`while`), guarda el desplazamiento del inicio de la condición **antes** de compilarla y emítelo directamente.
4. Para `&&` y `||` usa las mismas dos funciones: no necesitas opcodes nuevos.

### Prueba local

```sh
printf 'bytecode\nlet a = true;\nprint a || false;\n' | ./.shipcode/app
```

Debe mostrar `JUMP_IF_FALSE`, `TRUE`, `JUMP` y, en el destino del primer salto, `FALSE` (el operando `b`), seguido de `PRINT`.

### Si algo falla

- **Un destino apunta a la mitad de una instrucción**: parcheaste antes de emitir la última instrucción de la rama.
- **`JUMP` de la rama then salta a la rama else**: el `JUMP` se parchea después de compilar la rama else, no antes.
- **El ciclo salta al inicio del chunk**: guarda el inicio de la condición, no el del programa.
- **Falta un `POP` en tu VM más adelante**: recuerda que `JUMP_IF_FALSE` siempre desapila.

### Criterios de aceptación

- ✅ `JUMP_IF_FALSE` salta la rama then de un `if` sin else.
- ✅ La rama then salta por encima de la rama else.
- ✅ Parchea cada salto de una cadena `else if`.
- ✅ Un ciclo salta de regreso a su condición y sale hacia adelante.
- ✅ Los ciclos anidados parchean sus propios destinos.
- ✅ Compila `&&` como una condicional que apila `false`.
- ✅ Compila `||` como una condicional que apila `true`.
- ✅ Combina saltos de cortocircuito con saltos de ciclo.
- ✅ Un salto hacia adelante puede apuntar a `HALT`.
