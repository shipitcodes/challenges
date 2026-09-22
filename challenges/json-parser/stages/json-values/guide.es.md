## El contrato del proyecto

Tu programa debe leer **un documento JSON por la entrada estándar**. Si es válido, escribe en la salida estándar el mismo valor serializado como JSON compacto y termina con código 0. Si no es válido, no escribas nada en stdout, explica el error en stderr y termina con un código distinto de 0.

El tester ejecuta desde la raíz del proyecto los comandos que declares en `shipcode.yml`:

```yaml
challenge: json-parser
build: tu-comando-de-build # opcional
run: tu-comando-de-ejecucion
```

No uses el parser JSON de la biblioteca estándar ni una dependencia equivalente. Sí puedes usar sus tipos de datos y un serializador al final: lo que estás construyendo es el análisis léxico y sintáctico.

## Tu objetivo

Construye el cursor que recorrerá toda la entrada y reconoce los literales `null`, `true` y `false`. Esta etapa parece pequeña a propósito: aquí decides cómo representar posición, fin de entrada y errores sin mezclar todavía números o estructuras recursivas.

## Modelo mental

Un parser no pregunta si la entrada _contiene_ una palabra. Consume caracteres desde una posición y solo tiene éxito si reconoce el token completo. Después del valor puede haber espacio en blanco, pero ningún otro carácter.

Mantén separadas dos responsabilidades: saltar espacio JSON (solo espacio, tabulador, retorno de carro y salto de línea) y consumir un token exacto. Esa frontera evitará errores cuando lleguen arrays y objetos.

## Palabras nuevas de esta etapa

- **Literal**: un valor que se escribe exactamente como lo define el lenguaje. En JSON son `null`, `true` y `false`.
- **Cursor**: el número que indica qué carácter estás leyendo. Si el cursor vale 0, estás al principio; cuando coincide con la longitud del texto, llegaste al final.
- **Consumir**: comprobar uno o varios caracteres y mover el cursor después de ellos.
- **Token**: una unidad reconocible del texto, como `true` o `[`. Más adelante combinarás tokens para formar estructuras.

## Construye una pieza a la vez

1. Guarda el texto de entrada y un cursor que comience en 0.
2. Crea una operación para mirar el carácter actual sin avanzar. Debe poder responder «fin de entrada» sin fallar.
3. Crea otra operación para ignorar únicamente los cuatro espacios permitidos por JSON: espacio, tabulador, retorno de carro y salto de línea.
4. Reconoce primero un solo literal, por ejemplo `null`. Comprueba cada carácter desde el cursor y avanza solo cuando coincida la palabra completa.
5. Repite la misma idea para `true` y `false`.
6. Después de leer el valor, ignora espacio final y exige que no quede ningún carácter.
7. Conecta los errores con stderr y un código de salida distinto de 0.

Este orden evita mezclar lectura, validación y presentación del error en un único bloque difícil de depurar.

## Sigue el cursor en papel

Para `  true  `, el cursor puede recorrer estas posiciones:

- empieza en 0;
- salta dos espacios y queda en 2;
- consume cuatro caracteres de `true` y queda en 6;
- salta los dos espacios finales y queda en 8, justo al final.

Haz el mismo ejercicio con `true!`. El cursor se detendrá antes de `!`; eso te permite detectar contenido sobrante en lugar de aceptar accidentalmente un prefijo válido.

## Errores comunes

- Usar una búsqueda como «el texto contiene `true`». Eso aceptaría entradas inválidas como `xtrue`.
- Aceptar `True` o `NULL`. JSON distingue mayúsculas de minúsculas.
- Mover el cursor antes de saber que el literal está completo. Un fallo dejaría el estado a medias.
- Tratar cualquier carácter invisible como espacio. JSON solo permite cuatro.
- Imprimir el mensaje de error en stdout. Eso mezcla diagnósticos con resultados válidos.

## Cómo depurarlo

Mientras desarrollas, registra temporalmente el cursor, el carácter actual y la operación que intentas. Hazlo en stderr para no alterar stdout. Si un caso falla, pregunta primero: «¿en qué posición esperaba terminar?» y «¿qué carácter quedó sin consumir?». Retira esos mensajes temporales cuando termines.

## Checklist antes de los tests

Comprueba manualmente `null`, `true`, `FALSE`, `nul`, `true!` y una entrada vacía. Para cada caso inválido revisa las tres condiciones: código distinto de 0, stdout vacío y un mensaje con `error` en stderr.

## Criterios de aceptación

- Los tres literales se aceptan y se escriben en su forma canónica.
- El espacio permitido antes y después del documento se ignora.
- Mayúsculas, literales incompletos y contenido sobrante fallan.
- Un fallo devuelve código distinto de 0 y no contamina stdout.

## Antes de ejecutar

Prueba a mano entradas como `true`, `nul` y `false!`. Cuando el comportamiento sea estable, ejecuta `shipcode test --stage 01-valores`.

## Cómo empezar y comprobar tu avance

Abre el README de la plantilla de tu lenguaje y ejecuta desde su raíz el comando `build` de `shipcode.yml`, si existe, seguido de `run`. La plantilla está incompleta: al principio debe fallar con un diagnóstico de implementación pendiente. Después de desarrollar esta etapa, usa `shipcode test`; conserva los comportamientos de las etapas anteriores y usa `shipcode submit` cuando pasen.

No uses bibliotecas para parsear el documento JSON; ese es el objetivo de este proyecto.

Los fragmentos con `Math`, `.shift()` o notación similar expresan ideas de algoritmo; no requieren JavaScript. Adáptalos a los tipos y bibliotecas de tu lenguaje. Un byte no equivale siempre a un carácter: en formatos binarios cuenta bytes y declara la codificación.
