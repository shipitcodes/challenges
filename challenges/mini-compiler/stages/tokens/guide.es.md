## Tu compilador, de principio a fin

En este proyecto construyes un compilador completo para **Mini**, un lenguaje pequeño con tipos estáticos, y la máquina virtual que ejecuta su bytecode. Todo vive en **un solo programa** que lee la entrada estándar y escribe su resultado en la salida estándar. Cada etapa añade una fase del compilador y cada fase tiene su propio modo de salida, así que las pruebas pueden observar exactamente la capa que estás construyendo.

Esta primera guía es también la **referencia del lenguaje**: aquí está la gramática completa, los modos, los códigos de salida y las reglas de enteros. Las siguientes etapas detallan cada parte cuando la necesitas. Vuelve a esta página cuando quieras ver el panorama completo.

### El contrato del programa

Tu programa lee **toda** la entrada estándar. La primera línea, sin el salto de línea, es el **modo**. Todo lo que viene después del primer `\n` es el **código fuente** en Mini. La línea 1 del código es la línea siguiente al modo.

```text
tokens            ← línea de modo
let x = 1;        ← línea 1 del código fuente
print x;          ← línea 2
```

| Modo                    | Etapa en que aparece  | Qué imprime en stdout                             |
| ----------------------- | --------------------- | ------------------------------------------------- |
| `tokens`                | 1 · Tokens            | Un token por línea, con su span                   |
| `ast`                   | 2 a 5                 | El árbol de sintaxis como expresiones S           |
| `symbols`               | 6 · Tabla de símbolos | A qué declaración apunta cada uso de un nombre    |
| `types`                 | 7 · Tipos             | El tipo de cada declaración                       |
| `check`                 | 8 · Flujo             | `ok` si el programa es válido                     |
| `bytecode`              | 10 a 13               | El desensamblado canónico del bytecode            |
| `run`                   | 14 y 15               | Lo que imprime el programa al ejecutarse en tu VM |
| `bytecode -O`, `run -O` | 16 · Optimizaciones   | Lo mismo, con el optimizador activado             |

La línea de modo debe ser exactamente una de esas nueve. Cualquier otra cosa es un error de uso.

| Código de salida | Significado                                                                                  |
| ---------------- | -------------------------------------------------------------------------------------------- |
| `0`              | Éxito. stdout tiene el resultado del modo.                                                   |
| `64`             | Modo desconocido. stderr: `error: unknown mode 'X'` (X es la línea completa). stdout vacío.  |
| `65`             | Error de compilación (léxico, sintáctico o semántico). Diagnósticos en stderr. stdout vacío. |
| `70`             | Error en tiempo de ejecución (modos `run`). stdout conserva lo que el programa ya imprimió.  |

