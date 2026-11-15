## Lo que ya tienes y lo que sigue

Tu parser ya cubre toda la gramática y escribe cualquier documento en forma canónica. No vas a reescribirlo. En esta etapa lo conviertes en una herramienta confiable: cada error dirá **en qué línea y columna** ocurrió, y dos límites impedirán que una entrada hostil lo derribe.

## El formato final de los errores

Desde esta etapa, cada error se escribe en stderr como una sola línea:

```text
error: line <L>, column <C>: <mensaje>
```

El mensaje es exactamente el que definiste en cada etapa; ahora va precedido por la posición. La única excepción es el límite de tamaño, que no tiene posición: `error: input exceeds 65536 bytes`. stdout sigue vacío y el código de salida sigue siendo 1.

Las pruebas de esta etapa revisan la línea completa, incluido su salto de línea final. Las de etapas anteriores revisan solo el final de la línea, así que siguen pasando.

## Dónde ocurre cada error

La **posición** de un error es el índice, contado en caracteres (puntos de código), del carácter donde lo detectas. Si la entrada terminó, la posición es la longitud del texto: justo después del último carácter. Estas son las reglas que ya fuiste usando:

| Mensaje                                        | Posición                                       |
| ---------------------------------------------- | ---------------------------------------------- |
| `expected a value, found <c>`                  | el carácter encontrado, o el fin de la entrada |
| `invalid literal`                              | la primera letra de la palabra                 |
| `expected end of input, found <c>`             | el primer carácter sobrante                    |
| `expected a digit, found <c>`                  | donde debía estar el dígito                    |
| `leading zeros are not allowed`                | el primer carácter del número, incluido el `-` |
| `exponent out of range`                        | el primer carácter del número, incluido el `-` |
| `unterminated string`                          | la comilla inicial de la cadena                |
| `unescaped control character U+00XX in string` | el carácter de control                         |
| `invalid escape sequence`                      | la barra invertida                             |
| `invalid unicode escape`                       | la barra invertida de ese escape               |
| `invalid surrogate pair`                       | la barra invertida del primer escape del par   |
| `expected ',' or ']', found <c>`               | el carácter encontrado, o el fin de la entrada |
| `expected a string key, found <c>`             | el carácter encontrado, o el fin de la entrada |
| `expected ':', found <c>`                      | el carácter encontrado, o el fin de la entrada |
| `expected ',' or '}', found <c>`               | el carácter encontrado, o el fin de la entrada |
| `nesting depth exceeds 100`                    | el `[` o `{` que abriría el nivel 101          |

En `<c>`, un carácter fuera del plano básico, como `🚀`, se escribe completo. En TypeScript y Java, si trabajas con unidades UTF-16 en lugar de puntos de código, tomarías solo la mitad del carácter.

## De la posición a línea y columna

El cursor conoce un índice; una persona necesita línea y columna. Ambas empiezan en 1:

- **línea**: 1 más la cantidad de saltos de línea (U+000A) que hay antes de la posición;
- **columna**: 1 más la cantidad de caracteres entre el último salto de línea anterior, o el inicio del texto, y la posición.

Solo U+000A cambia de línea. El retorno de carro U+000D cuenta como un carácter más, así que en un archivo con saltos CRLF cada línea se cuenta una sola vez. Las columnas cuentan puntos de código: `ñ` y `🚀` ocupan una columna cada uno, aunque usen 2 y 4 bytes.

```text
{
  "name": "Ana",
  "age" 30
}
```

Aquí falta `:` después de `"age"`. El `3` está en la línea 3, columna 9, así que el error es `error: line 3, column 9: expected ':', found '3'`.

Si el documento termina con un salto de línea y le falta algo, el fin de la entrada está al **principio de la línea siguiente**: `[1,` seguido de un salto produce `error: line 2, column 1: expected a value, found end of input`.

## Límites contra entradas hostiles

