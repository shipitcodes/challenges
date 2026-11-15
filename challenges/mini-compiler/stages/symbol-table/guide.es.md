## Tabla de símbolos y ámbitos

Tu parser produce el árbol completo de cualquier programa de Mini. Empieza la segunda fase: **entender** el programa. El primer paso es la [resolución de nombres](https://en.wikipedia.org/wiki/Name_resolution_%28programming_languages%29 "Decidir a qué declaración se refiere cada aparición de un nombre"): para cada uso de un nombre, encontrar la declaración a la que se refiere. El modo nuevo `symbols` imprime esa relación.

### Modelo mental: una pila de ámbitos

Un **ámbito** es un mapa de nombres a declaraciones. Mini tiene tres niveles:

```mermaid
---
title: Cadena de ámbitos de Mini
---
flowchart TB
  global["Global: todas las funciones (izadas)"]
  main["Programa principal: let del nivel superior"]
  f["Función: parámetros y let del cuerpo"]
  b1["Bloque { } anidado"]
  b2["Bloque { } anidado"]
  global --> main
  global --> f
  main --> b1
  f --> b2
```

- **Global**: todas las funciones del programa. Se registran **antes** de resolver cualquier otra cosa, así que una función es visible incluso antes de su declaración (se dice que están _izadas_). Eso permite la recursión mutua.
- **Programa principal**: las variables declaradas con `let` en el nivel superior.
- **Función**: sus parámetros **y** las declaraciones del nivel superior de su cuerpo comparten un solo ámbito. Su padre es el ámbito global, no el programa principal: una función **no ve** las variables del programa principal.
- Cada bloque `{ }` anidado, incluidos los cuerpos de `if`, `else` y `while`, abre un ámbito hijo que se cierra en su `}`.

Para resolver un nombre se busca desde el ámbito más interno hacia afuera; gana el primero que lo contiene. Un nombre interno **oculta** (_shadowing_) al externo solo mientras su ámbito está abierto.

### Reglas exactas

- Una variable es visible **después** de su sentencia `let`. Por eso en `let x = x + 1;` dentro de un bloque, la `x` del valor inicial es la exterior.
- Un nombre se declara una sola vez por ámbito. Una segunda declaración en el mismo ámbito es un error, aunque tenga otro tipo. Las funciones repetidas también.
- Los usos son: nombres dentro de expresiones (incluido el nombre que se llama, como `f` en `f(1)`) y el destino de una asignación. Las declaraciones no son usos.
- `return` en el nivel superior es un error: solo existe dentro de funciones.

### Salida del modo `symbols`

Una línea por uso, ordenadas por posición del uso:

```text
LÍNEA:COL nombre -> LÍNEA:COL tipo
```

La segunda posición es la del **nombre** en su declaración y `tipo` es `fn`, `param` o `var`.

```text
symbols
let x = 1;
{
  let x = x + 1;
  print x;
}
```

```text
3:11 x -> 1:5 var
4:9 x -> 3:7 var
```

Con funciones izadas:

```text
symbols
print isEven(4);
fn isEven(n: int) -> bool {
  if n == 0 { return true; }
  return isOdd(n - 1);
}
fn isOdd(n: int) -> bool {
  if n == 0 { return false; }
  return isEven(n - 1);
}
```

```text
1:7 isEven -> 2:4 fn
3:6 n -> 2:11 param
4:10 isOdd -> 6:4 fn
4:16 n -> 2:11 param
7:6 n -> 6:10 param
8:10 isEven -> 2:4 fn
8:17 n -> 6:10 param
```

Un programa sin usos no imprime nada.

### Errores

| Situación                              | Mensaje                                 | Posición            |
| -------------------------------------- | --------------------------------------- | ------------------- |
| Nombre sin declaración visible         | `undefined name 'b'`                    | el uso              |
| Segunda declaración en el mismo ámbito | `'a' is already declared in this scope` | el nombre repetido  |
| `return` en el nivel superior          | `return outside of a function`          | la palabra `return` |

```text
symbols
let limit = 10;
fn over(n: int) -> bool {
  return n > limit;
}
```

```text
3:14: error: undefined name 'limit'
```

Mini no tiene closures: capturar variables exige guardarlas fuera de la pila (_upvalues_), algo que queda fuera de este proyecto. Otros casos: `print n; let n = 1;` reporta `1:7: error: undefined name 'n'`; un parámetro redeclarado con `let` en el cuerpo de su función reporta `already declared`; en cambio, una variable local puede ocultar el nombre de una función porque el ámbito de la función es hijo del global.

### Cómo implementarlo

1. Recorre el árbol con una **pila de mapas**. Al entrar a un bloque, apila un mapa vacío; al salir, desapílalo.
2. Primer paso: registra todas las funciones en el mapa global.
3. Para el programa principal, la pila empieza como `[global, principal]`. Para cada función, como `[global, función]`, con los parámetros ya declarados.
4. En un `let`, resuelve primero el valor inicial y **después** declara el nombre.
5. Anota en cada nodo de nombre la declaración encontrada (o "sin resolver"). Las etapas de tipos, flujo y bytecode usan esa anotación, así que no vuelvas a buscar por texto más adelante.
6. Junta los usos en una lista y ordénalos por posición antes de imprimir.

### Prueba local

```sh
printf 'symbols\nlet a = 1;\nprint a;\n' | ./.shipcode/app
```

Debe imprimir `2:7 a -> 1:5 var`.

### Si algo falla

- **El valor inicial apunta a la variable nueva**: declara después de resolver el valor.
- **Una función ve variables del programa principal**: el padre del ámbito de una función es el global.
- **Un parámetro y un `let` del cuerpo conviven**: el cuerpo no abre un ámbito nuevo; usa el de la función.
- **Las líneas salen desordenadas**: ordena por línea y luego por columna del uso.

### Criterios de aceptación

- ✅ Lista cada uso, incluidos los destinos de asignación.
- ✅ Las declaraciones internas ocultan a las externas solo dentro de su bloque.
- ✅ Un valor inicial todavía ve la variable externa.
- ✅ Las funciones son visibles antes de su declaración.
- ✅ Parámetros y locales se resuelven dentro de su función; una local puede ocultar el nombre de una función.
- ✅ Reporta nombres no definidos, usados antes de declararse o fuera de su bloque.
- ✅ Las funciones no capturan variables del nivel superior.
- ✅ Rechaza declaraciones duplicadas: variables, parámetros, parámetro y local del cuerpo, y funciones.
- ✅ Rechaza `return` en el nivel superior.
