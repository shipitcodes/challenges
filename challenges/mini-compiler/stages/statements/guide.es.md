## Declaraciones, asignaciones y bloques

Tu parser ya entiende expresiones, `print` y sentencias de expresión. Ahora agregas las sentencias que manejan estado: declarar variables con `let`, reasignarlas y agruparlas en bloques `{ ... }`. También aparecen los primeros **tipos** en la sintaxis: `int` y `bool`.

### Las formas nuevas

```text
let a = 1;          // valor inicial, el tipo se infiere después
let b: int = 2;     // tipo y valor inicial
let c: bool;        // solo tipo: se asignará más tarde
c = b > a;          // asignación
{                   // bloque: abre un ámbito nuevo
  let d = 3;
  print d;
}
```

Reglas exactas:

- Después del nombre de un `let` debe venir `:` o `=`. Con `:` sigue un tipo y, opcionalmente, `= valor`. Un `let x;` es un error de sintaxis.
- Un tipo es `int` o `bool` (los tipos función llegan en la etapa 5). Un identificador como `string` no es un tipo.
- Una sentencia que empieza con un **identificador seguido inmediatamente de `=`** es una asignación. Así se distingue `x = 1;` de `x == 1;`, que es una expresión. `(x) = 1;` no es una asignación: tras la expresión `(x)` se espera `;`.
- Un bloque contiene cero o más sentencias y termina con `}`. Un bloque puede aparecer como sentencia en cualquier lugar, incluido el nivel superior.

### Cómo se imprimen

Las sentencias simples ocupan una línea. Un bloque se imprime como `(block` y cada sentencia interior va en su propia línea con **dos espacios más** de sangría; el `)` que cierra el bloque se agrega **al final de la última línea**, como en Lisp. Un bloque vacío es `(block)`.

| Sentencia         | Forma impresa        |
| ----------------- | -------------------- |
| `let a = 1;`      | `(let a _ 1)`        |
| `let b: int = 2;` | `(let b int 2)`      |
| `let c: bool;`    | `(let c bool _)`     |
| `x = x + 1;`      | `(assign x (+ x 1))` |
| `{ }`             | `(block)`            |

El `_` marca una parte ausente: sin tipo o sin valor inicial.

```text
ast
{
  let a = 1;
  {
    print a;
  }
  {}
}
print 2;
```

```text
(block
  (let a _ 1)
  (block
    (print a))
  (block))
(print 2)
```

Observa cómo `(print a))` cierra a la vez el `print` y el bloque interior, y `(block))` cierra el bloque vacío y el exterior.

### Errores nuevos

| Entrada                | Diagnóstico                                            |
| ---------------------- | ------------------------------------------------------ |
| `let x;`               | `1:6: error: expected ':' or '=', found ';'`           |
| `let = 5;`             | `1:5: error: expected identifier, found '='`           |
| `let if = 1;`          | `1:5: error: expected identifier, found 'if'`          |
| `let s: string = 1;`   | `1:8: error: expected type, found identifier 'string'` |
| `(x) = 1;`             | `1:5: error: expected ';', found '='`                  |
| `print 1;` y luego `}` | `2:1: error: expected expression, found '}'`           |

Un bloque sin cerrar se detecta al llegar al final: con `{` en la línea 1, `print 1;` en la 2 y un salto de línea final, el error es `3:1: error: expected '}', found end of input`. El ciclo de un bloque debe detenerse en `}` **o** en `eof`; de lo contrario, intentarías parsear una sentencia en el fin de la entrada.

### Cómo implementarlo

1. Escribe una función `sentencia()` que decide por el primer token: `let`, `print`, `{` o, si es un identificador y el **siguiente** token es `=`, una asignación. Todo lo demás es una expresión seguida de `;`.
2. Escribe `tipo()` aparte: la etapa 5 la ampliará para tipos función.
3. Para imprimir con sangría, genera una lista de líneas. Cada sentencia agrega sus líneas con el prefijo de su nivel; al terminar un bloque, concatena `)` a la última línea de la lista.

### Prueba local

```sh
printf 'ast\nlet b: int = 2;\n{ b = b + 1; }\n' | ./.shipcode/app
```

Debe imprimir `(let b int 2)`, luego `(block` y `  (assign b (+ b 1)))`.

### Si algo falla

- **`x == 1;` se parsea como asignación**: compara el siguiente token con el símbolo `=`, no con un prefijo de texto.
- **Paréntesis de cierre en una línea aparte**: el `)` se agrega a la última línea existente.
- **`let x;` da `expected '='`**: el mensaje debe mencionar las dos opciones: `expected ':' or '='`.

### Criterios de aceptación

- ✅ Imprime las tres formas de `let` con `_` en las partes ausentes.
- ✅ Distingue la asignación `x = ...` de la expresión `x == ...`.
- ✅ Indenta bloques anidados y cierra los paréntesis en la última línea.
- ✅ Rechaza `let` sin tipo ni valor, sin nombre o con una palabra reservada como nombre.
- ✅ Rechaza un tipo que no es `int`, `bool` ni `fn`.
- ✅ Reporta un `}` faltante al final de la entrada.
- ✅ Solo un nombre seguido de `=` es una asignación.
- ✅ Rechaza una `}` sin un bloque abierto.