La especificación permite que un parser [fije límites](https://www.rfc-editor.org/rfc/rfc8259#section-9 "RFC 8259, sección 9: un parser puede limitar tamaño, profundidad y rango de los números"). Este proyecto usa dos, además del límite del exponente que ya tienes:

**Tamaño.** Si stdin tiene **más de 65536 bytes**, escribe `error: input exceeds 65536 bytes` y termina con código 1 sin parsear. Cuenta **bytes**, no caracteres: una `é` ocupa 2 bytes. Haz la comprobación donde el starter lee la entrada, con los bytes que ya leyó y antes de decodificarlos. Exactamente 65536 bytes sí se aceptan.

**Profundidad.** Cada array u objeto abierto aumenta la profundidad en 1; el contenedor raíz tiene profundidad 1. Se permiten 100 niveles. Si un `[` o un `{` abriría el nivel 101, el error es `nesting depth exceeds 100` en ese carácter. La profundidad es la del anidamiento **actual**: al cerrar un contenedor, vuelve a bajar. Un array con dos hijos de 99 niveles cada uno tiene profundidad 100 y es válido.

El límite de profundidad protege la pila: cada nivel es una llamada recursiva pendiente, y miles de `[` podrían provocar un desbordamiento de pila en lugar de un error controlado.

## Construye una pieza a la vez

1. Guarda en tu tipo de error la posición donde se detectó, si todavía no lo haces.
2. Escribe una función que convierta una posición en línea y columna.
3. Cambia el lugar donde se imprime el error para que use el formato final.
4. Pasa la profundidad actual a tus funciones de arrays y objetos y comprueba el límite al abrir cada uno.
5. Comprueba el tamaño de los bytes de stdin antes de decodificar.

## Cómo probar en tu computadora

Cambia `python3 main.py` por el `run` de tu track:

```sh
printf '{\n  "name": "Ana",\n  "age" 30\n}\n' | python3 main.py
printf '%s' '["ñ🚀" x]' | python3 main.py
printf '%101s' '' | tr ' ' '[' | python3 main.py
head -c 65537 /dev/zero | tr '\0' ' ' | python3 main.py; echo "exit=$?"
```

Deberías ver la línea 3 y columna 9; la columna 7; `nesting depth exceeds 100` en la columna 101; y `input exceeds 65536 bytes` con `exit=1`.

`shipcode test` ejecuta ahora las pruebas de todas las etapas juntas: es tu suite de regresión completa.

## Cómo depurarlo

- **La columna sale una unidad mayor o menor**: revisa si cuentas desde 0 o desde 1, y si el salto de línea pertenece a la línea anterior.
- **`code-point-columns` da 8 o 11**: cuentas unidades UTF-16 (8) o bytes (11), no puntos de código.
- **`crlf-lines` da la línea 5**: estás tratando el retorno de carro como otro salto de línea.
- **`depth-is-current-nesting` falla**: cuentas cuántos corchetes abriste en total, no cuántos siguen abiertos.
- **`size-over-limit` pasa como válido**: cuentas caracteres en lugar de bytes.
- **Python muestra `RecursionError`**: tu límite de profundidad no se comprueba antes de la llamada recursiva.

## Criterios de aceptación

- Un error en la primera línea indica la columna correcta.
- Un error en un documento de varias líneas indica línea y columna.
- El fin de entrada después de un salto final se ubica en la línea siguiente, columna 1.
- Los saltos CRLF cuentan una sola línea.
- Las columnas cuentan caracteres Unicode, no bytes ni unidades UTF-16.
- Un carácter inesperado fuera del plano básico se muestra completo.
- Un literal inválido señala su primera letra.
- Un número inválido señala su primer carácter.
- Una cadena sin cerrar señala su comilla inicial.
- Un escape inválido señala su barra invertida.
- Un salto de línea sin escapar dentro de una cadena se señala en su propia línea.
- Un par sustituto inválido señala su primer escape.
- 100 niveles de anidamiento se aceptan.
- El nivel 101 se rechaza, contando arrays y objetos.
- La profundidad mide el anidamiento actual, no el total de corchetes.
- Una entrada de exactamente 65536 bytes se acepta.
- Una entrada de más de 65536 bytes se rechaza aunque tenga menos caracteres.
- Un documento completo de varias líneas se escribe en forma canónica.

Cuando todo esté en verde, tienes un parser JSON construido desde cero, con su impresora canónica, errores útiles y límites. Ejecuta `shipcode submit` para registrarlo.
