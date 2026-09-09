## Enrutado de peticiones (Router)

El enrutador es el corazón de una aplicación web: decide qué manejador debe responder basándose en el método HTTP y la ruta solicitada, además de extraer parámetros dinámicos (como `:id`) y parámetros de consulta (_query string_).

### Modelo mental: Patrones de ruta y parámetros

Una ruta registrada tiene la forma `"METODO /patron"` (ejemplo: `"GET /users/:id"`).
Cuando llega una petición con target `"/users/42?full=1"`:

1. El target se separa en **ruta limpia** (`"/users/42"`) y **query string** (`"full=1"`).
2. La ruta se divide en segmentos: `["users", "42"]`.
3. Se compara contra cada patrón: un segmento con prefijo dos puntos (`:id`) actúa como un comodín que captura el valor (`{"id": "42"}`).

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "route"`, el `method`, el `target` solicitado y la lista de rutas disponibles en `routes`. Tu programa debe identificar la ruta coincidente, extraer los parámetros y parsear el query string.

#### Formato de Entrada

```json
{
  "op": "route",
  "method": "GET",
  "target": "/users/42?full=1",
  "routes": ["GET /", "GET /users/:id"]
}
```

#### Formato de Salida

```json
{
  "route": "GET /users/:id",
  "params": { "id": "42" },
  "query": { "full": "1" }
}
```

### Qué debes hacer paso a paso

1. **Validación de entrada**:
   - El `target` debe comenzar obligatoriamente con `/`. Si no empieza con `/` (ej. `"users/42"`), emite `error` en stderr y sal con código 1.
   - Si `method` está vacío o `op` no es `"route"`, sal con código 1.
2. **Separa ruta y query string**:
   - Si `target` contiene un signo `?`, divide por el primer `?`.
   - La parte previa es el `path`.
   - La parte posterior es el `query string`. Parsea cada par `clave=valor` separado por `&` en un objeto `query: { clave: valor }`. Si no hay query, `query` debe ser `{}`.
3. **Emparejamiento de rutas**:
   - Para cada ruta registrada en `routes`:
     - Separa el método y el patrón: `"GET /users/:id"` -> método `"GET"`, patrón `"/users/:id"`.
     - Si el método no coincide con el método de la petición, pasa a la siguiente ruta.
     - Divide los segmentos del path solicitado y del patrón por `/`.
     - Si tienen distinta cantidad de segmentos, no coinciden.
     - Compara segmento a segmento: si el patrón tiene `:nombre`, captura `params[nombre] = segmento_solicitado`. Si no empieza con `:`, deben ser exactamente idénticos.
4. **Si hay coincidencia**: Retorna el JSON con `route` (el string original de la ruta registrada), `params` y `query`.
5. **Si no coincide ninguna ruta**: Escribe un mensaje con `error` en stderr y sal con código 1.

### Criterios de aceptación

- ✅ Coincidencia exacta de rutas estáticas (ej. `"GET /"`).
- ✅ Captura de parámetros dinámicos con `:parametro`.
- ✅ Decodificación de pares clave-valor en query string.
- ✅ Rechazo de targets que no comiencen con barra `/` con código 1 y `error` en stderr.
