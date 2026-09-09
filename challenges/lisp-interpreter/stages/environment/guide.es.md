## Entornos Léxicos y Resolución de Nombres (Scoping)

En Lisp, los valores de las variables se resuelven en una cadena de entornos léxicos (_lexical environments_). Cada entorno es un diccionario de variables, y los entornos anidados buscan primero en su ámbito local y luego suben hacia los ámbitos externos.

### Modelo mental: Búsqueda encadenada en la pila de ámbitos

El parámetro `env` se representa como un arreglo de diccionarios ordenados desde el más interno (índice 0) hasta el más externo (ámbito global al final):

- `[{"x": 2}, {"x": 1}]`
- Para buscar `"x"`:
  - Se revisa el primer diccionario (índice 0): contiene `"x": 2`.
  - Se detiene la búsqueda y se devuelve `2` (haciendo _shadowing_ sobre el `x: 1` externo).

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "lookup"`, el identificador `name` y la cadena de entornos `env`. Devolver el valor asociado en `value`.

#### Formato de Entrada

```json
{
  "op": "lookup",
  "name": "x",
  "env": [{ "x": 2 }, { "x": 1 }]
}
```

#### Formato de Salida

```json
{
  "value": 2
}
```

### Qué debes hacer paso a paso

1. **Recorre los entornos en orden**:
   - Para cada ámbito `scope` en `env` (de índice 0 en adelante):
     - Si `name` está definido en `scope` (`Object.prototype.hasOwnProperty.call(scope, name)`):
       - Devuelve `scope[name]`.
2. **Si no se encuentra en ningún ámbito**: Escribe `error` en stderr y sal con código 1.
3. **Emite la salida**: Escribe `{"value": valorEncontrado}` en stdout.

### Criterios de aceptación

- ✅ Respeta el sombreado léxico (_lexical shadowing_) devolviendo la definición más interna.
- ✅ Recorre todos los niveles hacia los ámbitos exteriores.
- ✅ Falla con código 1 ante identificadores no ligados (_unbound variable_).
