## Ya lees programas correctos; ahora rechaza los rotos

Tu lector convierte tokens bien formados en datos. Los programas reales muchas
veces están rotos: falta un `)`, sobra otro, una comilla no tiene nada después.
En esta etapa el lector reporta esos **errores estructurales** con una posición
precisa, con el mismo formato y código de salida que los errores léxicos de la
etapa 1.

La regla que lo vuelve simple y predecible: **el intérprete lee el programa
completo antes de hacer cualquier cosa con él.** Si la lectura falla, ahora no
se vuelca nada y, a partir de la etapa 4, no se evalúa nada.

## Dos fases, dos tipos de error de sintaxis

```mermaid
---
title: Dónde se detecta cada error de sintaxis
---
flowchart LR
  text["texto fuente"] --> p1["fase 1: tokenizar todo"]
  p1 -->|"error léxico"| e1["error de sintaxis, código 2"]
  p1 --> p2["fase 2: leer datos de los tokens"]
  p2 -->|"error estructural"| e2["error de sintaxis, código 2"]
  p2 --> ok["volcar o evaluar"]
```

1. **Tokeniza toda la entrada.** El primer error léxico (etapa 1) detiene todo.
2. **Lee datos a partir de los tokens.** El primer error estructural detiene
   todo.

Como las fases van una tras otra, un error léxico gana aunque un error
estructural aparezca antes en el texto. En `) "abc` el `)` suelto va primero,
pero la respuesta es `syntax error at 2:3: unterminated string`.

## Errores estructurales

Todos los errores de sintaxis usan el mismo canal: **stdout vacío**, una línea
en stderr y código de salida 2.

```text
syntax error at <línea>:<columna>: <mensaje>
```

| Mensaje                          | Cuándo                                         | Posición            |
| -------------------------------- | ---------------------------------------------- | ------------------- |
| `unexpected closing parenthesis` | aparece un `)` donde se espera un dato         | ese `)`             |
| `unclosed parenthesis`           | la entrada termina con una lista abierta       | el `(` de esa lista |
| `missing datum after <prefijo>`  | la entrada termina justo después de un prefijo | el token de prefijo |

`<prefijo>` es el tipo del token: `quote`, `quasiquote`, `unquote` o
`unquote-splicing`.

"Donde se espera un dato" significa en el nivel superior o inmediatamente
después de un prefijo. Dentro de una lista, `)` simplemente la cierra. Por eso
`'(a ')` falla en el último `)`: la segunda comilla espera su dato y encuentra
`)`.

### Al final de la entrada, reporta la construcción sin terminar más interna

Cuando se acaban los tokens, puede haber varias construcciones sin terminar a
la vez. Reporta la **más interna**: la que tu lector recursivo está leyendo
cuando se le acaban.

| Entrada      | Construcción más interna sin terminar | Error                                                       |
| ------------ | ------------------------------------- | ----------------------------------------------------------- |
| `(a (b c)`   | la lista externa                      | `syntax error at 2:1: unclosed parenthesis`                 |
| `(a (b`      | la lista `(b`                         | `syntax error at 2:4: unclosed parenthesis`                 |
| `` `(a ,@ `` | el prefijo `,@`                       | `syntax error at 2:5: missing datum after unquote-splicing` |

(Todos los ejemplos de esta guía empiezan con la línea `;; mode: ast`, así que
la primera línea de código es la 2.)

### No se imprime nada si alguna forma está rota

```lisp
;; mode: ast
(a)
(b))
```

stdout queda vacío, aunque `(a)` y `(b)` estén bien; stderr es:

```text
syntax error at 3:4: unexpected closing parenthesis
```

Las posiciones cuentan todas las líneas, incluidos comentarios y líneas en
blanco.

## Varias formas no son un error

Un programa es una secuencia de formas de nivel superior, así que `(+ 1 2) 3`
son dos datos válidos. Solo los paréntesis y los prefijos pueden quedar
desbalanceados.

## Cómo abordarlo

- Revisa el fin de los tokens exactamente donde se necesita un dato: al inicio
  del ciclo que lee los elementos de una lista y justo después de un prefijo. El
  ciclo de nivel superior solo llama a tu lector de datos mientras queden
  tokens.
- La regla de la construcción más interna sale sola: la llamada activa más
  profunda es la primera en notar que se acabaron los tokens. Dale la posición
  del `(` o del prefijo que está leyendo.
- Reutiliza un solo tipo de error con línea, columna y mensaje para errores
  léxicos y estructurales; la plantilla ya lo imprime y termina con 2.
- Acumula la salida en memoria, o dale formato solo cuando la lectura terminó
  bien, para que un error de sintaxis deje stdout vacío.

## Pruébalo localmente

```sh
printf ';; mode: ast\n(define (f x)\n  (* x x)\n' | python3 main.py; echo "exit=$?"
```

Esperado: `syntax error at 2:1: unclosed parenthesis` en stderr y luego
`exit=2`.

## Cuando una prueba falla

- **Reportaste 3:3 para una lista externa sin cerrar:** señalaste el final de
  la entrada; señala el `(` sin pareja.
- **`(a (b` reportó el `(` externo:** reporta la lista abierta más interna.
- **`'(a ')` dijo "missing datum":** un `)` donde se espera un dato es un
  paréntesis de cierre inesperado.
- **`` `(a ,@ `` reportó la lista abierta:** el prefijo colgante es más interno
  que la lista.
- **`) "abc` reportó el `)`:** tokeniza toda la entrada antes de leer.
- **Se imprimió algo antes del error:** lee todo primero.

## Criterios de aceptación

- [ ] Reporta una lista sin cerrar en su paréntesis de apertura.
- [ ] Señala la lista externa cuando solo ella queda abierta.
- [ ] Señala la lista más interna que sigue abierta.
- [ ] Rechaza un paréntesis de cierre suelto.
- [ ] Rechaza un paréntesis de cierre sobrante tras una forma.
- [ ] Rechaza un paréntesis de cierre justo después de una comilla.
- [ ] Reporta una comilla sin nada después.
- [ ] Reporta un `,@` colgante antes que la lista abierta.
- [ ] Reporta un error léxico antes que uno estructural anterior.
- [ ] No imprime nada si una forma posterior está rota.
- [ ] Cuenta las líneas de comentario al reportar posiciones.