Estos números vienen de la convención [sysexits](https://man.freebsd.org/cgi/man.cgi?query=sysexits "Convención BSD de códigos de salida: 64 uso incorrecto, 65 datos inválidos, 70 error interno") que también usa _clox_. Un diagnóstico de compilación siempre empieza así:

```text
LÍNEA:COLUMNA: error: mensaje
```

Las pruebas comparan stdout **byte por byte** y buscan el diagnóstico dentro de stderr. Nunca escribas mensajes de depuración en stdout.

```mermaid
---
title: Cada modo corta el pipeline en una fase distinta
---
flowchart LR
  src[Código fuente] --> lex[Lexer] --> parse[Parser] --> names[Nombres] --> types[Tipos] --> flow[Flujo] --> opt[Optimizador -O] --> gen[Generador] --> vm[VM]
  lex -.-> m1[tokens]
  parse -.-> m2[ast]
  names -.-> m3[symbols]
  types -.-> m4[types]
  flow -.-> m5[check]
  gen -.-> m6[bytecode]
  vm -.-> m7[run]
```

Cada modo ejecuta las fases **hasta la suya** y se detiene. Por ejemplo, `symbols` no revisa tipos, pero `bytecode` y `run` revisan todo antes de generar código.

### Mini en un vistazo

```text
// Comentarios de línea
fn fact(n: int) -> int {
  if n <= 1 { return 1; }
  return n * fact(n - 1);
}

fn twice(f: fn(int) -> int, x: int) -> int {
  return f(f(x));
}

fn inc(n: int) -> int { return n + 1; }

let total = 0;          // tipo inferido: int
let ready: bool;        // declarada sin valor
ready = total < 10;
while ready {
  total = total + fact(3);
  ready = total < 10;
}
print total;            // 12
print twice(inc, 5);    // 7
print inc;              // <fn inc>
```

- Tipos: `int` (entero de 32 bits con signo), `bool` y tipos función como `fn(int, bool) -> int` o `fn(int)` (sin valor de retorno).
- Las funciones solo se declaran en el nivel superior y son **valores de primera clase**: se guardan en variables, se pasan, se devuelven, se comparan con `==` y se imprimen como `<fn nombre>`.
- Las sentencias del nivel superior forman el programa principal, `<main>`. Las funciones **no capturan** variables del programa principal: no hay closures.
- No hay cadenas, arreglos, `break` ni recuperación de errores de sintaxis. Es un lenguaje pequeño a propósito, para que el esfuerzo vaya a las fases del compilador.

### Gramática completa

Esta es toda la sintaxis de Mini en notación [EBNF](https://www.iso.org/standard/26153.html "Notación estándar para describir gramáticas"). La columna derecha indica la etapa que la implementa.

```text
program    = { fn_decl | statement } EOF ;                        (2–5)
fn_decl    = "fn" IDENT "(" [ param { "," param } ] ")"
             [ "->" type ] block ;                                (5)
param      = IDENT ":" type ;                                     (5)
type       = "int" | "bool"                                       (3)
           | "fn" "(" [ type { "," type } ] ")" [ "->" type ] ;   (5)
block      = "{" { statement } "}" ;                              (3)
statement  = "let" IDENT ( ":" type [ "=" expr ] | "=" expr ) ";" (3)
           | IDENT "=" expr ";"                                   (3)
           | "print" expr ";"                                     (2)
           | "if" expr block [ "else" ( if_stmt | block ) ]       (4)
           | "while" expr block                                   (4)
           | "return" [ expr ] ";"                                (5)
           | block                                                (3)
           | expr ";" ;                                           (2)
expr       = or ;
or         = and { "||" and } ;                                   (2)
and        = equality { "&&" equality } ;                         (2)
equality   = comparison { ( "==" | "!=" ) comparison } ;          (2)
comparison = term { ( "<" | "<=" | ">" | ">=" ) term } ;          (2)
term       = factor { ( "+" | "-" ) factor } ;                    (2)
factor     = unary { ( "*" | "/" | "%" ) unary } ;                (2)
unary      = ( "-" | "!" ) unary | call ;                         (2)
call       = primary { "(" [ expr { "," expr } ] ")" } ;          (5)
primary    = INT | "true" | "false" | IDENT | "(" expr ")" ;      (2)
```

Una sentencia que empieza con un identificador seguido **inmediatamente** de `=` es una asignación; cualquier otra que empiece con un identificador es una expresión.

### Enteros

`int` es un entero de 32 bits en complemento a dos. Las operaciones **dan la vuelta** (no hay error por desbordamiento): `2147483647 + 1` vale `-2147483648`. La división trunca hacia cero y `%` toma el signo del dividendo. Dividir o calcular `%` entre cero es un error en tiempo de ejecución. Las etapas 14 y 16 explican cómo lograrlo en cada lenguaje.

## Etapa 1: el analizador léxico

El **lexer** convierte el texto en una secuencia de [tokens](https://en.wikipedia.org/wiki/Lexical_analysis#Token "La unidad mínima con significado: una palabra reservada, un nombre, un número o un símbolo"). Es la única fase que mira caracteres; las demás trabajan con tokens. Si guardas bien las posiciones aquí, todos los errores del compilador podrán señalar el lugar exacto.

### Reglas léxicas

- **Espacios**: espacio, tabulador, `\r` y `\n` separan tokens y se descartan.
- **Comentarios**: `//` hasta el final de la línea. Se descartan. Dentro de un comentario se permite cualquier texto, incluido UTF-8.
- **Identificadores**: una letra ASCII o `_`, seguida de letras, dígitos o `_`. Distinguen mayúsculas: `Int` es un identificador.
- **Palabras reservadas** (11): `fn let if else while return print true false int bool`. Un identificador que _contiene_ una palabra reservada, como `iffy`, sigue siendo identificador.
- **Enteros**: uno o más dígitos decimales. Se aceptan ceros a la izquierda (`007`). El valor debe ser como máximo `2147483647`. No hay literales negativos: `-5` son dos tokens.
- **Símbolos** (23): `+ - * / % ! = == != < <= > >= && || ( ) { } , ; : ->`.
- **Munch máximo**: si dos caracteres forman un símbolo de dos caracteres, ese gana. `<=` es un token, `<-` son dos (`<` y `-`). `12abc` es el entero `12` seguido del identificador `abc`.

### Posiciones

- Las líneas y columnas empiezan en 1. La columna cuenta **bytes** desde el inicio de la línea; un tabulador cuenta como una columna. Como fuera de los comentarios todo es ASCII, en la práctica bytes y caracteres coinciden.
- El span de un token va de su primer carácter hasta la posición **justo después** del último (fin exclusivo). `let` en el inicio de la línea 1 ocupa `1:1-1:4`.
- Siempre hay un token final `eof` con inicio y fin iguales, en la posición donde iría el siguiente carácter. Si el código termina en `\n`, `eof` está en la columna 1 de la línea siguiente.

### Salida del modo `tokens`

Un token por línea, en orden: `INICIO-FIN TIPO TEXTO`. El tipo es `keyword`, `identifier`, `integer` o `symbol`, y el texto es exactamente el que aparece en el código. La última línea es `eof`, sin texto.

```text
tokens
let answer: int = 42;
```

```text
1:1-1:4 keyword let
1:5-1:11 identifier answer
1:11-1:12 symbol :
1:13-1:16 keyword int
1:17-1:18 symbol =
1:19-1:21 integer 42
1:21-1:22 symbol ;
2:1-2:1 eof
```

Con código vacío la salida es solo `1:1-1:1 eof`.

### Errores léxicos

Al primer error, el lexer se detiene: stdout queda vacío, stderr recibe el diagnóstico y el programa sale con `65`.

| Situación                                         | Mensaje                        |
| ------------------------------------------------- | ------------------------------ |
| Carácter ASCII visible que no inicia ningún token | `unexpected character '@'`     |
| Cualquier otro byte: no ASCII o de control        | `invalid character`            |
| Entero mayor que `2147483647`                     | `integer literal out of range` |

La posición es la del carácter problemático o la del inicio del literal. Un `&` o un `|` solos no existen en Mini:

```text
tokens
print a & b;
```

```text
1:9: error: unexpected character '&'
```

Para `let café = 1;` el error es `1:8: error: invalid character`: la `é` está en la columna 8. Para `print 2147483648;` es `1:7: error: integer literal out of range`. Desde la etapa 9 los diagnósticos tendrán además contexto; por ahora basta la primera línea.

### Cómo implementarlo

1. Lee stdin **como bytes**. Separa la línea de modo y valida el modo antes de lexear. En TypeScript, `readFileSync(0).toString("latin1")` hace que cada byte sea un carácter y las columnas coincidan con el contrato; consulta [cómo leer stdin](ref:read-stdin "Lectura completa de la entrada estándar en tu lenguaje").
2. Recorre el texto con un índice y lleva `línea` y `columna`. Avanza la columna con cada byte consumido; al ver `\n`, incrementa la línea y vuelve a la columna 1.
3. Antes de cada token, salta espacios y comentarios en un mismo ciclo (puede haber varios seguidos).
4. Para los símbolos, mira primero los dos próximos caracteres y luego uno.
5. Para los enteros, acumula el valor y detente en cuanto pase de `2147483647`: un número de 30 dígitos no debe desbordar tu variable.
6. Guarda en cada token su tipo, su texto y su span. Las etapas siguientes los necesitan para los mensajes de error.

### Cómo empezar y probar localmente

El starter de tu lenguaje ya lee stdin, separa la línea de modo y falla a propósito con `error: implementa ...` y código 1. Por eso **todas las pruebas fallan al principio**: es lo esperado. Desde la raíz del proyecto, compila con el comando `build` de `shipcode.yml` (si existe) y ejecuta el comando `run` con una entrada:

```sh
# Rust y C++: primero el build de shipcode.yml
printf 'tokens\nlet x = 1;\n' | ./.shipcode/app
# TypeScript
printf 'tokens\nlet x = 1;\n' | node src/index.ts
echo "código de salida: $?"
```

Cuando la salida coincida, ejecuta `shipcode test` para correr las pruebas en la nube y `shipcode submit` para registrar la etapa. Cada ejecución vuelve a probar todas las etapas anteriores, así que el formato de `tokens` debe quedarse igual hasta el final.

### Si algo falla

- **Columnas corridas en uno**: probablemente cuentas desde 0 o el fin del span no es exclusivo.
- **`eof` en la línea equivocada**: recuerda que, si el código termina en `\n`, `eof` está en la línea siguiente.
- **`<=` aparece como dos tokens**: revisa los símbolos de dos caracteres antes que los de uno.
- **La prueba del modo desconocido falla**: el mensaje va en stderr, stdout queda vacío y el código es 64.
- **Salida correcta pero la prueba falla**: revisa el salto de línea final y que no imprimas nada extra en stdout.

### Criterios de aceptación

- ✅ Imprime cada token de una declaración con su span.
- ✅ Reconoce los 23 operadores y símbolos de puntuación.
- ✅ Prefiere los símbolos de dos caracteres aunque no haya espacios.
- ✅ Distingue las 11 palabras reservadas de identificadores que las contienen.
- ✅ Lee enteros, incluidos ceros a la izquierda y el máximo `2147483647`, y separa `12abc` en dos tokens.
- ✅ Ignora comentarios (también con UTF-8) y líneas vacías; un tabulador cuenta como una columna.
- ✅ Con código vacío imprime solo `1:1-1:1 eof`.
- ✅ Sin salto de línea final, `eof` queda justo después del último carácter.
- ✅ Reporta `unexpected character` para `@` y para un `&` suelto.
- ✅ Reporta `integer literal out of range` para `2147483648`.
- ✅ Reporta `invalid character` para texto no ASCII fuera de comentarios.
- ✅ Rechaza un modo desconocido con `error: unknown mode '...'` y código 64.
