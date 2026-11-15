## Ya tienes tokens; ahora construye datos

Tu tokenizador convierte el texto en una lista plana de tokens con posición. En
esta etapa el **lector** convierte esa lista en datos anidados: átomos y listas.
En Lisp, lo que produce el lector es a la vez el árbol de sintaxis del programa
y datos comunes que un programa puede construir e inspeccionar. Esa propiedad,
el código como datos, es lo que hará posibles `quote` y las macros.

El modo tokens sigue funcionando igual. Esta etapa agrega el segundo modo:
cuando la primera línea es exactamente `;; mode: ast`, el intérprete lee el
programa completo e imprime el árbol de cada forma de nivel superior.

## Los datos que produce el lector

| Dato     | Viene de           | Conserva                                   |
| -------- | ------------------ | ------------------------------------------ |
| entero   | un token `integer` | su valor                                   |
| cadena   | un token `string`  | el texto decodificado                      |
| símbolo  | un token `symbol`  | su nombre                                  |
| booleano | un token `boolean` | verdadero o falso                          |
| lista    | `(` … `)`          | sus elementos, en orden; puede estar vacía |

**Una cadena y un símbolo son datos distintos aunque tengan los mismos
caracteres.** `"name"` es texto; `name` es un identificador que el evaluador
buscará. Elige representaciones que nunca se puedan confundir: un tipo propio
para los símbolos es la respuesta habitual. Si símbolos y cadenas fueran
cadenas simples del lenguaje anfitrión, las etapas siguientes no podrían
distinguir `(display "x")` de `(display x)`.

### Los prefijos son abreviaturas de listas

Los cuatro tokens de prefijo leen el **único dato** que les sigue y lo envuelven
en una lista de dos elementos:

| Código   | Se lee como            |
| -------- | ---------------------- |
| `'d`     | `(quote d)`            |
| `` `d `` | `(quasiquote d)`       |
| `,d`     | `(unquote d)`          |
| `,@d`    | `(unquote-splicing d)` |

El dato puede ser un átomo o una lista completa, y los prefijos se anidan:
`''a` se lee como `(quote (quote a))`. El lector solo construye las listas; su
significado llega en las etapas 4 y 10.

Un programa es una secuencia de cero o más datos de nivel superior, leídos en
orden.

```mermaid
---
title: El árbol que se lee de (+ 1 (* 2 3))
---
flowchart TD
  L1["list"] --> A["symbol +"]
  L1 --> B["integer 1"]
  L1 --> L2["list"]
  L2 --> C["symbol *"]
  L2 --> D["integer 2"]
  L2 --> E["integer 3"]
```

## Salida en modo ast

Imprime cada dato de nivel superior como un árbol, un nodo por línea, cada
línea terminada en LF. Un nodo a profundidad `d` lleva `2·d` espacios de
sangría; los datos de nivel superior tienen profundidad 0. Las líneas son:

| Nodo     | Línea                                                    |
| -------- | -------------------------------------------------------- |
| entero   | `integer <decimal canónico>`                             |
| cadena   | `string <forma escrita>` (comillas y los cuatro escapes) |
| símbolo  | `symbol <nombre>`                                        |
| booleano | `boolean #t` o `boolean #f`                              |
| lista    | `list`, seguida de sus elementos un nivel más adentro    |

La lista vacía es una línea `list` sin hijos. Los formatos de los valores son
los del volcado de tokens. Un programa sin datos no imprime nada. El código de
salida es 0.

```lisp
;; mode: ast
(define name "name")
'x
```

```text
list
  symbol define
  symbol name
  string "name"
list
  symbol quote
  symbol x
```

Varias formas de nivel superior, una lista vacía y una lista vacía anidada:

```lisp
;; mode: ast
x () (())
```

```text
symbol x
list
list
  list
```

En modo ast, los errores léxicos se reportan igual que en modo tokens: stdout
vacío, `syntax error at L:C: mensaje` en stderr y código 2. Las pruebas de esta
etapa usan paréntesis bien formados; la siguiente etapa define cada error
estructural.

## Cómo abordarlo

- Escribe una función recursiva que lea un dato a partir del token actual y
  avance más allá de él. Un paréntesis de apertura lee datos hasta su `)`; un
  prefijo lee exactamente un dato más.
- Reutiliza la lista de tokens de la etapa 1; no vuelvas a escanear el texto.
- Estos tipos se vuelven los valores del evaluador en la etapa 4, así que
  defínelos con cuidado desde ahora. En Python, `bool` es subclase de `int`
  (`True == 1`): revisa booleanos antes que enteros, en todas partes.
- Guarda la línea del primer token de cada dato de nivel superior. No la
  imprimirás hasta la etapa 11, donde las trazas de error la reportan.
- El [descenso recursivo](https://en.wikipedia.org/wiki/Recursive_descent_parser "Parser hecho de funciones que se llaman entre sí, una por regla de la gramática") basta: la anidación en las pruebas nunca
  pasa de 64 niveles.

## Pruébalo localmente

```sh
printf ';; mode: ast\n(+ 1 (* 2 3))\n' | python3 main.py
printf ';; mode: ast\n`(a ,b ,@c)\n' | python3 main.py
```

## Cuando una prueba falla

- **`string "name"` salió como `symbol name`:** tu lector perdió la diferencia
  entre ambos; conserva el tipo del token.
- **Falta `(quote x)`:** los prefijos deben producir una lista, no una marca en
  el dato siguiente.
- **`'(1 2)` quedó como `(quote 1)` seguido de una lista suelta:** el prefijo
  envuelve todo el dato siguiente, aunque sea una lista.
- **Sangría incorrecta:** dos espacios por nivel, sin espacios al final.
- **Un tabulador dentro de una cadena rompió la línea:** imprime las cadenas en
  forma escrita, escapando `\t` y `\n`.

## Criterios de aceptación

- [ ] Vuelca una llamada anidada como árbol con sangría.
- [ ] Etiqueta átomos entero, cadena, símbolo y booleano.
- [ ] Distingue una cadena de un símbolo con el mismo nombre.
- [ ] Representa listas vacías y anidadas vacías.
- [ ] Vuelca cada forma de nivel superior en orden.
- [ ] Aplica sangría a cuatro niveles de anidación.
- [ ] Expande `'x` a `(quote x)`.
- [ ] Expande comilla invertida, coma y coma-arroba a listas.
- [ ] Expande comillas anidadas.
- [ ] Vuelca las cadenas en forma escapada.
- [ ] Ignora comentarios dentro de una lista.
- [ ] También reporta errores léxicos en modo ast.
