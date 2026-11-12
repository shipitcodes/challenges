## Expresiones con precedencia

Ya tienes un lexer que produce tokens con posiciones. Ahora construyes la primera parte del **parser**: convierte esos tokens en un [árbol de sintaxis abstracta](https://en.wikipedia.org/wiki/Abstract_syntax_tree "Representación en árbol de la estructura del programa, sin detalles como paréntesis o punto y coma") (AST) y lo imprime con el modo `ast`. En esta etapa un programa solo contiene dos tipos de sentencia: `print expr;` y `expr;`.

### Modelo mental: niveles de precedencia

`1 + 2 * 3` vale 7 porque `*` agrupa antes que `+`. El parser respeta esa regla con un nivel por cada grupo de operadores. De menor a mayor precedencia:

| Nivel | Operadores             | Asociatividad |
| ----- | ---------------------- | ------------- |
| 1     | `\|\|`                 | izquierda     |
| 2     | `&&`                   | izquierda     |
| 3     | `==` `!=`              | izquierda     |
| 4     | `<` `<=` `>` `>=`      | izquierda     |
| 5     | `+` `-`                | izquierda     |
| 6     | `*` `/` `%`            | izquierda     |
| 7     | `-` `!` unarios        | derecha       |
| 8     | literal, nombre, `( )` | —             |

Cada nivel parsea operandos del nivel siguiente y, mientras vea uno de sus operadores, sigue combinando hacia la izquierda: `10 - 4 - 3` es `(10 - 4) - 3`. Los unarios se aplican de derecha a izquierda: `- -x` es `-(-x)`. Comparar en cadena es válido en la sintaxis: `a < b < c` se agrupa como `(a < b) < c` (la etapa de tipos lo rechazará después). Esta técnica se llama [descenso recursivo por precedencia](https://www.engr.mun.ca/~theo/Misc/exp_parsing.htm "Parseo de expresiones con una función o un ciclo por nivel de precedencia"); un [parser de Pratt](https://journal.stuffwithstuff.com/2011/03/19/pratt-parsers-expression-parsing-made-easy/ "Variante que asocia a cada token una función y una precedencia") produce el mismo árbol.

### Salida del modo `ast`

Cada sentencia del nivel superior ocupa una línea. Las expresiones se imprimen como [expresiones S](https://en.wikipedia.org/wiki/S-expression "Notación de listas entre paréntesis: primero el operador, luego los operandos"):

| Construcción  | Forma impresa                                                |
| ------------- | ------------------------------------------------------------ |
| entero        | su valor decimal: `007` se imprime `7`                       |
| booleano      | `true`, `false`                                              |
| nombre        | el nombre: `total`                                           |
| binaria       | `(OP izquierda derecha)`: `(+ a 1)`                          |
| unaria        | `(OP operando)`: `(- x)`, `(! listo)`                        |
| `( expr )`    | la expresión interior: los paréntesis no existen en el árbol |
| `print expr;` | `(print EXPR)`                                               |
| `expr;`       | `(expr EXPR)`                                                |

Los átomos se separan con un espacio y no hay espacios después de `(` ni antes de `)`. Un programa sin sentencias (por ejemplo, solo comentarios) no imprime nada.

```text
ast
print (1 + 2) * -x;
done || ready && 3 < n;
```

```text
(print (* (+ 1 2) (- x)))
(expr (|| done (&& ready (< 3 n))))
```

### Errores de sintaxis

El parser se detiene en el **primer** error (no hay recuperación). El mensaje siempre tiene la forma `expected QUÉ, found TOKEN` y la posición es el inicio del token encontrado. El token se describe así:

| Token             | Descripción         |
| ----------------- | ------------------- |
| símbolo           | `';'`, `'*'`        |
| palabra reservada | `'print'`, `'else'` |
| identificador     | `identifier 'foo'`  |
| entero            | `integer 42`        |
| fin               | `end of input`      |

En esta etapa aparecen tres expectativas:

- Donde debe empezar un operando: `expected expression`.
- Después de `( expr`: `expected ')'`.
- Después de la expresión de una sentencia: `expected ';'`.

```text
ast
print 1 + 2
print 3;
```

```text
2:1: error: expected ';', found 'print'
```

`print 1 + ;` produce `1:11: error: expected expression, found ';'`, `print (1 + 2;` produce `1:13: error: expected ')', found ';'` y `* 3;` produce `1:1: error: expected expression, found '*'`. Los errores léxicos siguen funcionando: en modo `ast`, `print 1 # 2;` reporta `1:9: error: unexpected character '#'`.

### Cómo implementarlo

1. Lexea todo antes de parsear. El parser recorre la lista de tokens con un índice y dos operaciones: _ver_ el token actual y _consumirlo_.
2. Escribe una función `expect(símbolo)` que consume el token o lanza el error `expected 'símbolo', found ...`. La reutilizarás en todas las etapas.
3. Un nivel binario tiene esta forma (pseudocódigo):

   ```text
   nivel_suma():
     izq = nivel_producto()
     mientras el token actual sea + o -:
       op = consumir()
       der = nivel_producto()
       izq = Binaria(op, izq, der)
     devolver izq
   ```

4. Guarda en cada nodo su **span**: desde el inicio de su primer token hasta el fin del último; una expresión entre paréntesis incluye los paréntesis. Hoy no se imprime, pero la etapa 9 subraya expresiones completas con él.
5. Para imprimir, recorre el árbol recursivamente y concatena cadenas.

### Prueba local

```sh
printf 'ast\nprint 1 + 2 * 3;\n' | ./.shipcode/app      # Rust y C++
printf 'ast\nprint 1 + 2 * 3;\n' | node src/index.ts    # TypeScript
```

Debe imprimir `(print (+ 1 (* 2 3)))` y salir con 0.

### Si algo falla

- **`10 - 4 - 3` sale como `(- 10 (- 4 3))`**: usaste recursión por la derecha en un nivel binario; usa un ciclo.
- **Aparecen paréntesis extra**: no crees un nodo para `( expr )`; devuelve la expresión interior.
- **`-x * y` sale como `(- (* x y))`**: el unario debe consumir solo su operando inmediato.
- **El error apunta al token anterior**: la posición es la del token encontrado, no la del último consumido.

### Criterios de aceptación

- ✅ Agrupa `*` antes que `+`.
- ✅ Asocia `-` y `/` por la izquierda.
- ✅ Los paréntesis cambian la agrupación y no aparecen en el árbol.
- ✅ Anida `-` y `!` unarios y los liga más fuerte que `*`.
- ✅ Pone la comparación debajo de la aritmética y la igualdad debajo de la comparación.
- ✅ Da a `&&` más precedencia que `||`.
- ✅ Aplica los seis niveles binarios en una sola expresión.
- ✅ Imprime sentencias de expresión como `(expr ...)`.
- ✅ Un programa vacío no imprime nada.
- ✅ Reporta un operando faltante, un `)` faltante y un `;` faltante.
- ✅ Rechaza una sentencia que empieza con un operador binario.
- ✅ Los errores léxicos también detienen el modo `ast`.
