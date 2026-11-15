## Control de flujo: `if`, `else` y `while`

Tu parser ya maneja expresiones, `let`, asignaciones y bloques. Ahora agregas las sentencias que deciden **qué** se ejecuta y **cuántas veces**: condicionales y ciclos. Con ellas termina la sintaxis del programa principal; la etapa 5 añade las funciones.

### Sintaxis

```text
if CONDICIÓN { ... }
if CONDICIÓN { ... } else { ... }
if CONDICIÓN { ... } else if OTRA { ... } else { ... }
while CONDICIÓN { ... }
```

- La condición es cualquier expresión. No lleva paréntesis obligatorios: `if (a && b) {}` es válido porque `(a && b)` es una expresión entre paréntesis, que desaparece del árbol.
- Las llaves son **obligatorias** en el cuerpo, como en Rust o Go. Así no existe la ambigüedad del _dangling else_.
- Después de `else` va un bloque o **otro `if`**. Una cadena `else if` es un `if` dentro de la rama else.

### Cómo se imprimen

Siguen la regla de sangría de los bloques: la primera línea contiene la palabra y la condición; las ramas van debajo con dos espacios más; el `)` final se agrega a la última línea.

| Sentencia               | Forma                                 |
| ----------------------- | ------------------------------------- |
| `if c { A } else { B }` | `(if c` / rama then / rama else / `)` |
| `if c { A }`            | `(if c` / rama then / `)`             |
| `while c { A }`         | `(while c` / cuerpo / `)`             |

```text
ast
if n < 0 {
  print -1;
} else if n == 0 {
  print 0;
} else {
  print 1;
}
```

```text
(if (< n 0)
  (block
    (print (- 1)))
  (if (== n 0)
    (block
      (print 0))
    (block
      (print 1))))
```

La rama else del primer `if` es el segundo `if`, impreso con la misma sangría que la rama then. Un ciclo:

```text
ast
let i = 0;
while i < 3 {
  i = i + 1;
}
```

```text
(let i _ 0)
(while (< i 3)
  (block
    (assign i (+ i 1))))
```

### Errores nuevos

| Entrada                 | Diagnóstico                                     |
| ----------------------- | ----------------------------------------------- |
| `if x print x;`         | `1:6: error: expected '{', found 'print'`       |
| `if x {} else print 1;` | `1:14: error: expected '{', found 'print'`      |
| `else {}`               | `1:1: error: expected expression, found 'else'` |
| `while {}`              | `1:7: error: expected expression, found '{'`    |

`else` sin `if` no inicia ninguna sentencia, así que cae en el caso de expresión. En `while {}` la condición falta: el `{` no puede iniciar una expresión.

### Cómo implementarlo

1. En `sentencia()`, agrega los casos `if` y `while`. Después de la condición, llama a la misma función `bloque()` que ya usas.
2. Para `else`, decide con un solo token: si sigue `if`, parsea recursivamente otro `if`; si no, exige un bloque.
3. Reutiliza el impresor de bloques: la única novedad es la primera línea con la condición.

### Prueba local

```sh
printf 'ast\nif ready { print 1; }\n' | node src/index.ts
```

Debe imprimir tres líneas: `(if ready`, `  (block` y `    (print 1)))`.

### Si algo falla

- **La condición se come el bloque**: si tu parser de expresiones tratara `{` como inicio de algo, se rompería; en Mini `{` nunca inicia una expresión.
- **`else if` aparece dentro de un `(block`**: la rama else debe ser el nodo `if` mismo, no un bloque que lo contenga.
- **Sangría incorrecta en cadenas largas**: cada nivel suma exactamente dos espacios respecto a su padre.

### Criterios de aceptación

- ✅ Imprime `if` con ambas ramas y sin rama else.
- ✅ Anida `else if` como un `if` dentro de la rama else.
- ✅ Imprime un ciclo `while` con su cuerpo.
- ✅ Indenta control de flujo anidado en ciclos y bloques.
- ✅ Acepta una condición opcional entre paréntesis.
- ✅ Exige llaves en el cuerpo del `if` y después de `else`.
- ✅ Rechaza `else` sin un `if` previo y `while` sin condición.
