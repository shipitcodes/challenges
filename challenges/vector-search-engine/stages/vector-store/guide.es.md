## Una sesión de comandos para tu buscador

En este proyecto construyes un buscador vectorial completo: un almacén de vectores con metadatos, búsqueda exacta de vecinos y un índice HNSW que encuentra vecinos sin recorrer todo el almacén. Todo vive detrás de una sola interfaz: tu programa lee una **sesión de comandos** por la entrada estándar y responde cada comando por la salida estándar.

En esta primera etapa defines esa interfaz y el almacén: insertar, reemplazar, leer y borrar vectores con una dimensión fija.

### El contrato de tu programa

- Tu programa recibe por **stdin** la sesión completa en formato [JSON Lines](https://jsonlines.org/ "Un documento JSON por línea, separado por saltos de línea"): cada línea no vacía es un objeto JSON con un campo `op` que nombra el comando.
- Procesa los comandos **en orden** y escribe en **stdout** una respuesta por comando, en el mismo orden. Casi todas las respuestas son una sola línea; en una etapa posterior el comando `graph` escribirá varias.
- Las líneas vacías o con solo espacios se ignoran y no producen salida.
- Un comando que falla responde `error <mensaje>` en stdout, **no cambia el estado** y la sesión continúa con la siguiente línea.
- Al terminar la entrada, el programa sale con código **0**. stderr queda libre para tus diagnósticos; las pruebas no lo leen.
- El estado solo existe en memoria durante ese proceso. Cada prueba arranca un proceso nuevo con el almacén vacío.
- La salida usa ASCII, un espacio entre campos, `\n` al final de cada línea y nada más. Las pruebas comparan los bytes exactos.

### Ejecuta el starter

El starter de tu lenguaje ya lee stdin, ignora las líneas vacías y llama a una función `execute(line)` que todavía no hace nada. Ahí empieza tu trabajo. Desde la raíz del proyecto:

```sh
printf '%s\n' '{"op":"upsert","id":"a","vector":[1,2,3]}' '{"op":"get","id":"a"}' > session.jsonl
python3 main.py < session.jsonl                               # Python
node src/index.ts < session.jsonl                             # TypeScript
go build -o .shipcode/app . && ./.shipcode/app < session.jsonl  # Go
```

Al principio verás `error: implementa los comandos de la etapa actual…` en stderr y código de salida 1: el starter falla a propósito y por eso las pruebas fallan. Cuando implementes la etapa, la misma sesión debe imprimir:

```text
inserted a
vector a 1 2 3
```

Después usa `shipcode test` para ejecutar las pruebas en la nube y `shipcode submit` cuando pasen. Cada ejecución repite también las pruebas de las etapas anteriores.

Usa solo la biblioteca estándar de tu lenguaje: su [analizador JSON](ref:json-parse "Convierte el texto de una línea JSON en valores del lenguaje") resuelve el sobre de entrada, que no es el objetivo del proyecto. No uses bibliotecas de vectores ni de búsqueda.

### Vectores enteros

Cada vector tiene de 1 a 64 componentes y cada componente es un **entero entre -1000 y 1000**. Los motores reales también guardan vectores cuantizados (por ejemplo en 8 o 16 bits) para ahorrar memoria; aquí la decisión tiene otra ventaja: las sumas y productos de enteros pequeños son exactos en todos los lenguajes, así que tu programa y las pruebas calcularán exactamente los mismos números.

Se acepta cualquier número JSON cuyo valor sea entero: `2.0` y `1e2` valen 2 y 100, y `get` los imprime como enteros (`2`, `100`). Se rechazan `1.5`, `1001`, `"1"`, `true`, el arreglo vacío y los arreglos de más de 64 componentes.

### Comandos de esta etapa

| Comando  | Campos (en orden de validación)     | Respuesta                                                       |
| -------- | ----------------------------------- | --------------------------------------------------------------- |
| `upsert` | `id`, `vector`, `metadata` opcional | `inserted <id>` si el id es nuevo, `updated <id>` si ya existía |
| `get`    | `id`                                | `vector <id> <c1> <c2> …`                                       |
| `delete` | `id`                                | `deleted <id>`                                                  |
| `stats`  | —                                   | `stats vectors=<n> dimension=<d>`                               |

- **id**: texto de 1 a 64 caracteres tomados de `A-Z`, `a-z`, `0-9`, `_`, `.` y `-`.
- **metadata**: objeto cuyos valores son todos texto, por ejemplo `{"kind":"doc"}`. Si falta, el vector queda sin metadatos. Un `upsert` reemplaza el vector **y** los metadatos completos. Los metadatos no se imprimen; los usarás para filtrar en la etapa 4.
- **dimension**: la fija el primer vector aceptado y ya no cambia, aunque después borres todos los vectores. Mientras no exista, `stats` imprime `dimension=none`. Un vector rechazado no fija la dimensión.
- Los campos que no aparecen en la tabla se ignoran.

### Errores y su orden

Para cada línea, comprueba en este orden y responde el primer error:

1. La línea no es un objeto JSON (texto inválido, un arreglo, un número…): `error invalid json`.
2. `op` falta, no es texto o no es un comando conocido: `error unknown op`.
3. Los campos, en el orden de la tabla. El primero que falte o tenga un valor inválido produce `error invalid <campo>`, con el nombre exacto del campo: `error invalid id`, `error invalid vector`, `error invalid metadata`.
4. Las reglas de estado: `error dimension mismatch: expected <d>, got <n>` si la longitud no coincide con la dimensión fijada, y `error not found <id>` si `get` o `delete` reciben un id que no existe.

Un ejemplo con varios casos:

```text
not json
{"op":"fly"}
{"op":"upsert","id":"a","vector":[1,2],"metadata":{"n":1}}
{"op":"upsert","id":"a","vector":[1,2]}
{"op":"upsert","id":"b","vector":[1,2,3]}
{"op":"delete","id":"ghost"}
{"op":"stats"}
```

```text
error invalid json
error unknown op
error invalid metadata
inserted a
error dimension mismatch: expected 2, got 3
error not found ghost
stats vectors=1 dimension=2
```

### Cómo organizarlo

- Guarda un mapa de id a registro (vector y metadatos) y una variable de dimensión que empieza vacía.
- Separa la validación de la operación. Unas funciones pequeñas como "lee un entero en un rango" o "lee un vector" te servirán en todas las etapas siguientes.
- Representa un error de comando con un tipo o excepción propia y conviértelo en `error <mensaje>` en un único lugar. Así ningún error deja el estado a medias: valida todo antes de modificar el mapa.

### Diferencias entre lenguajes que importan

- **Python**: [json.loads](https://docs.python.org/3/library/json.html#json.loads "Decodifica un documento JSON") devuelve `int` o `float`; `True` también es un `int`, así que excluye los booleanos antes de aceptar un componente. Convierte `2.0` a `int` antes de guardarlo para imprimir `2`.
- **TypeScript**: [Number.isInteger](https://developer.mozilla.org/es/docs/Web/JavaScript/Reference/Global_Objects/Number/isInteger "Indica si un número no tiene parte fraccionaria") resuelve el caso; recuerda que `typeof null` es `"object"` y que un arreglo también es un objeto (`Array.isArray`).
- **Go**: decodifica con [json.Unmarshal](https://pkg.go.dev/encoding/json#Unmarshal "Decodifica JSON en valores de Go") en un `map[string]any` para poder validar campo por campo; los números llegan como `float64`. Si decodificas en un `struct`, un tipo incorrecto hace fallar toda la línea y no sabrás qué campo responder.

### Depuración

- Las pruebas fallan con "stdout bytes differ" y ves líneas vacías de más: no imprimas nada para las líneas en blanco y termina cada respuesta con un solo `\n`.
- `get` imprime `2.0` o `1e2`: guarda los componentes como enteros.
- Un error detiene tu programa: los errores de comando van a stdout y la sesión sigue; solo un fallo inesperado debería terminar el proceso.
- `stats` muestra una dimensión tras un `upsert` rechazado: fija la dimensión solo cuando el vector se acepta.

### Criterios de aceptación

- Inserta vectores, los lee con `get` y reporta `stats`.
- Reemplaza el vector de un id existente.
- Elimina un vector y deja de encontrarlo.
- Reporta `not found` al borrar un id inexistente.
- Reporta un almacén vacío sin dimensión.
- Rechaza vectores de otra dimensión sin cambiar el estado.
- Conserva la dimensión aunque el almacén quede vacío.
- Acepta números JSON con valor entero y los imprime como enteros.
- Rechaza componentes inválidos sin fijar la dimensión.
- Valida el formato de los identificadores.
- Exige metadatos con valores de texto.
- Reporta líneas mal formadas y sigue procesando.
- Valida los campos en el orden documentado.
