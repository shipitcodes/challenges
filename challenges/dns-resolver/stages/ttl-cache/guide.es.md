## Caché DNS con Expiración por TTL

Para evitar consultas repetitivas en la red, los resolvers almacenan los registros en una memoria caché durante el tiempo indicado por su TTL (_Time-To-Live_ en segundos).

### Modelo mental: Almacenamiento y caducidad temporal

Cuando se realiza una acción:

- `{"put": [nombre, ip, ttlSegundos]}`: Guarda la entrada con `expiraEn = tiempoActual + ttlSegundos`. Esta acción no produce salida directa (`null`).
- `{"get": [nombre, tiempoConsulta]}`:
  - Si la entrada existe y `tiempoConsulta <= expiraEn`: devuelve la `ip`.
  - Si la entrada no existe o `tiempoConsulta > expiraEn`: la entrada ha caducado, devuelve `null`.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "cache"`, el tiempo inicial `now` y una lista de `actions` (`put` y `get`). Devolver un arreglo con los resultados de cada acción.

#### Formato de Entrada

```json
{
  "op": "cache",
  "now": 100,
  "actions": [
    { "put": ["a.test", "192.0.2.1", 30] },
    { "get": ["a.test", 120] },
    { "get": ["a.test", 131] }
  ]
}
```

#### Formato de Salida

```json
{
  "results": [null, "192.0.2.1", null]
}
```

### Qué debes hacer paso a paso

1. **Estructura de caché**: Mantén un mapa en memoria `cache = {}`.
2. **Procesa cada acción**:
   - Si es `put: [name, ip, ttl]`:
     - Guarda `cache[name] = { ip, expiresAt: currentTime + ttl }`.
     - Agrega `null` a `results`.
   - Si es `get: [name, queryTime]`:
     - Revisa si `name` existe en `cache`.
     - Si existe y `queryTime < cache[name].expiresAt`: agrega `cache[name].ip` a `results`.
     - De lo contrario: agrega `null` a `results`.
3. **Emite la salida**: Escribe `{"results": [...]}` en stdout.

### Criterios de aceptación

- ✅ Almacena entradas con su tiempo de expiración basado en TTL.
- ✅ Recupera entradas vigentes.
- ✅ Retorna `null` cuando el registro ha expirado o no existe.

## Reloj y frontera de expiración

`currentTime` empieza en `now`. Cada `get: [name, queryTime]` avanza el reloj a `queryTime`; los tiempos deben ser no decrecientes. Cada `put` usa el reloj actual. Una entrada es válida solo mientras `currentTime < expiresAt`; al alcanzar exactamente la expiración ya no se devuelve. Un TTL de cero expira inmediatamente.
